const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const pixelmatchModule = require("pixelmatch");
const { createWorker, PSM } = require("tesseract.js");
const { PNG } = require("pngjs");
const sharp = require("sharp");

const {
  DEFAULT_VIEWPORTS,
  VIEWPORT_PRESETS,
  DEFAULT_BROWSERS,
} = require("./testing/responsiveRunner");

const pixelmatch = pixelmatchModule.default || pixelmatchModule;

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function screenshotsRootDir() {
  return path.resolve(process.env.SCREENSHOTS_DIR || "./screenshots");
}

function publicPathFor(fileAbsolutePath) {
  const root = screenshotsRootDir();
  const rel = path.relative(root, fileAbsolutePath).replaceAll("\\", "/");
  return `/screenshots/${rel}`;
}

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeText(text) {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

function textSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return Math.min(0.98, 0.7 + ratio * 0.25);
  }

  const tokensA = new Set(tokenizeText(na));
  const tokensB = new Set(tokenizeText(nb));
  if (!tokensA.size || !tokensB.size) return 0;
  let shared = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) shared += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return shared / union;
}

function bboxToRect(bbox) {
  const x0 = Number(bbox?.x0 ?? bbox?.left ?? 0);
  const y0 = Number(bbox?.y0 ?? bbox?.top ?? 0);
  const x1 = Number(bbox?.x1 ?? (bbox?.left ?? 0) + (bbox?.width ?? 0));
  const y1 = Number(bbox?.y1 ?? (bbox?.top ?? 0) + (bbox?.height ?? 0));
  const width = Math.max(0, x1 - x0);
  const height = Math.max(0, y1 - y0);
  return {
    x: Math.round(Number.isFinite(x0) ? x0 : 0),
    y: Math.round(Number.isFinite(y0) ? y0 : 0),
    width: Math.round(Number.isFinite(width) ? width : 0),
    height: Math.round(Number.isFinite(height) ? height : 0),
  };
}

function scaleRect(rect, sourceSize, targetSize) {
  const sourceWidth = Math.max(1, Number(sourceSize?.width || 1));
  const sourceHeight = Math.max(1, Number(sourceSize?.height || 1));
  const targetWidth = Math.max(1, Number(targetSize?.width || 1));
  const targetHeight = Math.max(1, Number(targetSize?.height || 1));
  return {
    x: (rect.x / sourceWidth) * targetWidth,
    y: (rect.y / sourceHeight) * targetHeight,
    width: (rect.width / sourceWidth) * targetWidth,
    height: (rect.height / sourceHeight) * targetHeight,
  };
}

function roundMetrics(rect) {
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

function percentRect(rect, baseSize) {
  const width = Math.max(1, Number(baseSize?.width || 1));
  const height = Math.max(1, Number(baseSize?.height || 1));
  return {
    xPct: rect.x / width,
    yPct: rect.y / height,
    widthPct: rect.width / width,
    heightPct: rect.height / height,
  };
}

function severityFromDelta(delta, thresholds) {
  if (!Number.isFinite(delta)) return "info";
  const abs = Math.abs(delta);
  if (abs >= (thresholds?.critical ?? 24)) return "critical";
  if (abs >= (thresholds?.warning ?? 12)) return "warning";
  if (abs >= (thresholds?.info ?? 6)) return "info";
  return "ok";
}

function estimateOcrTypography(lineRect, lineText) {
  const estimatedFontSize = Math.max(10, Math.round(lineRect.height * 0.78));
  const estimatedLineHeight = Math.max(estimatedFontSize + 2, Math.round(lineRect.height));
  return {
    estimatedFontSize,
    estimatedLineHeight,
    textDensity: lineText ? lineText.length / Math.max(1, lineRect.width) : 0,
  };
}

function flattenOcrLines(pageData, sourceSize, designSize) {
  const lines = [];
  const blocks = Array.isArray(pageData?.blocks) ? pageData.blocks : [];
  const source = {
    width: Math.max(1, Number(sourceSize?.width || designSize?.width || 1)),
    height: Math.max(1, Number(sourceSize?.height || designSize?.height || 1)),
  };
  const target = {
    width: Math.max(1, Number(designSize?.width || source.width || 1)),
    height: Math.max(1, Number(designSize?.height || source.height || 1)),
  };

  for (const block of blocks) {
    for (const paragraph of block.paragraphs || []) {
      for (const line of paragraph.lines || []) {
        const text = String(line.text || "").replace(/\s+/g, " ").trim();
        if (!text) continue;
        const rect = roundMetrics(scaleRect(bboxToRect(line.bbox), source, target));
        const confidence = Number(
          line.confidence ?? paragraph.confidence ?? block.confidence ?? pageData?.confidence ?? 0
        );
        const estimates = estimateOcrTypography(rect, text);
        lines.push({
          text,
          normalizedText: normalizeText(text),
          confidence: Number.isFinite(confidence) ? confidence : 0,
          bbox: rect,
          percentBox: percentRect(rect, target),
          estimatedFontSize: estimates.estimatedFontSize,
          estimatedLineHeight: estimates.estimatedLineHeight,
          textDensity: estimates.textDensity,
        });
      }
    }
  }

  return lines.sort((a, b) => (a.bbox.y - b.bbox.y) || (a.bbox.x - b.bbox.x));
}

async function preprocessDesignForOcr(designAbsPath, designSize) {
  const sourceWidth = Math.max(1, Number(designSize?.width || 1));
  const targetWidth = Math.min(
    Math.max(Math.round(sourceWidth * 1.5), 1200),
    Math.max(sourceWidth, 2200)
  );
  const base = sharp(designAbsPath).rotate();
  const resized = base.resize({
    width: targetWidth,
    withoutEnlargement: false,
    fit: "inside",
  });
  const normalized = resized.grayscale().normalize().sharpen();
  const { data, info } = await normalized.png().toBuffer({ resolveWithObject: true });
  return {
    buffer: data,
    width: info.width,
    height: info.height,
  };
}

function compactFontFamily(fontFamily) {
  const family = String(fontFamily || "")
    .split(",")[0]
    .replace(/['"]/g, "")
    .trim();
  return family || null;
}

function summarizeTypographySamples(samples = []) {
  const deduped = new Map();

  for (const sample of samples) {
    const text = String(sample?.text || "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const key = normalizeText(text);
    const area = Math.max(0, Number(sample?.width || 0) * Number(sample?.height || 0));
    const existing = deduped.get(key);
    if (!existing || area < existing.area) {
      deduped.set(key, {
        ...sample,
        text,
        normalizedText: key,
        fontSize: Number(sample.fontSize || 0) || null,
        lineHeight: Number(sample.lineHeight || 0) || null,
        fontWeight: String(sample.fontWeight || ""),
        fontStyle: String(sample.fontStyle || ""),
        fontFamily: compactFontFamily(sample.fontFamily),
        textTransform: String(sample.textTransform || ""),
        letterSpacing: String(sample.letterSpacing || ""),
        area,
      });
    }
  }

  return Array.from(deduped.values()).sort((a, b) => a.area - b.area);
}

function matchOcrToTypography(ocrLines, typographySamples, screenshotSize, designSize) {
  const lines = Array.isArray(ocrLines) ? ocrLines : [];
  const samples = summarizeTypographySamples(typographySamples);
  const comparisons = [];
  const issues = [];
  const analyzedLines = lines.slice(0, 24);

  let matchedCount = 0;
  let unmatchedCount = 0;
  let lowConfidenceCount = 0;
  let fontSizeDriftCount = 0;
  let lineHeightDriftCount = 0;
  let spacingDriftCount = 0;
  let textMismatchCount = 0;
  let sumFontSizeDelta = 0;
  let sumLineHeightDelta = 0;
  let sumXDelta = 0;
  let sumYDelta = 0;
  let sumSimilarity = 0;

  for (const line of analyzedLines) {
    if (line.confidence < 55) lowConfidenceCount += 1;

    let best = null;
    for (const sample of samples) {
      const similarity = textSimilarity(line.text, sample.text);
      if (!best || similarity > best.similarity) {
        best = { sample, similarity };
      }
    }

    const imageRect = scaleRect(line.bbox, designSize, screenshotSize);
    const scaledImageRect = roundMetrics(imageRect);

    if (!best || best.similarity < 0.35) {
      unmatchedCount += 1;
      const issue = {
        type: "ocr",
        severity: line.confidence >= 70 ? "warning" : "info",
        message: `Text not matched in the live page: "${line.text}"`,
      };
      issues.push(issue);
      comparisons.push({
        text: line.text,
        confidence: line.confidence,
        similarity: best?.similarity ?? 0,
        image: {
          bbox: line.bbox,
          scaledBBox: scaledImageRect,
          estimatedFontSize: line.estimatedFontSize,
          estimatedLineHeight: line.estimatedLineHeight,
        },
        live: null,
        issues: [issue],
      });
      continue;
    }

    matchedCount += 1;
    sumSimilarity += best.similarity;

    const sample = best.sample;
    const fontSizeDelta = sample.fontSize == null ? null : sample.fontSize - line.estimatedFontSize;
    const lineHeightBase = sample.lineHeight == null ? sample.fontSize || null : sample.lineHeight;
    const lineHeightDelta = lineHeightBase == null ? null : lineHeightBase - line.estimatedLineHeight;
    const xDelta = Number(sample.x || 0) - scaledImageRect.x;
    const yDelta = Number(sample.y || 0) - scaledImageRect.y;
    const widthDelta = Number(sample.width || 0) - scaledImageRect.width;
    const heightDelta = Number(sample.height || 0) - scaledImageRect.height;

    const matchIssues = [];
    if (fontSizeDelta != null && Math.abs(fontSizeDelta) >= 4) {
      fontSizeDriftCount += 1;
      const issue = {
        type: "typography",
        severity: severityFromDelta(fontSizeDelta, { info: 2, warning: 4, critical: 8 }),
        message: `Font size differs by ${fontSizeDelta > 0 ? "+" : ""}${fontSizeDelta.toFixed(0)}px.`,
      };
      matchIssues.push(issue);
      issues.push(issue);
    }
    if (lineHeightDelta != null && Math.abs(lineHeightDelta) >= 6) {
      lineHeightDriftCount += 1;
      const issue = {
        type: "typography",
        severity: severityFromDelta(lineHeightDelta, { info: 3, warning: 6, critical: 12 }),
        message: `Line height differs by ${lineHeightDelta > 0 ? "+" : ""}${lineHeightDelta.toFixed(0)}px.`,
      };
      matchIssues.push(issue);
      issues.push(issue);
    }

    const spacingMagnitude = Math.max(Math.abs(xDelta), Math.abs(yDelta), Math.abs(widthDelta), Math.abs(heightDelta));
    if (spacingMagnitude >= 10) {
      spacingDriftCount += 1;
      const issue = {
        type: "spacing",
        severity: severityFromDelta(spacingMagnitude, { info: 8, warning: 16, critical: 32 }),
        message: `Spacing drift: x ${xDelta > 0 ? "+" : ""}${xDelta.toFixed(0)}px, y ${yDelta > 0 ? "+" : ""}${yDelta.toFixed(0)}px.`,
      };
      matchIssues.push(issue);
      issues.push(issue);
    }

    if (best.similarity < 0.75) {
      textMismatchCount += 1;
      const issue = {
        type: "ocr",
        severity: "warning",
        message: `Text content differs from the design image: "${line.text}"`,
      };
      matchIssues.push(issue);
      issues.push(issue);
    }

    sumFontSizeDelta += fontSizeDelta || 0;
    sumLineHeightDelta += lineHeightDelta || 0;
    sumXDelta += xDelta;
    sumYDelta += yDelta;

    comparisons.push({
      text: line.text,
      confidence: line.confidence,
      similarity: best.similarity,
      image: {
        bbox: line.bbox,
        scaledBBox: scaledImageRect,
        estimatedFontSize: line.estimatedFontSize,
        estimatedLineHeight: line.estimatedLineHeight,
      },
      live: {
        text: sample.text,
        tag: sample.tag || null,
        fontSize: sample.fontSize,
        lineHeight: sample.lineHeight,
        fontWeight: sample.fontWeight || null,
        fontStyle: sample.fontStyle || null,
        fontFamily: sample.fontFamily || null,
        textTransform: sample.textTransform || null,
        letterSpacing: sample.letterSpacing || null,
        bbox: {
          x: Number(sample.x || 0),
          y: Number(sample.y || 0),
          width: Number(sample.width || 0),
          height: Number(sample.height || 0),
        },
      },
      deltas: {
        fontSizeDelta,
        lineHeightDelta,
        xDelta,
        yDelta,
        widthDelta,
        heightDelta,
      },
      issues: matchIssues,
    });
  }

  const summary = {
    lineCount: lines.length,
    analyzedLineCount: analyzedLines.length,
    matchedCount,
    unmatchedCount,
    lowConfidenceCount,
    fontSizeDriftCount,
    lineHeightDriftCount,
    spacingDriftCount,
    textMismatchCount,
    avgSimilarity: matchedCount ? sumSimilarity / matchedCount : 0,
    avgFontSizeDelta: matchedCount ? sumFontSizeDelta / matchedCount : 0,
    avgLineHeightDelta: matchedCount ? sumLineHeightDelta / matchedCount : 0,
    avgXDelta: matchedCount ? sumXDelta / matchedCount : 0,
    avgYDelta: matchedCount ? sumYDelta / matchedCount : 0,
  };

  return {
    comparisons,
    issues,
    summary,
  };
}

async function runDesignOcr(designAbsPath, designSize) {
  const worker = await createWorker("eng");
  try {
    const processed = await preprocessDesignForOcr(designAbsPath, designSize);
    const attempts = [
      { label: "preprocessed-sparse", source: processed.buffer, psm: PSM.SPARSE_TEXT },
      { label: "preprocessed-auto", source: processed.buffer, psm: PSM.AUTO },
      { label: "original-auto", source: designAbsPath, psm: PSM.AUTO },
    ];

    const results = [];
    for (const attempt of attempts) {
      try {
        await worker.setParameters({
          tessedit_pageseg_mode: String(attempt.psm),
          preserve_interword_spaces: "1",
          user_defined_dpi: "300",
        });

        const result = await worker.recognize(attempt.source, undefined, {
          text: true,
          blocks: true,
          layoutBlocks: true,
          hocr: true,
          tsv: true,
          words: true,
        });
        const page = result?.data || {};
        const lines = flattenOcrLines(
          page,
          { width: processed.width, height: processed.height },
          designSize || { width: processed.width, height: processed.height }
        );

        results.push({
          label: attempt.label,
          page,
          lines,
          text: String(page.text || "").trim(),
          confidence: Number(page.confidence || 0),
        });

        if (lines.length >= 8) {
          break;
        }
      } catch {
        // Ignore and try the next OCR mode.
      }
    }

    const best =
      results.sort((a, b) => {
        const scoreA = a.lines.length * 1000 + a.text.length + a.confidence;
        const scoreB = b.lines.length * 1000 + b.text.length + b.confidence;
        return scoreB - scoreA;
      })[0] || {
        text: "",
        confidence: 0,
        lines: [],
      };

    return {
      text: best.text,
      confidence: best.confidence,
      lines: best.lines,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

async function readUploadAsPng(uploadAbsPath, mimeType) {
  if (!fs.existsSync(uploadAbsPath)) {
    const err = new Error(
      `Uploaded design image was not found at ${uploadAbsPath}. The temp upload may have been cleaned up too early.`
    );
    err.code = "UPLOAD_MISSING";
    throw err;
  }
  const buf = fs.readFileSync(uploadAbsPath);
  if (mimeType === "image/png" || uploadAbsPath.toLowerCase().endsWith(".png")) {
    return PNG.sync.read(buf);
  }

  // jpeg / webp / other formats supported by sharp
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = new PNG({ width: info.width, height: info.height });
  out.data = Buffer.from(data);
  return out;
}

function resizeNearest(src, width, height) {
  if (src.width === width && src.height === height) return src;
  const dst = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    const sy = Math.floor((y / height) * src.height);
    for (let x = 0; x < width; x += 1) {
      const sx = Math.floor((x / width) * src.width);
      const si = (sy * src.width + sx) * 4;
      const di = (y * width + x) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = src.data[si + 3];
    }
  }
  return dst;
}

function diffBoundingBoxes(diffPng, width, height) {
  const boxes = [];
  const cell = 32;
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      let changed = 0;
      const x2 = Math.min(width, x + cell);
      const y2 = Math.min(height, y + cell);
      for (let yy = y; yy < y2; yy += 1) {
        for (let xx = x; xx < x2; xx += 1) {
          const idx = (yy * width + xx) * 4;
          const a = diffPng.data[idx + 3];
          const r = diffPng.data[idx];
          const g = diffPng.data[idx + 1];
          const b = diffPng.data[idx + 2];
          if (a && (r || g || b)) changed += 1;
        }
      }
      if (changed > (cell * cell) * 0.08) {
        boxes.push({ x, y, width: x2 - x, height: y2 - y, density: changed / (cell * cell) });
      }
    }
  }
  return boxes.slice(0, 30);
}

function heuristicIssues({ mismatchPercent, boxes }) {
  const issues = [];
  if (mismatchPercent > 10) issues.push({ type: "layout", severity: "critical", message: "Large difference vs design image." });
  else if (mismatchPercent > 3) issues.push({ type: "layout", severity: "warning", message: "Moderate difference vs design image." });
  else if (mismatchPercent > 1) issues.push({ type: "styling", severity: "info", message: "Small styling differences detected." });
  if (boxes.length > 8) issues.push({ type: "alignment", severity: "warning", message: "Multiple mismatch regions; check spacing/alignment." });
  return issues;
}

function typographyDriftSeverity(actual, expected) {
  const diff = Math.abs((actual || 0) - (expected || 0));
  if (diff >= 6) return "critical";
  if (diff >= 3) return "warning";
  if (diff >= 1) return "info";
  return "ok";
}

async function collectTypographySamples(page, limit = 12) {
  return page.evaluate((maxItems) => {
    const selector = "h1,h2,h3,h4,h5,h6,p,li,a,button,label,span,div";
    const samples = [];
    const byText = new Map();

    function normalize(text) {
      return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    }

    function isVisible(el) {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style &&
        style.visibility !== "hidden" &&
        style.display !== "none" &&
        rect.width > 0 &&
        rect.height > 0
      );
    }

    const elements = Array.from(document.querySelectorAll(selector));
    for (const el of elements) {
      if (samples.length >= maxItems * 3) break;
      if (!(el instanceof Element)) continue;
      if (!isVisible(el)) continue;

      const text = String(el.innerText || el.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (!text || text.length < 2 || text.length > 120) continue;

      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const sample = {
        text: text.slice(0, 120),
        tag: el.tagName.toLowerCase(),
        fontSize: parseFloat(style.fontSize) || null,
        lineHeight: style.lineHeight === "normal" ? null : parseFloat(style.lineHeight) || null,
        fontWeight: style.fontWeight || null,
        fontStyle: style.fontStyle || null,
        fontFamily: style.fontFamily || null,
        textTransform: style.textTransform || null,
        letterSpacing: style.letterSpacing || null,
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        area: Math.round(rect.width * rect.height),
      };

      const key = normalize(sample.text);
      if (!key) continue;

      const existing = byText.get(key);
      if (!existing || sample.area < existing.area) {
        byText.set(key, sample);
      }
    }

    return Array.from(byText.values())
      .sort((a, b) => a.area - b.area)
      .slice(0, maxItems);
  }, limit);
}

async function captureWebsite({ websiteUrl, destAbsPath, viewport, browserName, fullPage = true }) {
  const { chromium, firefox, webkit } = require("playwright");
  const browserType =
    browserName === "firefox" ? firefox : browserName === "webkit" ? webkit : chromium;
  const browser = await browserType.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
  try {
    await page.goto(websiteUrl, { waitUntil: "networkidle", timeout: 60_000 });
    await page.waitForTimeout(250);
    ensureDir(path.dirname(destAbsPath));
    await page.screenshot({ path: destAbsPath, fullPage });
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

async function captureWebsiteBatch({ websiteUrl, browserName, viewports, outputDirAbs, fullPage = true }) {
  const { chromium, firefox, webkit } = require("playwright");
  const browserType =
    browserName === "firefox" ? firefox : browserName === "webkit" ? webkit : chromium;

  ensureDir(outputDirAbs);

  const browser = await browserType.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: viewports[0].width, height: viewports[0].height },
  });

  try {
    await page.goto(websiteUrl, { waitUntil: "networkidle", timeout: 60_000 });

    const outputs = [];
    for (const vp of viewports) {
      const destAbsPath = path.join(outputDirAbs, `${vp.label}.png`);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.evaluate(() => {
        try {
          window.dispatchEvent(new Event("resize"));
        } catch {
          // ignore
        }
      });
      await page.waitForTimeout(350);
      const typographySamples = await collectTypographySamples(page, 18);
      await page.screenshot({ path: destAbsPath, fullPage });
      outputs.push({ vp, destAbsPath, typographySamples });
    }

    return outputs;
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

async function runUploadDesignValidation({ runId, name, websiteUrl, uploadFile }) {
  const viewports = DEFAULT_VIEWPORTS.map((k) => VIEWPORT_PRESETS[k]);
  const browsers = DEFAULT_BROWSERS;

  const baseDir = path.join(screenshotsRootDir(), "design-validation", runId);
  ensureDir(baseDir);

  const designAbs = path.join(baseDir, "design", "design.png");
  ensureDir(path.dirname(designAbs));

  const designPng = await readUploadAsPng(uploadFile.path, uploadFile.mimetype);
  fs.writeFileSync(designAbs, PNG.sync.write(designPng));

  const ocr = await runDesignOcr(designAbs, { width: designPng.width, height: designPng.height });
  const items = [];
  const totals = {
    matchedCount: 0,
    unmatchedCount: 0,
    lowConfidenceCount: 0,
    fontSizeDriftCount: 0,
    lineHeightDriftCount: 0,
    spacingDriftCount: 0,
    textMismatchCount: 0,
    sumSimilarity: 0,
    sumFontSizeDelta: 0,
    sumLineHeightDelta: 0,
    sumXDelta: 0,
    sumYDelta: 0,
  };

  for (const browserName of browsers) {
    const websiteDir = path.join(baseDir, "website", browserName);
    const batch = await captureWebsiteBatch({
      websiteUrl,
      browserName,
      viewports,
      outputDirAbs: websiteDir,
      fullPage: true,
    });

    for (const { vp, destAbsPath: siteAbs } of batch) {
      const id = uuidv4();
      const diffAbs = path.join(baseDir, "diff", browserName, `${vp.label}.png`);

      const websitePng = PNG.sync.read(fs.readFileSync(siteAbs));
      const resizedDesign = resizeNearest(designPng, websitePng.width, websitePng.height);

      const diff = new PNG({ width: websitePng.width, height: websitePng.height });
      const diffPixels = pixelmatch(
        resizedDesign.data,
        websitePng.data,
        diff.data,
        websitePng.width,
        websitePng.height,
        { threshold: 0.1, includeAA: true }
      );

      ensureDir(path.dirname(diffAbs));
      fs.writeFileSync(diffAbs, PNG.sync.write(diff));

      const mismatchPercent = (diffPixels / (websitePng.width * websitePng.height)) * 100;
      const matchPercent = Math.max(0, 100 - mismatchPercent);
      const boxes = diffBoundingBoxes(diff, websitePng.width, websitePng.height);
      const typography = batch.find((entry) => entry.destAbsPath === siteAbs)?.typographySamples || [];
      const textAnalysis = matchOcrToTypography(
        ocr.lines,
        typography,
        { width: websitePng.width, height: websitePng.height },
        { width: designPng.width, height: designPng.height }
      );

      const issues = [...heuristicIssues({ mismatchPercent, boxes }), ...textAnalysis.issues];

      totals.matchedCount += textAnalysis.summary.matchedCount;
      totals.unmatchedCount += textAnalysis.summary.unmatchedCount;
      totals.lowConfidenceCount += textAnalysis.summary.lowConfidenceCount;
      totals.fontSizeDriftCount += textAnalysis.summary.fontSizeDriftCount;
      totals.lineHeightDriftCount += textAnalysis.summary.lineHeightDriftCount;
      totals.spacingDriftCount += textAnalysis.summary.spacingDriftCount;
      totals.textMismatchCount += textAnalysis.summary.textMismatchCount;
      totals.sumSimilarity += textAnalysis.summary.avgSimilarity * textAnalysis.summary.matchedCount;
      totals.sumFontSizeDelta += textAnalysis.summary.avgFontSizeDelta * textAnalysis.summary.matchedCount;
      totals.sumLineHeightDelta += textAnalysis.summary.avgLineHeightDelta * textAnalysis.summary.matchedCount;
      totals.sumXDelta += textAnalysis.summary.avgXDelta * textAnalysis.summary.matchedCount;
      totals.sumYDelta += textAnalysis.summary.avgYDelta * textAnalysis.summary.matchedCount;

      const comparisonSummary = {
        lineCount: textAnalysis.summary.lineCount,
        matchedCount: textAnalysis.summary.matchedCount,
        unmatchedCount: textAnalysis.summary.unmatchedCount,
        lowConfidenceCount: textAnalysis.summary.lowConfidenceCount,
        coverage: textAnalysis.summary.lineCount
          ? textAnalysis.summary.matchedCount / textAnalysis.summary.lineCount
          : 0,
        fontSizeDriftCount: textAnalysis.summary.fontSizeDriftCount,
        lineHeightDriftCount: textAnalysis.summary.lineHeightDriftCount,
        spacingDriftCount: textAnalysis.summary.spacingDriftCount,
        textMismatchCount: textAnalysis.summary.textMismatchCount,
        avgSimilarity: textAnalysis.summary.avgSimilarity,
        avgFontSizeDelta: textAnalysis.summary.avgFontSizeDelta,
        avgLineHeightDelta: textAnalysis.summary.avgLineHeightDelta,
        avgXDelta: textAnalysis.summary.avgXDelta,
        avgYDelta: textAnalysis.summary.avgYDelta,
      };

      items.push({
        id,
        browser: browserName,
        viewport: vp,
        designImagePath: publicPathFor(designAbs),
        websiteImagePath: publicPathFor(siteAbs),
        diffImagePath: publicPathFor(diffAbs),
        mismatchPercent,
        matchPercent,
        boxes,
        issues,
        typography,
        analysis: {
          ocr: {
            lineCount: comparisonSummary.lineCount,
            matchedCount: comparisonSummary.matchedCount,
            unmatchedCount: comparisonSummary.unmatchedCount,
            lowConfidenceCount: comparisonSummary.lowConfidenceCount,
            coverage: comparisonSummary.coverage,
            lines: ocr.lines.slice(0, 24),
          },
          typography: {
            comparisons: textAnalysis.comparisons.slice(0, 24),
            summary: comparisonSummary,
          },
          spacing: {
            summary: {
              spacingDriftCount: comparisonSummary.spacingDriftCount,
              avgXDelta: comparisonSummary.avgXDelta,
              avgYDelta: comparisonSummary.avgYDelta,
            },
          },
        },
      });
    }
  }

  const avgMatch = items.reduce((acc, it) => acc + it.matchPercent, 0) / items.length;
  const avgOcrCoverage = items.length && ocr.lines.length
    ? totals.matchedCount / (items.length * ocr.lines.length)
    : 0;
  const summary = {
    matchPercent: avgMatch,
    ocrCoverage: avgOcrCoverage,
  };

  const avgMatches = Math.max(1, totals.matchedCount);
  const analysis = {
    ocr: {
      imageSize: { width: designPng.width, height: designPng.height },
      lineCount: ocr.lines.length,
      lowConfidenceCount: ocr.lines.filter((line) => line.confidence < 55).length,
      matchedCoverage: avgOcrCoverage,
      lines: ocr.lines.slice(0, 24),
    },
    typography: {
      matchedCount: totals.matchedCount,
      unmatchedCount: totals.unmatchedCount,
      fontSizeDriftCount: totals.fontSizeDriftCount,
      lineHeightDriftCount: totals.lineHeightDriftCount,
      textMismatchCount: totals.textMismatchCount,
      avgSimilarity: totals.sumSimilarity / avgMatches,
      avgFontSizeDelta: totals.sumFontSizeDelta / avgMatches,
      avgLineHeightDelta: totals.sumLineHeightDelta / avgMatches,
    },
    spacing: {
      spacingDriftCount: totals.spacingDriftCount,
      avgXDelta: totals.sumXDelta / avgMatches,
      avgYDelta: totals.sumYDelta / avgMatches,
    },
    pixel: {
      avgMatch,
      mismatchPercent: Math.max(0, 100 - avgMatch),
    },
  };

  const aiHeadline =
    avgMatch >= 98 && !analysis.typography.unmatchedCount && !analysis.typography.fontSizeDriftCount && !analysis.typography.lineHeightDriftCount && !analysis.spacing.spacingDriftCount
      ? "Design match is excellent."
      : analysis.typography.unmatchedCount || analysis.typography.textMismatchCount
        ? "Text content differs between the design image and the live page."
        : analysis.typography.fontSizeDriftCount || analysis.typography.lineHeightDriftCount || analysis.spacing.spacingDriftCount
          ? "Typography and spacing drift detected."
          : avgMatch >= 90
            ? "Design match is good with some differences."
            : "Design match is poor; major differences detected.";

  const aiBullets = [
    `Average pixel match: ${avgMatch.toFixed(2)}%.`,
    `OCR matched ${analysis.typography.matchedCount} of ${analysis.ocr.lineCount} detected text blocks on average.`,
    analysis.typography.fontSizeDriftCount
      ? `${analysis.typography.fontSizeDriftCount} text blocks show font-size drift.`
      : "No large font-size drift was detected in the matched text blocks.",
    analysis.spacing.spacingDriftCount
      ? `${analysis.spacing.spacingDriftCount} text blocks moved enough to flag spacing drift.`
      : "Spacing looked consistent for most matched text blocks.",
  ];

  // Cleanup temp upload
  fs.unlink(uploadFile.path, () => {});

  return {
    name: name || null,
    websiteUrl,
    sourceType: "upload",
    designImagePath: publicPathFor(designAbs),
    summary,
    analysis,
    items,
    aiSummary: {
      headline: aiHeadline,
      bullets: aiBullets,
    },
  };
}

module.exports = { runUploadDesignValidation };
