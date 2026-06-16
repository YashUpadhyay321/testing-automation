const { v4: uuidv4 } = require("uuid");
const { runUploadDesignValidation } = require("../services/uploadDesignValidationService");
const { runFigmaDesignValidation } = require("../services/figmaDesignValidationService");
const DesignValidationRun = require("../models/DesignValidationRun");
const DesignValidationItem = require("../models/DesignValidationItem");
const { normalizeHttpUrl } = require("../utils/normalizeUrl");
const { isMongoConnected } = require("../database/mongo");
const {
  upsertLocalDesignValidationRun,
  upsertLocalDesignValidationItems,
} = require("../storage/localDesignValidationStore");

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

function mapUploadRun(result, runId, finalWebsiteUrl, createdAt, name) {
  return {
    _id: runId,
    name: result.name || null,
    websiteUrl: finalWebsiteUrl,
    sourceType: "upload",
    designImagePath: result.designImagePath,
    summary: result.summary,
    analysis: result.analysis || null,
    aiSummary: result.aiSummary,
    createdAt: new Date(createdAt),
    __local: {
      id: runId,
      name: result.name || null,
      websiteUrl: finalWebsiteUrl,
      sourceType: "upload",
      designImagePath: result.designImagePath,
      summary: result.summary,
      analysis: result.analysis || null,
      aiSummary: result.aiSummary,
      createdAt,
    },
    __localItems: result.items.map((item) => ({
      id: item.id,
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
      analysis: item.analysis || null,
      createdAt,
    })),
  };
}

function mapFigmaRun(result, runId, finalWebsiteUrl, createdAt) {
  return {
    _id: runId,
    name: result.name || null,
    websiteUrl: finalWebsiteUrl,
    sourceType: "figma",
    figmaFileKey: result.figma.fileKey,
    figmaNodeId: result.figma.nodeId || null,
    summary: result.summary,
    analysis: result.analysis || null,
    aiSummary: result.aiSummary,
    createdAt: new Date(createdAt),
    __local: {
      id: runId,
      name: result.name || null,
      websiteUrl: finalWebsiteUrl,
      sourceType: "figma",
      figmaFileKey: result.figma.fileKey,
      figmaNodeId: result.figma.nodeId || null,
      summary: result.summary,
      analysis: result.analysis || null,
      aiSummary: result.aiSummary,
      createdAt,
    },
    __localItems: result.items.map((item) => ({
      id: item.id,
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
      analysis: item.analysis || null,
      createdAt,
    })),
  };
}

async function persistDesignValidation({ runPayload, itemPayloads }) {
  if (isMongoConnected()) {
    try {
      await DesignValidationRun.create({
        _id: runPayload._id,
        name: runPayload.name,
        websiteUrl: runPayload.websiteUrl,
        sourceType: runPayload.sourceType,
        designImagePath: runPayload.designImagePath,
        figmaFileKey: runPayload.figmaFileKey,
        figmaNodeId: runPayload.figmaNodeId,
        summary: runPayload.summary,
        analysis: runPayload.analysis || null,
        aiSummary: runPayload.aiSummary,
        createdAt: runPayload.createdAt,
      });
      await DesignValidationItem.insertMany(
        itemPayloads.map((item) => ({
          _id: item.id,
          runId: item.runId,
          browser: item.browser,
          viewportLabel: item.viewportLabel,
          width: item.width,
          height: item.height,
          designImagePath: item.designImagePath,
          websiteImagePath: item.websiteImagePath,
          diffImagePath: item.diffImagePath,
          mismatchPercent: item.mismatchPercent,
          matchPercent: item.matchPercent,
          boxes: item.boxes,
          issues: item.issues,
          analysis: item.analysis || null,
          createdAt: new Date(item.createdAt),
        }))
      );
      return;
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[Design] Mongo save failed, using local fallback:", err?.message || err);
    }
  }

  upsertLocalDesignValidationRun(runPayload.__local);
  upsertLocalDesignValidationItems(itemPayloads);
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

    const runPayload = mapUploadRun(result, runId, finalWebsiteUrl, createdAt);
    await persistDesignValidation({ runPayload, itemPayloads: runPayload.__localItems });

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

    const runPayload = mapFigmaRun(result, runId, finalWebsiteUrl, createdAt);
    await persistDesignValidation({ runPayload, itemPayloads: runPayload.__localItems });

    return res.json({ id: runId, createdAt, ...result });
  } catch (err) {
    return next(err);
  }
}

module.exports = { validateWithUpload, validateWithFigma };
