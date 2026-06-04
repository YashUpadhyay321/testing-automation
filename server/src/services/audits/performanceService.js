const chromeLauncher = require("chrome-launcher");
const lighthouseModule = require("lighthouse");
const lighthouse = lighthouseModule?.default || lighthouseModule;
const fs = require("fs");
const os = require("os");
const path = require("path");

function pickAuditNumber(lhr, id) {
  const v = lhr?.audits?.[id];
  // Lighthouse numericValue is usually in ms for timings.
  if (!v) return null;
  return { 
    id,
    title: v.title,
    displayValue: v.displayValue || null,
    numericValue: typeof v.numericValue === "number" ? v.numericValue : null,
    score: typeof v.score === "number" ? v.score : null,
  };
}

function msToSeconds(ms) {
  if (typeof ms !== "number") return null;
  return Math.round((ms / 1000) * 1000) / 1000;
}

function resolveChromePath() {
  // Prefer Playwright's Chromium when available; fall back to chrome-launcher's default discovery.
  try {
    // eslint-disable-next-line global-require
    const { chromium } = require("playwright");
    const p = chromium?.executablePath?.();
    if (p && typeof p === "string" && fs.existsSync(p)) return p;
  } catch {
    // ignore
  }
  return null;
}

function configureWritableTmpDir() {
  // Some Windows environments block creating folders under the default TEMP path
  // (e.g. permissions/AV). Lighthouse uses OS temp for artifacts; force a project-local temp.
  const base = process.env.LH_TMP_DIR ? String(process.env.LH_TMP_DIR) : path.resolve(process.cwd(), ".tmp");
  try {
    fs.mkdirSync(base, { recursive: true });
    const probeRoot = fs.mkdtempSync(path.join(base, "lighthouse-probe-"));
    fs.writeFileSync(path.join(probeRoot, "probe.txt"), "ok");
    fs.rmSync(probeRoot, { recursive: true, force: true });
  } catch (err) {
    const e = new Error(
      `Lighthouse temp directory is not writable. Set LH_TMP_DIR to a writable path. Current: ${base}`
    );
    e.publicMessage = e.message;
    e.status = 500;
    e.cause = err;
    throw e;
  }

  // Ensure Node's temp resolution points to the writable dir.
  process.env.TMPDIR = base;
  process.env.TMP = base;
  process.env.TEMP = base;

  // Also make sure os.tmpdir() is writable (sanity check). If not, we've at least set env vars.
  try {
    const t = os.tmpdir();
    fs.mkdirSync(t, { recursive: true });
  } catch {
    // ignore
  }

  return base;
}

async function runLighthouseAudit({ url }) {
  configureWritableTmpDir();

  // Lighthouse needs a real Chrome/Chromium executable present on the machine.
  const chromePath = resolveChromePath();

  let chrome;
  try {
    chrome = await chromeLauncher.launch({
      chromePath: chromePath || undefined,
      chromeFlags: ["--headless=new", "--disable-gpu", "--disable-dev-shm-usage"],
    });
  } catch (err) {
    const e = new Error(
      [
        "Unable to launch Chrome/Chromium for Lighthouse.",
        "Install Google Chrome, or run: npx playwright install chromium",
      ].join(" ")
    );
    e.publicMessage = e.message;
    e.status = 503;
    e.cause = err;
    throw e;
  }

  try {
    const opts = {
      port: chrome.port,
      onlyCategories: ["performance"],
      output: "json",
      logLevel: "error",
    };

    let runnerResult;
    try {
      runnerResult = await lighthouse(url, opts);
    } catch (err) {
      if (String(err?.message || "").toLowerCase().includes("permission denied")) {
        const e = new Error(
          "Lighthouse could not write to its temp folder (permission denied). Set LH_TMP_DIR to a writable folder and restart the server."
        );
        e.publicMessage = e.message;
        e.status = 500;
        e.cause = err;
        throw e;
      }
      const e = new Error("Lighthouse failed to run for this URL. Try again or test a simpler page.");
      e.publicMessage = e.message;
      e.status = 502;
      e.cause = err;
      throw e;
    }
    const lhr = runnerResult.lhr;

    const perfScore = lhr?.categories?.performance?.score ?? null;

    const fcp = pickAuditNumber(lhr, "first-contentful-paint");
    const lcp = pickAuditNumber(lhr, "largest-contentful-paint");
    const cls = pickAuditNumber(lhr, "cumulative-layout-shift");
    const inp = pickAuditNumber(lhr, "interaction-to-next-paint");
    const tbt = pickAuditNumber(lhr, "total-blocking-time");

    const slowResources = (lhr?.audits?.["network-requests"]?.details?.items || [])
      .filter((i) => typeof i?.duration === "number" && i.duration >= 2000)
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 25)
      .map((i) => ({
        url: i.url,
        resourceType: i.resourceType,
        statusCode: i.statusCode,
        transferSize: i.transferSize,
        durationMs: Math.round(i.duration),
      }));

    const largeBundles = (lhr?.audits?.["resource-summary"]?.details?.items || [])
      .filter((i) => i?.resourceType === "script")
      .sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0))
      .slice(0, 10)
      .map((i) => ({
        resourceType: i.resourceType,
        transferSize: i.transferSize,
        size: i.size,
      }));

    const renderBlocking = lhr?.audits?.["render-blocking-resources"]?.details?.items || [];
    const unusedCss = lhr?.audits?.["unused-css-rules"]?.details?.items || [];
    const unusedJs = lhr?.audits?.["unused-javascript"]?.details?.items || [];

    const summary = {
      score: perfScore,
      metrics: {
        FCP_s: msToSeconds(fcp?.numericValue),
        LCP_s: msToSeconds(lcp?.numericValue),
        CLS: typeof cls?.numericValue === "number" ? cls.numericValue : null,
        INP_ms: typeof inp?.numericValue === "number" ? inp.numericValue : null,
        TBT_ms: typeof tbt?.numericValue === "number" ? tbt.numericValue : null,
      },
      opportunities: {
        renderBlockingCount: renderBlocking.length,
        unusedCssCount: unusedCss.length,
        unusedJsCount: unusedJs.length,
      },
      slowResourcesCount: slowResources.length,
    };

    return {
      score: perfScore,
      summary,
      raw: {
        requestedUrl: lhr.requestedUrl,
        finalUrl: lhr.finalUrl,
        fetchTime: lhr.fetchTime,
        metrics: { fcp, lcp, cls, inp, tbt },
        slowResources,
        renderBlocking,
        unusedCss,
        unusedJs,
        largeBundles,
      },
    };
  } finally {
    if (chrome) {
      // chrome-launcher sometimes throws synchronously during cleanup on Windows (EPERM on tmp dir).
      // We must not fail the whole audit because temp cleanup failed.
      try {
        await chrome.kill();
      } catch {
        // ignore
      }
    }
  }
}

module.exports = { runLighthouseAudit };
