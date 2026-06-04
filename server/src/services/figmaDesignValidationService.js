const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const pixelmatch = require("pixelmatch");
const { PNG } = require("pngjs");

const {
  DEFAULT_VIEWPORTS,
  VIEWPORT_PRESETS,
  DEFAULT_BROWSERS,
} = require("./testing/responsiveRunner");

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

function parseFigmaUrl(figmaUrl) {
  // https://www.figma.com/file/<fileKey>/<name>?node-id=...
  // https://www.figma.com/design/<fileKey>/<name>?node-id=...
  const u = new URL(figmaUrl);
  const parts = u.pathname.split("/").filter(Boolean);
  const fileIndex = parts.findIndex((p) => p === "file" || p === "design");
  const fileKey = fileIndex >= 0 ? parts[fileIndex + 1] : null;
  const nodeId = u.searchParams.get("node-id");
  return { fileKey, nodeId };
}

async function figmaApiGet(pathname) {
  const { default: fetch } = await import("node-fetch");
  const url = `https://api.figma.com/v1${pathname}`;
  const res = await fetch(url, {
    headers: { "X-Figma-Token": process.env.FIGMA_ACCESS_TOKEN },
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Figma API error ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

async function figmaGetImageUrl({ fileKey, nodeId, format = "png", scale = 2 }) {
  const q = new URLSearchParams({
    ids: nodeId,
    format,
    scale: String(scale),
  });
  const json = await figmaApiGet(`/images/${fileKey}?${q.toString()}`);
  const imageUrl = json?.images?.[nodeId];
  if (!imageUrl) throw new Error("Unable to render Figma node image (check node-id)");
  return imageUrl;
}

async function downloadToFile(url, destAbsPath) {
  const { default: fetch } = await import("node-fetch");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download image: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  ensureDir(path.dirname(destAbsPath));
  fs.writeFileSync(destAbsPath, buf);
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

function readPng(filePath) {
  const buf = fs.readFileSync(filePath);
  return PNG.sync.read(buf);
}

function padToSameSize(a, b) {
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const pa = new PNG({ width, height });
  const pb = new PNG({ width, height });
  PNG.bitblt(a, pa, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, pb, 0, 0, b.width, b.height, 0, 0);
  return { a: pa, b: pb, width, height };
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
  if (mismatchPercent > 10) issues.push({ type: "layout", severity: "critical", message: "Large layout difference vs design." });
  else if (mismatchPercent > 3) issues.push({ type: "layout", severity: "warning", message: "Moderate layout difference vs design." });
  else if (mismatchPercent > 1) issues.push({ type: "styling", severity: "info", message: "Small styling differences detected." });

  if (boxes.length > 8) issues.push({ type: "alignment", severity: "warning", message: "Multiple mismatch regions; check spacing/alignment." });
  return issues;
}

async function runFigmaDesignValidation({ runId, name, websiteUrl, figmaUrl }) {
  const { fileKey, nodeId } = parseFigmaUrl(figmaUrl);
  if (!fileKey) throw new Error("Invalid Figma link (missing file key).");
  if (!nodeId) throw new Error("Figma link must include node-id query parameter.");

  const viewports = DEFAULT_VIEWPORTS.map((k) => VIEWPORT_PRESETS[k]);
  const browsers = DEFAULT_BROWSERS;

  const baseDir = path.join(screenshotsRootDir(), "design-validation", runId);
  ensureDir(baseDir);

  const figmaPngUrl = await figmaGetImageUrl({ fileKey, nodeId, format: "png", scale: 2 });

  // Download baseline once per viewport (same node image reused)
  for (const vp of viewports) {
    const figmaAbs = path.join(baseDir, "design", "figma", `${vp.label}.png`);
    if (!fs.existsSync(figmaAbs)) await downloadToFile(figmaPngUrl, figmaAbs);
  }

  const items = [];

  for (const browserName of browsers) {
    for (const vp of viewports) {
      const id = uuidv4();
      const figmaAbs = path.join(baseDir, "design", "figma", `${vp.label}.png`);
      const siteAbs = path.join(baseDir, "website", browserName, `${vp.label}.png`);
      const diffAbs = path.join(baseDir, "diff", browserName, `${vp.label}.png`);

      await captureWebsite({ websiteUrl, destAbsPath: siteAbs, viewport: vp, browserName, fullPage: true });

      const figmaPng = readPng(figmaAbs);
      const sitePng = readPng(siteAbs);
      const { a, b, width, height } = padToSameSize(figmaPng, sitePng);
      const diff = new PNG({ width, height });

      const diffPixels = pixelmatch(a.data, b.data, diff.data, width, height, {
        threshold: 0.1,
        includeAA: true,
      });

      ensureDir(path.dirname(diffAbs));
      fs.writeFileSync(diffAbs, PNG.sync.write(diff));

      const mismatchPercent = (diffPixels / (width * height)) * 100;
      const matchPercent = Math.max(0, 100 - mismatchPercent);
      const boxes = diffBoundingBoxes(diff, width, height);
      const issues = heuristicIssues({ mismatchPercent, boxes });

      items.push({
        id,
        browser: browserName,
        viewport: vp,
        figmaImagePath: publicPathFor(figmaAbs),
        websiteImagePath: publicPathFor(siteAbs),
        diffImagePath: publicPathFor(diffAbs),
        mismatchPercent,
        matchPercent,
        boxes,
        issues,
      });
    }
  }

  const avgMatch = items.reduce((acc, it) => acc + it.matchPercent, 0) / items.length;

  return {
    name: name || null,
    websiteUrl,
    sourceType: "figma",
    figma: { fileKey, nodeId },
    summary: { matchPercent: avgMatch },
    items,
    aiSummary: {
      headline:
        avgMatch >= 98
          ? "Design match is excellent."
          : avgMatch >= 90
            ? "Design match is good with some differences."
            : "Design match is poor; major differences detected.",
      bullets: [
        `Average design match: ${avgMatch.toFixed(2)}%.`,
        "Review highlighted mismatch regions per viewport and browser.",
        "Most common causes are spacing, alignment, and font rendering differences.",
      ],
    },
  };
}

module.exports = { runFigmaDesignValidation };

