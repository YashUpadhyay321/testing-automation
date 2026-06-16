const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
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
const DEFAULT_CONCURRENCY = 3;
const DEFAULT_BROWSER_CONCURRENCY = 2;

function isFastMode() {
  const v = String(process.env.TEST_FAST || "").toLowerCase().trim();
  return v === "1" || v === "true" || v === "yes" || v === "fast";
}

const DEFAULT_FULL_PAGE = isFastMode() ? false : true;
const DEFAULT_RENDER_SETTLE_MS = Number(process.env.TEST_RENDER_SETTLE_MS || (isFastMode() ? 250 : 400));
const DEFAULT_SCREENSHOT_TIMEOUT_MS = Number(process.env.TEST_SCREENSHOT_TIMEOUT_MS || (isFastMode() ? 45_000 : 90_000));

function viewportForKey(key) {
  const viewport = VIEWPORT_PRESETS[String(key || "").toLowerCase()];
  return viewport || VIEWPORT_PRESETS.desktop;
}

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

function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function issueKey(parts) {
  return parts
    .map((part) => String(part ?? "").trim().toLowerCase())
    .join("|")
    .replaceAll(/\s+/g, " ")
    .slice(0, 400);
}

function dedupeIssues(items, keyParts) {
  const seen = new Map();
  const out = [];
  for (const item of items) {
    const key = issueKey(keyParts(item));
    const current = seen.get(key);
    if (current) {
      current.count += 1;
      if (!current.sample.url && item.url) current.sample.url = item.url;
      if (!current.sample.failure && item.failure) current.sample.failure = item.failure;
      continue;
    }

    const sample = { ...item };
    seen.set(key, { count: 1, sample });
    out.push(sample);
  }
  return out.map((item) => {
    const key = issueKey(keyParts(item));
    const count = seen.get(key)?.count || 1;
    return count > 1 ? { ...item, count } : item;
  });
}

function pickFirstVisible(page, selectors) {
  return selectors.find((selector) => selector && selector.length > 0) || "";
}

async function firstVisibleSelector(page, selectors) {
  for (const selector of selectors) {
    if (!selector) continue;
    try {
      const locator = page.locator(selector).first();
      if (await locator.count() && await locator.isVisible()) return selector;
    } catch {
      // keep scanning
    }
  }
  return "";
}

async function clickFirstAvailable(page, selectors) {
  for (const selector of selectors) {
    if (!selector) continue;
    const locator = page.locator(selector).first();
    try {
      if (await locator.count()) {
        await locator.click();
        return true;
      }
    } catch {
      // try next selector
    }
  }
  return false;
}

async function findBestGoogleTrigger(page) {
  const candidates = await page.evaluate(() => {
    const textRe = /(google|sign in as|continue with google|sign in with google)/i;
    const elements = Array.from(document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]'));
    return elements
      .map((el, index) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        const visible =
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          Number(style.opacity || "1") > 0;
        const text = [
          el.innerText,
          el.getAttribute("aria-label"),
          el.getAttribute("title"),
          el.value,
          el.getAttribute("alt"),
        ]
          .filter(Boolean)
          .join(" ")
          .trim();
        return {
          index,
          visible,
          text,
          tag: el.tagName.toLowerCase(),
          score:
            (textRe.test(text) ? 10 : 0) +
            (/(sign in as|continue with google)/i.test(text) ? 6 : 0) +
            (/(google)/i.test(text) ? 4 : 0) +
            (/(button|a|input)/i.test(el.tagName) ? 1 : 0),
        };
      })
      .filter((item) => item.visible && item.score > 0)
      .sort((a, b) => b.score - a.score);
  });

  return candidates?.[0] || null;
}

async function waitForAnyNavigation(page, timeoutMs) {
  await Promise.race([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: timeoutMs }).catch(() => null),
    page.waitForLoadState("domcontentloaded", { timeout: timeoutMs }).catch(() => null),
  ]);
}

function screenshotsRootDir() {
  return path.resolve(process.env.SCREENSHOTS_DIR || "./screenshots");
}

function sessionsRootDir() {
  return path.resolve(process.env.AUTH_SESSIONS_DIR || "./auth-sessions");
}

function sessionFileFor(auth) {
  const key = [
    auth?.provider || "form",
    auth?.loginUrl || "",
    auth?.username || "",
  ]
    .join("|")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/-+/g, "-")
    .replaceAll(/^-|-$/g, "")
    .slice(0, 120);
  return path.join(sessionsRootDir(), `${key || "session"}.json`);
}

function loadSessionState(auth) {
  if (!auth?.reuseSession) return null;
  const sessionFile = sessionFileFor(auth);
  if (!fs.existsSync(sessionFile)) return null;
  try {
    return JSON.parse(fs.readFileSync(sessionFile, "utf8"));
  } catch {
    return null;
  }
}

async function saveSessionState(auth, context) {
  if (!auth?.saveSession) return;
  ensureDir(sessionsRootDir());
  const sessionFile = sessionFileFor(auth);
  await context.storageState({ path: sessionFile });
}

function isLikelyNoiseConsoleError(message, url) {
  const msg = String(message || "").toLowerCase();
  const u = String(url || "").toLowerCase();
  return (
    msg.includes("websocket connection") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    u.includes("/socket.io/") ||
    u.includes("api.compazio.com")
  );
}

function getConsoleNoiseLabel(message, url) {
  const msg = String(message || "").toLowerCase();
  const u = String(url || "").toLowerCase();

  if (u.includes("/socket.io/") || msg.includes("websocket connection")) {
    return "network noise";
  }
  if (msg.includes("failed to fetch") || msg.includes("networkerror")) {
    return "network noise";
  }
  if (u.includes("api.compazio.com")) {
    return "internal api noise";
  }
  return null;
}

function devtoolsNetworkMessage({ category, status, failure, durationMs }) {
  if (category === "failed") {
    return `Failed to load resource: ${failure || "request failed"}`;
  }
  if (category === "http_error") {
    return `Failed to load resource: the server responded with a status of ${status} ()`;
  }
  if (category === "slow") {
    return `Slow response: ${durationMs} ms`;
  }
  return "";
}

function isSameSiteLike(pageUrl, resourceUrl) {
  try {
    const page = new URL(pageUrl);
    const resource = new URL(resourceUrl);
    return page.origin === resource.origin || resource.hostname === page.hostname;
  } catch {
    return false;
  }
}

function publicPathFor(fileAbsolutePath) {
  // Convert absolute filesystem path to a public URL served by Express:
  // app serves `/screenshots` from SCREENSHOTS_DIR.
  const root = screenshotsRootDir();
  const rel = path.relative(root, fileAbsolutePath).replaceAll("\\", "/");
  return `/screenshots/${rel}`;
}

async function createThumbnail(absPath) {
  const ext = path.extname(absPath).toLowerCase();
  const thumbPath = absPath.replace(new RegExp(`${ext}$`, "i"), `.thumb.jpg`);
  try {
    await sharp(absPath)
      .resize({ width: 480, withoutEnlargement: true })
      .jpeg({ quality: 72, mozjpeg: true })
      .toFile(thumbPath);
    return thumbPath;
  } catch {
    return null;
  }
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

async function runResponsiveScreenshots({ testRunId, url, options, persistToDb = true }) {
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
    const auth = options?.auth && typeof options.auth === "object"
      ? {
          provider: asString(options.auth.provider) || "form",
          manual: Boolean(options.auth.manual),
          loginUrl: asString(options.auth.loginUrl),
          targetUrl: asString(options.auth.targetUrl),
          username: asString(options.auth.username),
          password: asString(options.auth.password),
          usernameSelector: asString(options.auth.usernameSelector),
          passwordSelector: asString(options.auth.passwordSelector),
          submitSelector: asString(options.auth.submitSelector),
          googleButtonSelector: asString(options.auth.googleButtonSelector),
          googleEmailSelector: asString(options.auth.googleEmailSelector),
          googlePasswordSelector: asString(options.auth.googlePasswordSelector),
          googleNextSelector: asString(options.auth.googleNextSelector),
          reuseSession: Boolean(options.auth.reuseSession),
          saveSession: Boolean(options.auth.saveSession),
        }
      : null;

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
      fullPage,
      blockThirdPartyResources,
      settleMs,
      screenshotTimeoutMs,
      warmUpAssets,
      auth,
    };
  }

  function shouldUseFullPage(vpItem, fallbackFullPage) {
    if (!vpItem) return fallbackFullPage;
    const label = String(vpItem.label || "").toLowerCase();
    if (label === "desktop" || Number(vpItem.width) >= 1280) return true;
    return fallbackFullPage;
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
          const effectiveFullPage = shouldUseFullPage(vpItem, fullPage);
          const storageState = await loadSessionState(optionsResolved.auth);
          const context = await browser.newContext({
            ...(preset || {}),
            viewport: { width: vpItem.width, height: vpItem.height },
            isMobile: preset ? preset.isMobile : isSmallMobileVp,
            hasTouch: preset ? preset.hasTouch : isSmallMobileVp,
            deviceScaleFactor: preset?.deviceScaleFactor || (isSmallMobileVp ? 3 : 1),
            storageState: storageState || undefined,
          });
          const page = await context.newPage();
          const targetOrigin = (() => {
            try {
              return new URL(url).origin;
            } catch {
              return null;
            }
          })();
          const requestStartByPage = new WeakMap();

          const attachInstrumentation = (instrumentedPage) => {
            if (!instrumentedPage || requestStartByPage.has(instrumentedPage)) return;

            const requestStart = new Map();
            requestStartByPage.set(instrumentedPage, requestStart);

            instrumentedPage.on("console", async (msg) => {
              if (msg.type() !== "error") return;
              const message = msg.text();
              const currentUrl = instrumentedPage.url() || null;
              consoleErrors.push({
                id: uuidv4(),
                browser: browserName,
                type: "console",
                message,
                url: currentUrl,
                noise: getConsoleNoiseLabel(message, currentUrl),
              });
            });

            instrumentedPage.on("pageerror", (err) => {
              const message = err?.message || String(err);
              const currentUrl = instrumentedPage.url() || null;
              consoleErrors.push({
                id: uuidv4(),
                browser: browserName,
                type: "pageerror",
                message,
                url: currentUrl,
                noise: getConsoleNoiseLabel(message, currentUrl),
              });
            });

            instrumentedPage.on("request", (req) => {
              const urlStr = req.url();
              if (urlStr.startsWith("data:")) return;
              requestStart.set(req, {
                startedAt: Date.now(),
                pageUrl: instrumentedPage.url() || null,
              });
            });

            instrumentedPage.on("requestfailed", (req) => {
              const requestMeta = requestStart.get(req) || {};
              const startedAt = requestMeta.startedAt || Date.now();
              const durationMs = Date.now() - startedAt;
              const failure = req.failure()?.errorText || "request failed";
              const urlStr = req.url();
              if (urlStr.startsWith("data:")) return;
              const pageUrl = requestMeta.pageUrl || instrumentedPage.url() || null;

              networkIssues.push({
                id: uuidv4(),
                browser: browserName,
                category: "failed",
                url: urlStr,
                method: req.method(),
                status: null,
                failure,
                durationMs,
                pageUrl,
                samePage: isSameSiteLike(pageUrl, urlStr),
                message: devtoolsNetworkMessage({
                  category: "failed",
                  failure,
                  durationMs,
                }),
              });
            });

            instrumentedPage.on("response", async (res) => {
              const req = res.request();
              const requestMeta = requestStart.get(req);
              if (!requestMeta) return;

              const startedAt = requestMeta.startedAt || Date.now();
              const durationMs = Date.now() - startedAt;
              requestStart.delete(req);
              const status = res.status();
              const urlStr = res.url();
              if (urlStr.startsWith("data:")) return;
              const pageUrl = requestMeta.pageUrl || instrumentedPage.url() || null;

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
                pageUrl,
                samePage: isSameSiteLike(pageUrl, urlStr),
                message: devtoolsNetworkMessage({
                  category: isHttpError ? "http_error" : "slow",
                  status,
                  durationMs,
                }),
              });
            });
          };

          context.on("page", attachInstrumentation);
          attachInstrumentation(page);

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

          try {
            const navigationTimeoutMs = optionsResolved.screenshotTimeoutMs;
            page.setDefaultNavigationTimeout(navigationTimeoutMs);
            page.setDefaultTimeout(navigationTimeoutMs);

            if (optionsResolved.auth) {
              const auth = optionsResolved.auth;
              if (!auth.manual) {
                await page.goto(auth.loginUrl, {
                  waitUntil: fast ? "load" : "domcontentloaded",
                  timeout: navigationTimeoutMs,
                });
                await page.waitForLoadState("networkidle", { timeout: Math.min(10_000, navigationTimeoutMs) }).catch(() => {});
              }

              if (auth.provider === "google") {
                // Google sessions are expected to be seeded via the visible browser flow.
                // Once the session exists, we can move straight to the protected URL.
              } else if (!auth.manual) {
                const usernameSelector = pickFirstVisible(page, [
                  auth.usernameSelector,
                  'input[type="email"]',
                  'input[name="email"]',
                  'input[name="username"]',
                  'input[type="text"]',
                ]);
                const passwordSelector = pickFirstVisible(page, [
                  auth.passwordSelector,
                  'input[type="password"]',
                ]);
                if (usernameSelector) await page.locator(usernameSelector).fill(auth.username);
                if (passwordSelector) await page.locator(passwordSelector).fill(auth.password);
                if (auth.submitSelector) {
                  await page.locator(auth.submitSelector).click();
                } else {
                  await page.keyboard.press("Enter");
                }
              }
              if (auth.manual || auth.provider === "google") {
                await page.goto(auth.targetUrl, {
                  waitUntil: fast ? "load" : "domcontentloaded",
                  timeout: navigationTimeoutMs,
                });
              } else {
                await page.waitForTimeout(1000);
                await page.goto(auth.targetUrl, {
                  waitUntil: fast ? "load" : "domcontentloaded",
                  timeout: navigationTimeoutMs,
                });
              }

              await saveSessionState(auth, context);
            }

            let navigationTimeoutHit = false;
            try {
              if (!optionsResolved.auth) {
                await page.goto(url, {
                  waitUntil: fast ? "load" : "domcontentloaded",
                  timeout: navigationTimeoutMs,
                });
              }
            } catch (gotoErr) {
              const message = String(gotoErr?.message || gotoErr || "");
              if (!/timeout/i.test(message)) throw gotoErr;

              navigationTimeoutHit = true;
              networkIssues.push({
                id: uuidv4(),
                browser: browserName,
                category: "navigation_timeout",
                url,
                method: "GET",
                status: null,
                failure: message,
                durationMs: navigationTimeoutMs,
                pageUrl: page.url() || null,
                samePage: true,
                message: devtoolsNetworkMessage({
                  category: "failed",
                  failure: message,
                  durationMs: navigationTimeoutMs,
                }),
              });
            }

            if (!fast && !navigationTimeoutHit) {
              // Try to let the page finish its initial render (images/fonts/layout).
              await page.waitForLoadState("load", { timeout: navigationTimeoutMs }).catch(() => {});
              await page.waitForLoadState("networkidle", { timeout: Math.min(10_000, navigationTimeoutMs) }).catch(() => {});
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
                fullPage: effectiveFullPage,
                timeout: optionsResolved.screenshotTimeoutMs,
                animations: "disabled",
                caret: "hide",
              });
          } catch (screenshotErr) {
            const message = String(screenshotErr?.message || screenshotErr || "");

            // Fallback: if screenshot is blocked by fonts or a long full-page paint,
            // reload with fonts blocked and try a simpler viewport capture.
            const shouldRetry = /timeout/i.test(message);
            if (!shouldRetry) {
              throw screenshotErr;
            }

            await page.route("**/*", async (route) => {
              if (route.request().resourceType() === "font") {
                await route.abort("blockedbyclient");
                return;
              }

              await route.continue();
            });

            await page
              .reload({
                waitUntil: fast ? "load" : "domcontentloaded",
                timeout: navigationTimeoutMs,
              })
              .catch(() => {});

            await page.waitForTimeout(Math.min(1000, optionsResolved.settleMs)).catch(() => {});

              try {
                await page.screenshot({
                  path: absPath,
                  fullPage: false,
                  timeout: optionsResolved.screenshotTimeoutMs,
                  animations: "disabled",
                  caret: "hide",
                });
            } catch {
              throw screenshotErr;
            }
          }

          const thumbnailAbsPath = await createThumbnail(absPath);
          const publicPath = publicPathFor(absPath);
          const thumbnailPublicPath = thumbnailAbsPath ? publicPathFor(thumbnailAbsPath) : null;
          const rowId = uuidv4();

          if (persistToDb) {
            await TestScreenshot.create({
              _id: rowId,
              testRunId,
              browser: browserName,
              viewportLabel: vpItem.label || safeLabel,
              width: vpItem.width,
              height: vpItem.height,
              publicPath,
              thumbnailPublicPath,
              createdAt: new Date(createdAt),
            });
          }

          results.push({
            id: rowId,
            browser: browserName,
            viewport: vpItem,
            publicPath,
            thumbnailPublicPath,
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

  const browserJobs = browsers
    .map((b) => {
      if (b === "chromium") {
        return () =>
          captureFor(
            chromium,
            "chromium",
            viewports,
            optionsResolved.fullPage,
            optionsResolved.fast,
            optionsResolved.warmUpAssets
          );
      }
      if (b === "firefox") {
        return () =>
          captureFor(
            firefox,
            "firefox",
            viewports,
            optionsResolved.fullPage,
            optionsResolved.fast,
            optionsResolved.warmUpAssets
          );
      }
      if (b === "webkit") {
        return () =>
          captureFor(
            webkit,
            "webkit",
            viewports,
            optionsResolved.fullPage,
            optionsResolved.fast,
            optionsResolved.warmUpAssets
          );
      }
      return null;
    })
    .filter(Boolean);

  await mapLimit(browserJobs, Number(process.env.TEST_BROWSER_CONCURRENCY || DEFAULT_BROWSER_CONCURRENCY), (job) =>
    job()
  );

  const dedupedConsoleErrors = dedupeIssues(consoleErrors, (e) => [e.browser, e.type, e.message, e.url || "", e.noise || ""]);
  const dedupedNetworkIssues = dedupeIssues(networkIssues, (n) => [n.browser, n.category, n.method || "", n.status ?? "", n.url, n.failure || "", n.message || ""]);

  // Persist console errors after both browsers finish
  for (const e of dedupedConsoleErrors) {
    if (persistToDb) {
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
  }

  // Persist network issues
  for (const n of dedupedNetworkIssues) {
    if (persistToDb) {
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
  }

  return {
    screenshots: results,
    consoleErrors: dedupedConsoleErrors,
    networkIssues: dedupedNetworkIssues,
    resolvedOptions: {
      browsers,
      viewports,
      slowMs: optionsResolved.slowMs,
      fullPage: optionsResolved.fullPage,
      settleMs: optionsResolved.settleMs,
      screenshotTimeoutMs: optionsResolved.screenshotTimeoutMs,
      fast: optionsResolved.fast,
      warmUpAssets: optionsResolved.warmUpAssets,
      auth: optionsResolved.auth
        ? {
            provider: optionsResolved.auth.provider,
            loginUrl: optionsResolved.auth.loginUrl,
            targetUrl: optionsResolved.auth.targetUrl,
            usernameSelector: optionsResolved.auth.usernameSelector,
            passwordSelector: optionsResolved.auth.passwordSelector,
            submitSelector: optionsResolved.auth.submitSelector,
            googleButtonSelector: optionsResolved.auth.googleButtonSelector,
            googleEmailSelector: optionsResolved.auth.googleEmailSelector,
            googlePasswordSelector: optionsResolved.auth.googlePasswordSelector,
            googleNextSelector: optionsResolved.auth.googleNextSelector,
          }
        : null,
    },
  };
}

module.exports = {
  runResponsiveScreenshots,
  VIEWPORT_PRESETS,
  DEFAULT_VIEWPORTS,
  DEFAULT_BROWSERS,
};
