const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const TestScreenshot = require("../../models/TestScreenshot");
const TestConsoleError = require("../../models/TestConsoleError");
const TestNetworkIssue = require("../../models/TestNetworkIssue");

// Step 2 requirements
const VIEWPORT_PRESETS = {
  mobile: { label: "mobile", width: 375, height: 667 },
  tablet: { label: "tablet", width: 768, height: 1024 },
  desktop: { label: "desktop", width: 1440, height: 900 },
  // Device-like presets (viewport-only, beginner-friendly)
  "iphone-14": { label: "iphone-14", width: 390, height: 844 },
  "iphone-14-pro-max": { label: "iphone-14-pro-max", width: 430, height: 932 },
  "pixel-7": { label: "pixel-7", width: 412, height: 915 },
  "galaxy-s22": { label: "galaxy-s22", width: 360, height: 780 },
  "ipad-10": { label: "ipad-10", width: 820, height: 1180 },
};

// Keep defaults fast for local dev: you can enable more from the UI.
const DEFAULT_VIEWPORTS = ["galaxy-s22", "iphone-14", "desktop"];
const DEFAULT_BROWSERS = ["chromium"];

const DEFAULT_SLOW_MS = 2000;
const DEFAULT_CONCURRENCY = 2;

function isFastMode() {
  const v = String(process.env.TEST_FAST || "").toLowerCase().trim();
  return v === "1" || v === "true" || v === "yes" || v === "fast";
}

const DEFAULT_FULL_PAGE = isFastMode() ? false : true;
const DEFAULT_RENDER_SETTLE_MS = Number(process.env.TEST_RENDER_SETTLE_MS || (isFastMode() ? 250 : 750));
const DEFAULT_SCREENSHOT_TIMEOUT_MS = Number(process.env.TEST_SCREENSHOT_TIMEOUT_MS || (isFastMode() ? 45_000 : 90_000));

async function mapLimit(items, limit, mapper) {
  const l = Math.max(1, Number(limit) || 1);
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const i = nextIndex++;
      if (i >= items.length) return;
      results[i] = await mapper(items[i], i);
    }
  }

  const workers = Array.from({ length: Math.min(l, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function screenshotsRootDir() {
  return path.resolve(process.env.SCREENSHOTS_DIR || "./screenshots");
}

function publicPathFor(fileAbsolutePath) {
  // Convert absolute filesystem path to a public URL served by Express:
  // app serves `/screenshots` from SCREENSHOTS_DIR.
  const root = screenshotsRootDir();
  const rel = path.relative(root, fileAbsolutePath).replaceAll("\\", "/");
  return `/screenshots/${rel}`;
}

async function warmUpPageImages(page, fullPage) {
  // Trigger lazy-loading and wait for image decode completion before capture.
  await page.evaluate(async (shouldScroll) => {
    const imgs = Array.from(document.images || []);
    for (const img of imgs) {
      try {
        img.loading = "eager";
        img.decoding = "sync";
        if (typeof img.fetchPriority === "string") img.fetchPriority = "high";
      } catch {
        // best effort
      }
    }

    if (shouldScroll) {
      const doc = document.scrollingElement || document.documentElement || document.body;
      if (doc) {
        const viewportH = Math.max(window.innerHeight || 1, 1);
        const maxScroll = Math.max(0, (doc.scrollHeight || 0) - viewportH);
        const step = Math.max(Math.floor(viewportH * 0.85), 200);
        for (let y = 0; y <= maxScroll; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 70));
        }
        window.scrollTo(0, 0);
      }
    }

    const waitImage = (img) =>
      new Promise((resolve) => {
        if (img.complete && img.naturalWidth > 0) return resolve();
        const done = () => resolve();
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
        setTimeout(done, 5000);
      });

    await Promise.all(imgs.map(waitImage));
    await Promise.all(
      imgs.map((img) =>
        typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve()
      )
    );

    // Some sites render tiles via CSS background-image instead of <img>.
    const bgUrls = new Set();
    const nodes = Array.from(document.querySelectorAll("*"));
    const urlRe = /url\((['"]?)(.*?)\1\)/g;
    for (const node of nodes) {
      const style = window.getComputedStyle(node);
      const bg = style?.backgroundImage || "";
      if (!bg || bg === "none") continue;
      let match;
      while ((match = urlRe.exec(bg))) {
        const u = (match[2] || "").trim();
        if (!u || u.startsWith("data:")) continue;
        bgUrls.add(u);
      }
    }

    await Promise.all(
      Array.from(bgUrls).map(
        (src) =>
          new Promise((resolve) => {
            const image = new Image();
            image.onload = () => resolve();
            image.onerror = () => resolve();
            image.src = src;
            setTimeout(resolve, 5000);
          })
      )
    );
  }, Boolean(fullPage));
}

async function runResponsiveScreenshots({ testRunId, url, options }) {
  const { chromium, firefox, webkit } = require("playwright");
  const { devices } = require("playwright");

  const createdAt = new Date().toISOString();
  const results = [];
  const consoleErrors = [];
  const networkIssues = [];

  function normalizeOptions(options) {
    const fast = typeof options?.fast === "boolean" ? options.fast : isFastMode();
    const browsers = Array.isArray(options?.browsers) ? options.browsers : DEFAULT_BROWSERS;
    const viewports = Array.isArray(options?.viewports) ? options.viewports : DEFAULT_VIEWPORTS;
    const slowMsRaw = options?.slowMs;
    const slowMsNum = slowMsRaw ? Number(slowMsRaw) : DEFAULT_SLOW_MS;
    const slowMs = Number.isFinite(slowMsNum) ? Math.max(200, slowMsNum) : DEFAULT_SLOW_MS;
    const requestTimeoutRaw = options?.requestTimeoutMs;
    const requestTimeoutNum = requestTimeoutRaw ? Number(requestTimeoutRaw) : DEFAULT_SCREENSHOT_TIMEOUT_MS;
    const requestTimeoutMs = Number.isFinite(requestTimeoutNum)
      ? Math.min(180_000, Math.max(5_000, Math.round(requestTimeoutNum)))
      : DEFAULT_SCREENSHOT_TIMEOUT_MS;
    const fullPage = typeof options?.fullPage === "boolean" ? options.fullPage : DEFAULT_FULL_PAGE;
    const blockThirdPartyResources =
      typeof options?.blockThirdPartyResources === "boolean" ? options.blockThirdPartyResources : false;
    const settleMsRaw = options?.settleMs;
    const settleMsNum = settleMsRaw ? Number(settleMsRaw) : DEFAULT_RENDER_SETTLE_MS;
    const settleMs = Number.isFinite(settleMsNum)
      ? Math.min(10_000, Math.max(0, Math.round(settleMsNum)))
      : DEFAULT_RENDER_SETTLE_MS;
    const screenshotTimeoutRaw = options?.screenshotTimeoutMs;
    const screenshotTimeoutNum = screenshotTimeoutRaw
      ? Number(screenshotTimeoutRaw)
      : DEFAULT_SCREENSHOT_TIMEOUT_MS;
    const screenshotTimeoutMs = Number.isFinite(screenshotTimeoutNum)
      ? Math.min(180_000, Math.max(10_000, Math.round(screenshotTimeoutNum)))
      : DEFAULT_SCREENSHOT_TIMEOUT_MS;

    const warmUpAssets = typeof options?.warmUpAssets === "boolean" ? options.warmUpAssets : !fast;

    const normalizedBrowsers = Array.from(
      new Set(browsers.map((b) => String(b).toLowerCase()))
    ).filter((b) => DEFAULT_BROWSERS.includes(b));

    const normalizedViewports = [];
    for (const v of viewports) {
      if (typeof v === "string") {
        const key = String(v).toLowerCase();
        if (Object.prototype.hasOwnProperty.call(VIEWPORT_PRESETS, key)) normalizedViewports.push(key);
        continue;
      }

      // custom viewport object: { label?, width, height }
      if (v && typeof v === "object") {
        const width = Number(v.width);
        const height = Number(v.height);
        if (!Number.isFinite(width) || !Number.isFinite(height)) continue;
        if (width < 20 || height < 20) continue;
        if (width > 4000 || height > 4000) continue;
        const label =
          typeof v.label === "string" && v.label.trim()
            ? v.label.trim()
            : `custom-${Math.round(width)}x${Math.round(height)}`;
        normalizedViewports.push({ label, width: Math.round(width), height: Math.round(height) });
      }
    }

    return {
      fast,
      browsers: normalizedBrowsers.length ? normalizedBrowsers : DEFAULT_BROWSERS,
      viewports: normalizedViewports.length ? normalizedViewports : DEFAULT_VIEWPORTS,
      slowMs,
      requestTimeoutMs,
      fullPage,
      blockThirdPartyResources,
      settleMs,
      screenshotTimeoutMs,
      warmUpAssets,
    };
  }

  async function captureFor(browserType, browserName, viewportKeys, fullPage, fast, warmUpAssets) {
    const outputDir = path.join(screenshotsRootDir(), testRunId, browserName);
    ensureDir(outputDir);

    const browser = await browserType.launch({ headless: true });
    try {
      const concurrency = Number(process.env.TEST_CONCURRENCY || DEFAULT_CONCURRENCY);
      const viewportList = viewportKeys
        .map((k) => (typeof k === "string" ? VIEWPORT_PRESETS[k] : k))
        .filter((v) => v && v.width && v.height);

      await mapLimit(viewportList, concurrency, async (vpItem) => {
          const devicePresetMap = {
            "iphone-14": devices["iPhone 14"],
            "iphone-14-pro-max": devices["iPhone 14 Pro Max"],
            "pixel-7": devices["Pixel 7"],
            "galaxy-s22": devices["Galaxy S9+"],
            "ipad-10": devices["iPad (gen 7)"],
          };

          const preset = devicePresetMap[String(vpItem.label || "").toLowerCase()] || null;
          const isSmallMobileVp = vpItem.width <= 480;
          const context = await browser.newContext({
            ...(preset || {}),
            viewport: { width: vpItem.width, height: vpItem.height },
            isMobile: preset ? preset.isMobile : isSmallMobileVp,
            hasTouch: preset ? preset.hasTouch : isSmallMobileVp,
            deviceScaleFactor: preset?.deviceScaleFactor || (isSmallMobileVp ? 3 : 1),
          });
          const page = await context.newPage();
          const requestStart = new Map();
          const targetOrigin = (() => {
            try {
              return new URL(url).origin;
            } catch {
              return null;
            }
          })();

          if (optionsResolved.blockThirdPartyResources && targetOrigin) {
            await page.route("**/*", async (route) => {
              const request = route.request();
              if (request.resourceType() === "document") {
                await route.continue();
                return;
              }

              try {
                const requestOrigin = new URL(request.url()).origin;
                if (requestOrigin !== targetOrigin) {
                  await route.abort("blockedbyclient");
                  return;
                }
              } catch {
                // If the URL is invalid or unparsable, let Playwright handle it normally.
              }

              await route.continue();
            });
          }

          // Capture console errors + page errors (per-page, includes correct URL)
          page.on("console", async (msg) => {
            if (msg.type() !== "error") return;
            consoleErrors.push({
              id: uuidv4(),
              browser: browserName,
              type: "console",
              message: msg.text(),
              url: page.url() || null,
            });
          });

          page.on("pageerror", (err) => {
            consoleErrors.push({
              id: uuidv4(),
              browser: browserName,
              type: "pageerror",
              message: err?.message || String(err),
              url: page.url() || null,
            });
          });

          // Capture network issues (failed requests, HTTP errors, slow responses)
          page.on("request", (req) => {
            const urlStr = req.url();
            if (urlStr.startsWith("data:")) return;
            requestStart.set(req, Date.now());
          });

          page.on("requestfailed", (req) => {
            const startedAt = requestStart.get(req) || Date.now();
            const durationMs = Date.now() - startedAt;
            const failure = req.failure()?.errorText || "request failed";
            const urlStr = req.url();
            if (urlStr.startsWith("data:")) return;

            networkIssues.push({
              id: uuidv4(),
              browser: browserName,
              category: "failed",
              url: urlStr,
              method: req.method(),
              status: null,
              failure,
              durationMs,
            });
          });

          page.on("response", async (res) => {
            const req = res.request();
            const startedAt = requestStart.get(req);
            if (!startedAt) return;

            const durationMs = Date.now() - startedAt;
            requestStart.delete(req);
            const status = res.status();
            const urlStr = res.url();
            if (urlStr.startsWith("data:")) return;

            const isHttpError = status >= 400;
            const isSlow = durationMs >= optionsResolved.slowMs;
            if (!isHttpError && !isSlow) return;

            networkIssues.push({
              id: uuidv4(),
              browser: browserName,
              category: isHttpError ? "http_error" : "slow",
              url: urlStr,
              method: req.method(),
              status,
              failure: null,
              durationMs,
            });
          });

          try {
            page.setDefaultNavigationTimeout(optionsResolved.requestTimeoutMs);
            page.setDefaultTimeout(optionsResolved.requestTimeoutMs);

            await page.goto(url, {
              waitUntil: fast ? "load" : "domcontentloaded",
              timeout: optionsResolved.requestTimeoutMs,
            });

            if (!fast) {
              // Try to let the page finish its initial render (images/fonts/layout).
              await page.waitForLoadState("load", { timeout: optionsResolved.requestTimeoutMs }).catch(() => {});
              await page.waitForLoadState("networkidle", { timeout: optionsResolved.requestTimeoutMs }).catch(() => {});
              // Wait for fonts to avoid text shifting after screenshot.
              await page
                .evaluate(() => (document?.fonts?.ready ? document.fonts.ready : Promise.resolve()))
                .catch(() => {});
            }

            if (warmUpAssets && !fast) {
              await warmUpPageImages(page, fullPage).catch(() => {});
            }

            await page.waitForTimeout(optionsResolved.settleMs);

            const safeLabel = String(vpItem.label || `${vpItem.width}x${vpItem.height}`)
            .toLowerCase()
            .replaceAll(/[^a-z0-9._-]+/g, "-")
            .replaceAll(/-+/g, "-")
            .replaceAll(/^-|-$/g, "");
          const fileName = `${safeLabel || "viewport"}.png`;
          const absPath = path.join(outputDir, fileName);
          try {
            await page.screenshot({
              path: absPath,
              fullPage,
              timeout: optionsResolved.screenshotTimeoutMs,
            });
          } catch (screenshotErr) {
            // Fallback: if full-page capture times out, try viewport-only capture
            // so the run still returns a useful screenshot instead of failing.
            if (fullPage) {
              await page.screenshot({
                path: absPath,
                fullPage: false,
                timeout: optionsResolved.screenshotTimeoutMs,
              });
            } else {
              throw screenshotErr;
            }
          }

          const publicPath = publicPathFor(absPath);
          const rowId = uuidv4();

            await TestScreenshot.create({
              _id: rowId,
              testRunId,
              browser: browserName,
              viewportLabel: vpItem.label || safeLabel,
              width: vpItem.width,
              height: vpItem.height,
              publicPath,
              createdAt: new Date(createdAt),
            });

          results.push({
            id: rowId,
            browser: browserName,
            viewport: vpItem,
            publicPath,
          });
          } finally {
            await page.close().catch(() => {});
            await context.close().catch(() => {});
          }
        });
    } finally {
      await browser.close().catch(() => {});
    }
  }

  const optionsResolved = normalizeOptions(options);
  const { browsers, viewports } = optionsResolved;

  for (const b of browsers) {
    if (b === "chromium")
      await captureFor(
        chromium,
        "chromium",
        viewports,
        optionsResolved.fullPage,
        optionsResolved.fast,
        optionsResolved.warmUpAssets
      );
    if (b === "firefox")
      await captureFor(
        firefox,
        "firefox",
        viewports,
        optionsResolved.fullPage,
        optionsResolved.fast,
        optionsResolved.warmUpAssets
      );
    if (b === "webkit")
      await captureFor(
        webkit,
        "webkit",
        viewports,
        optionsResolved.fullPage,
        optionsResolved.fast,
        optionsResolved.warmUpAssets
      );
  }

  // Persist console errors after both browsers finish
  for (const e of consoleErrors) {
    await TestConsoleError.create({
      _id: e.id,
      testRunId,
      browser: e.browser,
      type: e.type,
      message: e.message,
      url: e.url || null,
      createdAt: new Date(createdAt),
    });
  }

  // Persist network issues
  for (const n of networkIssues) {
    await TestNetworkIssue.create({
      _id: n.id,
      testRunId,
      browser: n.browser,
      category: n.category,
      url: n.url,
      method: n.method || null,
      status: n.status ?? null,
      failure: n.failure || null,
      durationMs: n.durationMs ?? null,
      createdAt: new Date(createdAt),
    });
  }

  return {
    screenshots: results,
    consoleErrors,
    networkIssues,
    resolvedOptions: {
      browsers,
      viewports,
      slowMs: optionsResolved.slowMs,
      fullPage: optionsResolved.fullPage,
      settleMs: optionsResolved.settleMs,
      screenshotTimeoutMs: optionsResolved.screenshotTimeoutMs,
      fast: optionsResolved.fast,
      warmUpAssets: optionsResolved.warmUpAssets,
    },
  };
}

module.exports = {
  runResponsiveScreenshots,
  VIEWPORT_PRESETS,
  DEFAULT_VIEWPORTS,
  DEFAULT_BROWSERS,
};
