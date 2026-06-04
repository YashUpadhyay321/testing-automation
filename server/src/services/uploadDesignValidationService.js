const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const pixelmatch = require("pixelmatch");
const { PNG } = require("pngjs");
const sharp = require("sharp");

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

async function readUploadAsPng(uploadAbsPath, mimeType) {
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
      await page.screenshot({ path: destAbsPath, fullPage });
      outputs.push({ vp, destAbsPath });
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

  const items = [];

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
      const issues = heuristicIssues({ mismatchPercent, boxes });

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
      });
    }
  }

  const avgMatch = items.reduce((acc, it) => acc + it.matchPercent, 0) / items.length;
  const summary = { matchPercent: avgMatch };

  // Cleanup temp upload
  fs.unlink(uploadFile.path, () => {});

  return {
    name: name || null,
    websiteUrl,
    sourceType: "upload",
    designImagePath: publicPathFor(designAbs),
    summary,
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

module.exports = { runUploadDesignValidation };
