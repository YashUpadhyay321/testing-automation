const { createTestRun } = require("../services/testService");

// POST /api/test/start
// Body: { url: string }
async function startTest(req, res, next) {
  try {
    const { url } = req.body || {};

    if (!url || typeof url !== "string") {
      return res.status(400).json({ message: "url is required" });
    }

    // Lightweight validation (we'll harden later)
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return res.status(400).json({ message: "url must be a valid URL" });
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return res.status(400).json({ message: "url must start with http/https" });
    }

    const testRun = await createTestRun({ url: parsed.toString() });
    return res.status(202).json(testRun);
  } catch (err) {
    return next(err);
  }
}

module.exports = { startTest };

