const { v4: uuidv4 } = require("uuid");
const { runLighthouseAudit } = require("../services/audits/performanceService");
const { runAxeAudit } = require("../services/audits/accessibilityService");
const { runSeoChecks } = require("../services/audits/seoService");
const AuditRun = require("../models/AuditRun");
const AuditSuite = require("../models/AuditSuite");
const { normalizeHttpUrl } = require("../utils/normalizeUrl");
const { isMongoConnected } = require("../database/mongo");
const {
  upsertLocalAuditRun,
  upsertLocalAuditSuite,
  getLocalAuditHistory,
  getLocalAuditById,
  getLocalSuiteHistory,
  getLocalSuiteById,
  deleteLocalSuiteById,
} = require("../storage/localAuditStore");

function requireValidUrl(url) {
  return normalizeHttpUrl(url);
}

async function saveAuditRun({
  type,
  name,
  url,
  browser,
  viewportLabel,
  width,
  height,
  score,
  summary,
  raw,
}) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();
  const payload = {
    _id: id,
    type,
    name: name || null,
    url,
    browser: browser || null,
    viewportLabel: viewportLabel || null,
    width: width ?? null,
    height: height ?? null,
    score: score ?? null,
    summary: summary || {},
    raw: raw || {},
    createdAt: new Date(createdAt),
  };

  if (isMongoConnected()) {
    try {
      await AuditRun.create(payload);
      return { id, createdAt, persistToDb: true };
    } catch (err) {
      // fall through to local storage
      // eslint-disable-next-line no-console
      console.warn("[Audit] Mongo save failed, using local fallback:", err?.message || err);
    }
  }

  upsertLocalAuditRun({
    id,
    type,
    name: payload.name,
    url,
    browser,
    viewportLabel,
    width,
    height,
    score,
    summary: payload.summary,
    raw: payload.raw,
    createdAt,
  });

  return { id, createdAt, persistToDb: false };
}

function avg01(values) {
  const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

// POST /api/audit/performance
// Body: { name?: string, url: string }
async function runPerformanceAudit(req, res, next) {
  try {
    const { name, url } = req.body || {};
    const finalUrl = requireValidUrl(url);
    if (!finalUrl) return res.status(400).json({ message: "url must be a valid http/https URL" });

    const result = await runLighthouseAudit({ url: finalUrl });

    const { id, createdAt } = await saveAuditRun({
      type: "performance",
      name,
      url: finalUrl,
      browser: "chromium",
      viewportLabel: "desktop",
      width: 1440,
      height: 900,
      score: result.score,
      summary: result.summary,
      raw: result.raw,
    });

    return res.json({ id, type: "performance", createdAt, ...result });
  } catch (err) {
    return next(err);
  }
}

// POST /api/audit/accessibility
// Body: { name?: string, url: string }
async function runAccessibilityAudit(req, res, next) {
  try {
    const { name, url } = req.body || {};
    const finalUrl = requireValidUrl(url);
    if (!finalUrl) return res.status(400).json({ message: "url must be a valid http/https URL" });

    const result = await runAxeAudit({ url: finalUrl });

    const { id, createdAt } = await saveAuditRun({
      type: "accessibility",
      name,
      url: finalUrl,
      browser: result.browser,
      viewportLabel: result.viewport?.label,
      width: result.viewport?.width,
      height: result.viewport?.height,
      score: result.score,
      summary: result.summary,
      raw: result.raw,
    });

    return res.json({ id, type: "accessibility", createdAt, ...result });
  } catch (err) {
    return next(err);
  }
}

// POST /api/audit/seo
// Body: { name?: string, url: string }
async function runSeoAudit(req, res, next) {
  try {
    const { name, url } = req.body || {};
    const finalUrl = requireValidUrl(url);
    if (!finalUrl) return res.status(400).json({ message: "url must be a valid http/https URL" });

    const result = await runSeoChecks({ url: finalUrl });

    const { id, createdAt } = await saveAuditRun({
      type: "seo",
      name,
      url: finalUrl,
      score: result.score,
      summary: result.summary,
      raw: result.raw,
    });

    return res.json({ id, type: "seo", createdAt, ...result });
  } catch (err) {
    return next(err);
  }
}

// POST /api/audit/suite
// Body: { name?: string, url: string, include?: { performance?: boolean, seo?: boolean, accessibility?: boolean } }
async function runAuditSuite(req, res, next) {
  try {
    const { name, url, include } = req.body || {};
    const finalUrl = requireValidUrl(url);
    if (!finalUrl) return res.status(400).json({ message: "url must be a valid http/https URL" });

    const inc = {
      performance: include?.performance !== false,
      seo: include?.seo !== false,
      accessibility: include?.accessibility !== false,
    };

    const suiteId = uuidv4();
    const createdAt = new Date().toISOString();
    const performancePromise = inc.performance
      ? (async () => {
          const result = await runLighthouseAudit({ url: finalUrl });
          const saved = await saveAuditRun({
            type: "performance",
            name,
            url: finalUrl,
            browser: "chromium",
            viewportLabel: "desktop",
            width: 1440,
            height: 900,
            score: result.score,
            summary: result.summary,
            raw: result.raw,
          });
          return { id: saved.id, createdAt: saved.createdAt, ...result };
        })()
      : Promise.resolve(null);

    const seoPromise = inc.seo
      ? (async () => {
          const result = await runSeoChecks({ url: finalUrl });
          const saved = await saveAuditRun({
            type: "seo",
            name,
            url: finalUrl,
            score: result.score,
            summary: result.summary,
            raw: result.raw,
          });
          return { id: saved.id, createdAt: saved.createdAt, ...result };
        })()
      : Promise.resolve(null);

    const accessibilityPromise = inc.accessibility
      ? (async () => {
          const result = await runAxeAudit({ url: finalUrl });
          const saved = await saveAuditRun({
            type: "accessibility",
            name,
            url: finalUrl,
            browser: result.browser,
            viewportLabel: result.viewport?.label,
            width: result.viewport?.width,
            height: result.viewport?.height,
            score: result.score,
            summary: result.summary,
            raw: result.raw,
          });
          return { id: saved.id, createdAt: saved.createdAt, ...result };
        })()
      : Promise.resolve(null);

    const [performance, seo, accessibility] = await Promise.all([
      performancePromise,
      seoPromise,
      accessibilityPromise,
    ]);

    const scores = {
      performance: performance?.score ?? null,
      seo: seo?.score ?? null,
      accessibility: accessibility?.score ?? null,
    };
    const averageScore = avg01(Object.values(scores));

    const suiteRecord = {
      _id: suiteId,
      name: typeof name === "string" ? name.trim() : null,
      url: finalUrl,
      performanceAuditId: performance?.id || null,
      seoAuditId: seo?.id || null,
      accessibilityAuditId: accessibility?.id || null,
      summary: { scores, averageScore },
      createdAt: new Date(createdAt),
    };

    if (isMongoConnected()) {
      try {
        await AuditSuite.create(suiteRecord);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn("[Audit] Mongo suite save failed, using local fallback:", err?.message || err);
        upsertLocalAuditSuite({
          id: suiteId,
          name: suiteRecord.name,
          url: finalUrl,
          performanceAuditId: performance?.id || null,
          seoAuditId: seo?.id || null,
          accessibilityAuditId: accessibility?.id || null,
          summary: { scores, averageScore },
          createdAt,
        });
      }
    } else {
      upsertLocalAuditSuite({
        id: suiteId,
        name: suiteRecord.name,
        url: finalUrl,
        performanceAuditId: performance?.id || null,
        seoAuditId: seo?.id || null,
        accessibilityAuditId: accessibility?.id || null,
        summary: { scores, averageScore },
        createdAt,
      });
    }

    return res.json({
      id: suiteId,
      createdAt,
      name: typeof name === "string" ? name.trim() : null,
      url: finalUrl,
      summary: { scores, averageScore },
      audits: {
        performance: performance ? { id: performance.id, score: performance.score } : null,
        seo: seo ? { id: seo.id, score: seo.score } : null,
        accessibility: accessibility ? { id: accessibility.id, score: accessibility.score } : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/audit/suite/history?limit=20
async function getAuditSuiteHistory(req, res, next) {
  try {
    const limitRaw = req.query?.limit ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;

    if (!isMongoConnected()) {
      return res.json({ items: getLocalSuiteHistory(limit) });
    }

    const rows = await AuditSuite.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      items: rows.map((r) => ({
        id: r._id,
        name: r.name,
        url: r.url,
        summary: r.summary || {},
        createdAt: r.createdAt?.toISOString?.() || r.createdAt,
        audits: {
          performance: r.performanceAuditId ? { id: r.performanceAuditId } : null,
          seo: r.seoAuditId ? { id: r.seoAuditId } : null,
          accessibility: r.accessibilityAuditId ? { id: r.accessibilityAuditId } : null,
        },
      })),
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/audit/suite/:id
async function getAuditSuiteById(req, res, next) {
  try {
    const id = req.params?.id;
    if (!isMongoConnected()) {
      const localRow = getLocalSuiteById(id);
      if (!localRow) return res.status(404).json({ message: "Not found" });
      return res.json(localRow);
    }

    const row = await AuditSuite.findById(id).lean();
    if (!row) return res.status(404).json({ message: "Not found" });

    const [perf, seo, a11y] = await Promise.all([
      row.performanceAuditId ? AuditRun.findById(row.performanceAuditId).lean() : null,
      row.seoAuditId ? AuditRun.findById(row.seoAuditId).lean() : null,
      row.accessibilityAuditId ? AuditRun.findById(row.accessibilityAuditId).lean() : null,
    ]);

    function mapAudit(audit) {
      if (!audit) return null;
      return {
        id: audit._id,
        type: audit.type,
        name: audit.name,
        url: audit.url,
        browser: audit.browser,
        viewportLabel: audit.viewportLabel,
        width: audit.width,
        height: audit.height,
        score: audit.score,
        summary: audit.summary || {},
        raw: audit.raw || {},
        createdAt: audit.createdAt?.toISOString?.() || audit.createdAt,
      };
    }

    return res.json({
      id: row._id,
      name: row.name,
      url: row.url,
      summary: row.summary || {},
      createdAt: row.createdAt?.toISOString?.() || row.createdAt,
      audits: {
        performance: mapAudit(perf),
        seo: mapAudit(seo),
        accessibility: mapAudit(a11y),
      },
    });
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/audit/suite/:id
async function deleteAuditSuiteById(req, res, next) {
  try {
    const id = req.params?.id;
    if (!isMongoConnected()) {
      const result = deleteLocalSuiteById(id);
      if (!result.deleted) return res.status(404).json({ message: "Not found" });
      return res.json({ ok: true, id });
    }

    const row = await AuditSuite.findById(id).lean();
    if (!row) return res.status(404).json({ message: "Not found" });

    const linkedAuditIds = [
      row.performanceAuditId,
      row.seoAuditId,
      row.accessibilityAuditId,
    ].filter(Boolean);

    await Promise.all([
      AuditSuite.deleteOne({ _id: id }),
      linkedAuditIds.length ? AuditRun.deleteMany({ _id: { $in: linkedAuditIds } }) : Promise.resolve(),
    ]);

    return res.json({ ok: true, id });
  } catch (err) {
    return next(err);
  }
}

// GET /api/audit/history?type=performance&limit=20
async function getAuditHistory(req, res, next) {
  try {
    const type = req.query?.type ? String(req.query.type) : null;
    const limitRaw = req.query?.limit ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;

    if (!isMongoConnected()) {
      return res.json({ items: getLocalAuditHistory({ type, limit }) });
    }

    const filter = type ? { type } : {};
    const rows = await AuditRun.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      items: rows.map((r) => ({
        id: r._id,
        type: r.type,
        name: r.name,
        url: r.url,
        browser: r.browser,
        viewportLabel: r.viewportLabel,
        width: r.width,
        height: r.height,
        score: r.score,
        createdAt: r.createdAt?.toISOString?.() || r.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/audit/:id
async function getAuditById(req, res, next) {
  try {
    const id = req.params?.id;
    if (!isMongoConnected()) {
      const local = getLocalAuditById(id);
      if (!local) return res.status(404).json({ message: "Not found" });
      return res.json(local);
    }

    const row = await AuditRun.findById(id).lean();
    if (!row) return res.status(404).json({ message: "Not found" });

    return res.json({
      id: row._id,
      type: row.type,
      name: row.name,
      url: row.url,
      browser: row.browser,
      viewportLabel: row.viewportLabel,
      width: row.width,
      height: row.height,
      score: row.score,
      summary: row.summary || {},
      raw: row.raw || {},
      createdAt: row.createdAt?.toISOString?.() || row.createdAt,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  runPerformanceAudit,
  runAccessibilityAudit,
  runSeoAudit,
  runAuditSuite,
  getAuditSuiteHistory,
  getAuditSuiteById,
  deleteAuditSuiteById,
  getAuditHistory,
  getAuditById,
};
