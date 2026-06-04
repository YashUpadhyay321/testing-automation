const { v4: uuidv4 } = require("uuid");
const { runUploadDesignValidation } = require("../services/uploadDesignValidationService");
const { runFigmaDesignValidation } = require("../services/figmaDesignValidationService");
const DesignValidationRun = require("../models/DesignValidationRun");
const DesignValidationItem = require("../models/DesignValidationItem");
const { normalizeHttpUrl } = require("../utils/normalizeUrl");

function requireValidUrl(url) {
  return normalizeHttpUrl(url);
}

function isAllowedImageUpload(file) {
  if (!file) return false;
  const mime = String(file.mimetype || "").toLowerCase();
  const ext = String(file.originalname || "").toLowerCase();
  const okMime = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
  const okExt = [".png", ".jpg", ".jpeg", ".webp"];
  return okMime.has(mime) || okExt.some((e) => ext.endsWith(e));
}

// POST /api/design/validate-upload
async function validateWithUpload(req, res, next) {
  try {
    const { websiteUrl, name } = req.body || {};
    const file = req.file;

    const finalWebsiteUrl = requireValidUrl(websiteUrl);
    if (!finalWebsiteUrl) return res.status(400).json({ message: "websiteUrl must be valid http/https URL" });
    if (!file) return res.status(400).json({ message: "designImage file is required" });
    if (!isAllowedImageUpload(file)) return res.status(400).json({ message: "designImage must be PNG/JPG/JPEG/WEBP" });

    const runId = uuidv4();
    const createdAt = new Date().toISOString();

    const result = await runUploadDesignValidation({
      runId,
      name: typeof name === "string" ? name.trim() : "",
      websiteUrl: finalWebsiteUrl,
      uploadFile: file,
    });

    await DesignValidationRun.create({
      _id: runId,
      name: result.name || null,
      websiteUrl: finalWebsiteUrl,
      sourceType: "upload",
      designImagePath: result.designImagePath,
      summary: result.summary,
      aiSummary: result.aiSummary,
      createdAt: new Date(createdAt),
    });

    for (const item of result.items) {
      await DesignValidationItem.create({
        _id: item.id,
        runId,
        browser: item.browser,
        viewportLabel: item.viewport.label,
        width: item.viewport.width,
        height: item.viewport.height,
        designImagePath: item.designImagePath,
        websiteImagePath: item.websiteImagePath,
        diffImagePath: item.diffImagePath,
        mismatchPercent: item.mismatchPercent,
        matchPercent: item.matchPercent,
        boxes: item.boxes || [],
        issues: item.issues || [],
        createdAt: new Date(createdAt),
      });
    }

    return res.json({ id: runId, createdAt, ...result });
  } catch (err) {
    return next(err);
  }
}

// POST /api/design/validate-figma (optional legacy flow)
async function validateWithFigma(req, res, next) {
  try {
    const { name, websiteUrl, figmaUrl } = req.body || {};
    const finalWebsiteUrl = requireValidUrl(websiteUrl);
    if (!finalWebsiteUrl) return res.status(400).json({ message: "websiteUrl must be valid http/https URL" });
    if (!figmaUrl || typeof figmaUrl !== "string") return res.status(400).json({ message: "figmaUrl is required" });
    if (!process.env.FIGMA_ACCESS_TOKEN) return res.status(500).json({ message: "Server missing FIGMA_ACCESS_TOKEN" });

    const runId = uuidv4();
    const createdAt = new Date().toISOString();
    const result = await runFigmaDesignValidation({
      runId,
      name: typeof name === "string" ? name.trim() : "",
      websiteUrl: finalWebsiteUrl,
      figmaUrl,
    });

    await DesignValidationRun.create({
      _id: runId,
      name: result.name || null,
      websiteUrl: finalWebsiteUrl,
      sourceType: "figma",
      figmaFileKey: result.figma.fileKey,
      figmaNodeId: result.figma.nodeId || null,
      summary: result.summary,
      aiSummary: result.aiSummary,
      createdAt: new Date(createdAt),
    });

    for (const item of result.items) {
      await DesignValidationItem.create({
        _id: item.id,
        runId,
        browser: item.browser,
        viewportLabel: item.viewport.label,
        width: item.viewport.width,
        height: item.viewport.height,
        designImagePath: item.figmaImagePath,
        websiteImagePath: item.websiteImagePath,
        diffImagePath: item.diffImagePath,
        mismatchPercent: item.mismatchPercent,
        matchPercent: item.matchPercent,
        boxes: item.boxes || [],
        issues: item.issues || [],
        createdAt: new Date(createdAt),
      });
    }

    return res.json({ id: runId, createdAt, ...result });
  } catch (err) {
    return next(err);
  }
}

module.exports = { validateWithUpload, validateWithFigma };
