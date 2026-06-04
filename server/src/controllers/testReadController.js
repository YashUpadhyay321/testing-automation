const { getTestHistory, getTestRunDetails } = require("../services/testReadService");

// GET /api/test/history
async function getHistory(req, res, next) {
  try {
    const limitRaw = req.query?.limit;
    const limitNum = limitRaw ? Number(limitRaw) : 20;
    const limit = Number.isFinite(limitNum) ? Math.min(Math.max(limitNum, 1), 100) : 20;

    const items = await getTestHistory({ limit });
    return res.json({ items });
  } catch (err) {
    return next(err);
  }
}

// GET /api/test/:id
async function getRunById(req, res, next) {
  try {
    const id = req.params?.id;
    if (!id) return res.status(400).json({ message: "id is required" });

    const run = await getTestRunDetails({ id });
    if (!run) return res.status(404).json({ message: "Not found" });

    return res.json(run);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getHistory, getRunById };

