const DesignValidationRun = require("../models/DesignValidationRun");
const DesignValidationItem = require("../models/DesignValidationItem");
const { isMongoConnected } = require("../database/mongo");
const {
  getLocalDesignHistory,
  getLocalDesignRunById,
} = require("../storage/localDesignValidationStore");

// GET /api/design/history?limit=20
async function getDesignHistory(req, res, next) {
  try {
    const limitRaw = req.query?.limit ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;

    if (!isMongoConnected()) {
      const rows = await getLocalDesignHistory(limit);
      return res.json({
        items: rows.map((r) => ({
          id: r.id,
          name: r.name,
          websiteUrl: r.websiteUrl,
          sourceType: r.sourceType,
          matchPercent: typeof r.summary?.matchPercent === "number" ? r.summary.matchPercent : null,
          createdAt: r.createdAt,
          designImagePath: r.designImagePath || null,
        })),
      });
    }

    const rows = await DesignValidationRun.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      items: rows.map((r) => ({
        id: r._id,
        name: r.name,
        websiteUrl: r.websiteUrl,
        sourceType: r.sourceType,
        matchPercent: typeof r.summary?.matchPercent === "number" ? r.summary.matchPercent : null,
        createdAt: r.createdAt?.toISOString?.() || r.createdAt,
        designImagePath: r.designImagePath || null,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/design/:id
async function getDesignRunById(req, res, next) {
  try {
    const id = req.params?.id;
    if (!id) return res.status(400).json({ message: "id is required" });

    if (!isMongoConnected()) {
      const local = await getLocalDesignRunById(id);
      if (!local) return res.status(404).json({ message: "Not found" });
      const { run, items } = local;
      return res.json({
        id: run.id,
        name: run.name,
        websiteUrl: run.websiteUrl,
        sourceType: run.sourceType,
        designImagePath: run.designImagePath || null,
        summary: run.summary || null,
        analysis: run.analysis || null,
        aiSummary: run.aiSummary || null,
        createdAt: run.createdAt,
        items: items.map((it) => ({
          id: it.id,
          browser: it.browser,
          viewport: {
            label: it.viewportLabel,
            width: it.width,
            height: it.height,
          },
          designImagePath: it.designImagePath,
          websiteImagePath: it.websiteImagePath,
          diffImagePath: it.diffImagePath,
          mismatchPercent: it.mismatchPercent,
          matchPercent: it.matchPercent,
          boxes: it.boxes || [],
          issues: it.issues || [],
          analysis: it.analysis || null,
          createdAt: it.createdAt,
        })),
      });
    }

    const run = await DesignValidationRun.findById(id).lean();
    if (!run) return res.status(404).json({ message: "Not found" });

    const items = await DesignValidationItem.find({ runId: id })
      .sort({ mismatchPercent: -1 })
      .lean();

    return res.json({
      id: run._id,
      name: run.name,
      websiteUrl: run.websiteUrl,
      sourceType: run.sourceType,
      designImagePath: run.designImagePath || null,
      summary: run.summary || null,
      analysis: run.analysis || null,
      aiSummary: run.aiSummary || null,
      createdAt: run.createdAt?.toISOString?.() || run.createdAt,
      items: items.map((it) => ({
        id: it._id,
        browser: it.browser,
        viewport: {
          label: it.viewportLabel,
          width: it.width,
          height: it.height,
        },
        designImagePath: it.designImagePath,
        websiteImagePath: it.websiteImagePath,
        diffImagePath: it.diffImagePath,
        mismatchPercent: it.mismatchPercent,
        matchPercent: it.matchPercent,
        boxes: it.boxes || [],
        issues: it.issues || [],
        analysis: it.analysis || null,
        createdAt: it.createdAt?.toISOString?.() || it.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getDesignHistory, getDesignRunById };
