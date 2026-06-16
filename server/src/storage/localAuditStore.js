const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(__dirname, "../../.data");
const DATA_FILE = path.join(DATA_DIR, "audit-runs.json");

function ensureStoreFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ runs: [], suites: [] }, null, 2));
  }
}

function readStore() {
  try {
    ensureStoreFile();
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      runs: Array.isArray(parsed?.runs) ? parsed.runs : [],
      suites: Array.isArray(parsed?.suites) ? parsed.suites : [],
    };
  } catch {
    return { runs: [], suites: [] };
  }
}

function writeStore(store) {
  ensureStoreFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function normalizeRun(run) {
  return {
    id: String(run?.id || run?._id || ""),
    type: run?.type || "performance",
    name: run?.name || null,
    url: run?.url || "",
    browser: run?.browser || null,
    viewportLabel: run?.viewportLabel || null,
    width: run?.width ?? null,
    height: run?.height ?? null,
    score: run?.score ?? null,
    summary: run?.summary || {},
    raw: run?.raw || {},
    createdAt: run?.createdAt || new Date().toISOString(),
  };
}

function normalizeSuite(suite) {
  return {
    id: String(suite?.id || suite?._id || ""),
    name: suite?.name || null,
    url: suite?.url || "",
    performanceAuditId: suite?.performanceAuditId || null,
    seoAuditId: suite?.seoAuditId || null,
    accessibilityAuditId: suite?.accessibilityAuditId || null,
    summary: suite?.summary || {},
    createdAt: suite?.createdAt || new Date().toISOString(),
  };
}

function upsertLocalAuditRun(run) {
  const store = readStore();
  const next = normalizeRun(run);
  const index = store.runs.findIndex((item) => item.id === next.id);
  if (index >= 0) store.runs[index] = { ...store.runs[index], ...next };
  else store.runs.unshift(next);
  writeStore(store);
  return next;
}

function upsertLocalAuditSuite(suite) {
  const store = readStore();
  const next = normalizeSuite(suite);
  const index = store.suites.findIndex((item) => item.id === next.id);
  if (index >= 0) store.suites[index] = { ...store.suites[index], ...next };
  else store.suites.unshift(next);
  writeStore(store);
  return next;
}

function mapRun(run) {
  return {
    id: run.id,
    type: run.type,
    name: run.name,
    url: run.url,
    browser: run.browser,
    viewportLabel: run.viewportLabel,
    width: run.width,
    height: run.height,
    score: run.score,
    summary: run.summary || {},
    raw: run.raw || {},
    createdAt: run.createdAt,
  };
}

function mapSuite(suite) {
  return {
    id: suite.id,
    name: suite.name,
    url: suite.url,
    summary: suite.summary || {},
    createdAt: suite.createdAt,
    audits: {
      performance: suite.performanceAuditId ? { id: suite.performanceAuditId } : null,
      seo: suite.seoAuditId ? { id: suite.seoAuditId } : null,
      accessibility: suite.accessibilityAuditId ? { id: suite.accessibilityAuditId } : null,
    },
  };
}

function getLocalAuditHistory({ type = null, limit = 20 } = {}) {
  const store = readStore();
  const rows = store.runs
    .filter((row) => (!type ? true : row.type === type))
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit)
    .map(mapRun);
  return rows;
}

function getLocalAuditById(id) {
  const store = readStore();
  const row = store.runs.find((item) => item.id === id);
  return row ? mapRun(row) : null;
}

function getLocalSuiteHistory(limit = 20) {
  const store = readStore();
  return store.suites
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit)
    .map(mapSuite);
}

function getLocalSuiteById(id) {
  const store = readStore();
  const suite = store.suites.find((item) => item.id === id);
  if (!suite) return null;

  const mapAudit = (auditId) => {
    if (!auditId) return null;
    const run = store.runs.find((item) => item.id === auditId);
    return run ? mapRun(run) : { id: auditId };
  };

  return {
    id: suite.id,
    name: suite.name,
    url: suite.url,
    summary: suite.summary || {},
    createdAt: suite.createdAt,
    audits: {
      performance: mapAudit(suite.performanceAuditId),
      seo: mapAudit(suite.seoAuditId),
      accessibility: mapAudit(suite.accessibilityAuditId),
    },
  };
}

function deleteLocalSuiteById(id) {
  const store = readStore();
  const suite = store.suites.find((item) => item.id === id);
  if (!suite) return { deleted: false };
  const linked = new Set([suite.performanceAuditId, suite.seoAuditId, suite.accessibilityAuditId].filter(Boolean));
  store.suites = store.suites.filter((item) => item.id !== id);
  if (linked.size) store.runs = store.runs.filter((item) => !linked.has(item.id));
  writeStore(store);
  return { deleted: true };
}

module.exports = {
  upsertLocalAuditRun,
  upsertLocalAuditSuite,
  getLocalAuditHistory,
  getLocalAuditById,
  getLocalSuiteHistory,
  getLocalSuiteById,
  deleteLocalSuiteById,
};
