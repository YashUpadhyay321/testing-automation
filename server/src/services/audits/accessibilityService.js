const { v4: uuidv4 } = require("uuid");
const { DEFAULT_VIEWPORTS, VIEWPORT_PRESETS } = require("../testing/responsiveRunner");

function severityFromImpact(impact) {
  // axe impacts: minor, moderate, serious, critical
  if (!impact) return "info";
  if (impact === "critical" || impact === "serious") return "critical";
  if (impact === "moderate") return "warning";
  return "info";
}

function computeScore(violations) {
  // Simple, beginner-friendly score: start at 100 and subtract weighted counts.
  let score = 100;
  for (const v of violations) {
    const impact = v.impact || "minor";
    if (impact === "critical") score -= 10;
    else if (impact === "serious") score -= 7;
    else if (impact === "moderate") score -= 4;
    else score -= 2;
  }
  score = Math.max(0, Math.min(100, score));
  return score / 100;
}

async function runAxeAudit({ url, browser = "chromium", viewport = "desktop" }) {
  const { chromium, firefox, webkit } = require("playwright");
  const axeCore = require("axe-core");

  const vpKey = Object.keys(VIEWPORT_PRESETS).includes(viewport) ? viewport : DEFAULT_VIEWPORTS[2];
  const vp = VIEWPORT_PRESETS[vpKey];

  const browserType =
    browser === "firefox" ? firefox : browser === "webkit" ? webkit : chromium;

  const b = await browserType.launch({ headless: true });
  const context = await b.newContext({
    viewport: { width: vp.width, height: vp.height },
    bypassCSP: true,
  });
  const page = await context.newPage();

  try {
    page.setDefaultNavigationTimeout(75_000);
    page.setDefaultTimeout(75_000);

    // Some pages never become "networkidle" (long-polling/websockets/ads).
    // Try networkidle first for stability, then fall back to "load".
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 45_000 });
    } catch (err) {
      const msg = String(err?.message || "");
      if (msg.toLowerCase().includes("timeout")) {
        await page.goto(url, { waitUntil: "load", timeout: 75_000 });
      } else {
        const e = new Error("Accessibility audit failed to load the page.");
        e.publicMessage = e.message;
        e.status = 502;
        e.cause = err;
        throw e;
      }
    }

    // Inject axe-core source and run it in the page context.
    // Some sites require TrustedScript / block script-text injection, so we
    // fall back to executing the bundled source via Function.
    try {
      await page.addScriptTag({ content: axeCore.source, type: "text/javascript" });
    } catch (injectErr) {
      try {
        await page.evaluate((source) => {
          // eslint-disable-next-line no-new-func
          const runSource = new Function(source);
          runSource();
          return Boolean(window.axe);
        }, axeCore.source);
      } catch (fallbackErr) {
        const e = new Error("Accessibility audit could not inject axe-core into the page.");
        e.publicMessage = e.message;
        e.status = 502;
        e.cause = fallbackErr || injectErr;
        throw e;
      }
    }
    let results;
    try {
      results = await page.evaluate(async () => {
        // eslint-disable-next-line no-undef
        return await axe.run(document, {
          resultTypes: ["violations", "passes", "incomplete"],
        });
      });
    } catch (err) {
      const msg = String(err?.message || "");
      if (msg.toLowerCase().includes("timeout")) {
        const e = new Error("Accessibility audit timed out. Try once more or use a lighter page URL.");
        e.publicMessage = e.message;
        e.status = 504;
        e.cause = err;
        throw e;
      }
      const e = new Error("Accessibility audit failed to run on this page.");
      e.publicMessage = e.message;
      e.status = 502;
      e.cause = err;
      throw e;
    }

    const violations = (results?.violations || []).map((v) => ({
      id: uuidv4(),
      ruleId: v.id,
      impact: v.impact || null,
      severity: severityFromImpact(v.impact),
      description: v.description,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: (v.nodes || []).slice(0, 20).map((n) => ({
        html: n.html,
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    }));

    const score = computeScore(results?.violations || []);

    const summary = {
      score,
      counts: {
        violations: violations.length,
        critical: violations.filter((x) => x.severity === "critical").length,
        warning: violations.filter((x) => x.severity === "warning").length,
        info: violations.filter((x) => x.severity === "info").length,
      },
    };

    return {
      browser,
      viewport: vp,
      score,
      summary,
      raw: { violations },
    };
  } catch (err) {
    const msg = String(err?.message || "");
    if (msg.toLowerCase().includes("timeout")) {
      const e = new Error("Accessibility audit timed out. Try once more or use a lighter page URL.");
      e.publicMessage = e.message;
      e.status = err?.status || 504;
      e.cause = err;
      throw e;
    }
    throw err;
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    await b.close().catch(() => {});
  }
}

module.exports = { runAxeAudit };
