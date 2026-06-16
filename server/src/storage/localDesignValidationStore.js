const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "../../.data");
const DATA_FILE = path.join(DATA_DIR, "design-validation.json");
let storeQueue = Promise.resolve();

function withStoreLock(fn) {
  const next = storeQueue.then(() => fn());
  storeQueue = next.catch(() => {});
  return next;
}

function ensureStoreFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ runs: [], items: [] }, null, 2));
  }
}

function readStore() {
  try {
    ensureStoreFile();
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.runs) || !Array.isArray(parsed.items)) {
      return { runs: [], items: [] };
    }
    return { runs: parsed.runs, items: parsed.items };
  } catch {
    return { runs: [], items: [] };
  }
}

function writeStore(store) {
  ensureStoreFile();
  const tmpFile = `${DATA_FILE}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2));
  fs.renameSync(tmpFile, DATA_FILE);
}

function upsertLocalDesignValidationRun(run) {
  return withStoreLock(() => {
    const store = readStore();
    const index = store.runs.findIndex((item) => item.id === run.id);
    if (index >= 0) store.runs[index] = { ...store.runs[index], ...run };
    else store.runs.unshift(run);
    writeStore(store);
    return run;
  });
}

function upsertLocalDesignValidationItems(items) {
  return withStoreLock(() => {
    const store = readStore();
    const runIds = new Set(items.map((item) => item.runId));
    store.items = store.items.filter((item) => !runIds.has(item.runId));
    store.items.push(...items);
    writeStore(store);
    return items;
  });
}

function getLocalDesignHistory(limit = 20) {
  return withStoreLock(() => {
    const store = readStore();
    return store.runs
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  });
}

function getLocalDesignRunById(id) {
  return withStoreLock(() => {
    const store = readStore();
    const run = store.runs.find((item) => item.id === id);
    if (!run) return null;
    const items = store.items
      .filter((item) => item.runId === id)
      .sort((a, b) => (b.mismatchPercent || 0) - (a.mismatchPercent || 0));
    return { run, items };
  });
}

module.exports = {
  upsertLocalDesignValidationRun,
  upsertLocalDesignValidationItems,
  getLocalDesignHistory,
  getLocalDesignRunById,
};
