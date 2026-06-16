const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "../../.data");
const DATA_FILE = path.join(DATA_DIR, "test-runs.json");
let storeQueue = Promise.resolve();

function withStoreLock(fn) {
  const next = storeQueue.then(() => fn());
  storeQueue = next.catch(() => {});
  return next;
}

function ensureStoreFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ runs: [] }, null, 2));
  }
}

function readStore() {
  try {
    ensureStoreFile();
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.runs)) return { runs: [] };
    return { runs: parsed.runs };
  } catch {
    return { runs: [] };
  }
}

function writeStore(store) {
  ensureStoreFile();
  const tmpFile = `${DATA_FILE}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2));
  fs.renameSync(tmpFile, DATA_FILE);
}

function normalizeRun(run) {
  const screenshots = Array.isArray(run?.screenshots) ? run.screenshots : [];
  const thumbnailPublicPath =
    run?.thumbnailPublicPath ||
    screenshots.find((shot) => shot && (shot.thumbnailPublicPath || shot.publicPath))?.thumbnailPublicPath ||
    screenshots.find((shot) => shot && shot.publicPath)?.publicPath ||
    null;

  return {
    id: String(run?.id || run?._id || ""),
    name: run?.name || "",
    url: run?.url || "",
    status: run?.status || "queued",
    errorMessage: run?.errorMessage || run?.error || null,
    createdAt: run?.createdAt || new Date().toISOString(),
    finishedAt: run?.finishedAt || null,
    options: run?.options || null,
    screenshotCount: screenshots.length,
    consoleErrorCount: Array.isArray(run?.consoleErrors) ? run.consoleErrors.length : 0,
    networkIssueCount: Array.isArray(run?.networkIssues) ? run.networkIssues.length : 0,
    durationMs: (() => {
      const start = new Date(run?.createdAt).getTime();
      const end = new Date(run?.finishedAt).getTime();
      if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
      return Math.max(0, end - start);
    })(),
    thumbnailPublicPath,
    screenshots,
    consoleErrors: Array.isArray(run?.consoleErrors) ? run.consoleErrors : [],
    networkIssues: Array.isArray(run?.networkIssues) ? run.networkIssues : [],
  };
}

function upsertLocalRun(run) {
  return withStoreLock(() => {
    const store = readStore();
    const nextRun = normalizeRun(run);
    const index = store.runs.findIndex((item) => item.id === nextRun.id);
    if (index >= 0) {
      store.runs[index] = { ...store.runs[index], ...nextRun };
    } else {
      store.runs.unshift(nextRun);
    }
    writeStore(store);
    return nextRun;
  });
}

function getLocalHistory({ limit = 20 } = {}) {
  return withStoreLock(() => {
    const store = readStore();
    return store.runs
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit)
      .map((run) => ({
        id: run.id,
        name: run.name,
        url: run.url,
        status: run.status,
        errorMessage: run.errorMessage || null,
        createdAt: run.createdAt,
        finishedAt: run.finishedAt || null,
        thumbnailPublicPath: run.thumbnailPublicPath || null,
        durationMs: run.durationMs ?? null,
        screenshotCount: run.screenshotCount ?? 0,
        consoleErrorCount: run.consoleErrorCount ?? 0,
        networkIssueCount: run.networkIssueCount ?? 0,
      }));
  });
}

function getLocalRunById(id) {
  return withStoreLock(() => {
    const store = readStore();
    const run = store.runs.find((item) => item.id === id);
    if (!run) return null;

    return {
      id: run.id,
      name: run.name,
      url: run.url,
      status: run.status,
      errorMessage: run.errorMessage || null,
      createdAt: run.createdAt,
      finishedAt: run.finishedAt || null,
      durationMs: run.durationMs ?? null,
      options: run.options || null,
      screenshots: Array.isArray(run.screenshots)
        ? run.screenshots.map((s) => ({
            id: s.id || s._id || `${run.id}-shot`,
            browser: s.browser,
            viewport: s.viewport || {
              label: s.viewportLabel,
              width: s.width,
              height: s.height,
            },
            publicPath: s.publicPath,
            thumbnailPublicPath: s.thumbnailPublicPath || null,
            createdAt: s.createdAt || run.createdAt,
          }))
        : [],
      consoleErrors: Array.isArray(run.consoleErrors)
        ? run.consoleErrors.map((e) => ({
            id: e.id || e._id || `${run.id}-console`,
            browser: e.browser,
            type: e.type,
            message: e.message,
            url: e.url || null,
            createdAt: e.createdAt || run.createdAt,
          }))
        : [],
      networkIssues: Array.isArray(run.networkIssues)
        ? run.networkIssues.map((n) => ({
            id: n.id || n._id || `${run.id}-network`,
            browser: n.browser,
            category: n.category,
            url: n.url,
            method: n.method || null,
            status: n.status ?? null,
            failure: n.failure || null,
            durationMs: n.durationMs ?? null,
            createdAt: n.createdAt || run.createdAt,
          }))
        : [],
    };
  });
}

function deleteLocalRunById(id) {
  return withStoreLock(() => {
    const store = readStore();
    const before = store.runs.length;
    store.runs = store.runs.filter((item) => item.id !== id);
    const deleted = store.runs.length !== before;
    if (deleted) writeStore(store);
    return { deleted };
  });
}

module.exports = {
  getLocalHistory,
  getLocalRunById,
  upsertLocalRun,
  deleteLocalRunById,
};
