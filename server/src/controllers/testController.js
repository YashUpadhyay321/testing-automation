const { createTestRun } = require("../services/testService");
const { deleteTestRunById } = require("../services/testDeleteService");
const { normalizeHttpUrl } = require("../utils/normalizeUrl");

// POST /api/test/start
// Body: { name?: string, url: string, options?: { browsers?: string[], viewports?: string[] } }
async function startTest(req, res, next) {
  try {
    const { name, url, options } = req.body || {};

    if (!url || typeof url !== "string") {
      return res.status(400).json({ message: "url is required" });
    }

    // Accept both "https://example.com" and "example.com"
    const finalUrl = normalizeHttpUrl(url);
    if (!finalUrl) return res.status(400).json({ message: "url must be a valid URL" });

    const testRun = await createTestRun({
      name: typeof name === "string" ? name.trim() : "",
      url: finalUrl,
      options,
    });
    // Step 2 runs synchronously and returns screenshots.
    return res.status(200).json(testRun);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/test/:id
async function deleteTest(req, res, next) {
  try {
    const id = req.params?.id;
    if (!id) return res.status(400).json({ message: "id is required" });

    const result = await deleteTestRunById({ id });
    if (!result.deleted) return res.status(404).json({ message: "Not found" });

    return res.status(200).json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = { startTest, deleteTest };
