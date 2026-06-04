const fs = require("fs");
const path = require("path");
const initSqlJs = require("sql.js");

let _db = null;
let _SQL = null;
let _dbPath = null;

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

function rowObject(result, index) {
  const out = {};
  for (let i = 0; i < result.columns.length; i += 1) {
    out[result.columns[i]] = result.values[index][i];
  }
  return out;
}

async function persist() {
  if (!_dbPath) return;
  const data = _db.export();
  fs.writeFileSync(_dbPath, Buffer.from(data));
}

function db() {
  if (!_db) throw new Error("Database not initialized");

  // Tiny wrapper so callers can use async/await everywhere.
  return {
    async run(sql, params = []) {
      _db.run(sql, params);
      await persist();
      return true;
    },
    async get(sql, params = []) {
      const rows = _db.exec(sql, params);
      const first = rows?.[0];
      if (!first) return null;
      return rowObject(first, 0);
    },
    async all(sql, params = []) {
      const rows = _db.exec(sql, params);
      const first = rows?.[0];
      if (!first) return [];
      return first.values.map((_, i) => rowObject(first, i));
    },
  };
}

async function initDatabase() {
  if (_db) return;

  _dbPath = process.env.DB_PATH || "./database/webtestpro.sqlite";
  const absolutePath = path.resolve(_dbPath);

  ensureDir(path.dirname(absolutePath));

  _SQL = await initSqlJs();

  if (fs.existsSync(absolutePath)) {
    const fileBuffer = fs.readFileSync(absolutePath);
    _db = new _SQL.Database(new Uint8Array(fileBuffer));
  } else {
    _db = new _SQL.Database();
  }

  // Schema (small + beginner-friendly)
  _db.run(`
    CREATE TABLE IF NOT EXISTS test_runs (
      id TEXT PRIMARY KEY,
      name TEXT,
      url TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      finished_at TEXT
    );
  `);

  _db.run(`
    CREATE TABLE IF NOT EXISTS test_screenshots (
      id TEXT PRIMARY KEY,
      test_run_id TEXT NOT NULL,
      browser TEXT NOT NULL,
      viewport_label TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      public_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  _db.run(`
    CREATE TABLE IF NOT EXISTS test_console_errors (
      id TEXT PRIMARY KEY,
      test_run_id TEXT NOT NULL,
      browser TEXT NOT NULL,
      type TEXT NOT NULL,
      message TEXT NOT NULL,
      url TEXT,
      created_at TEXT NOT NULL
    );
  `);

  _db.run(`
    CREATE TABLE IF NOT EXISTS test_network_issues (
      id TEXT PRIMARY KEY,
      test_run_id TEXT NOT NULL,
      browser TEXT NOT NULL,
      category TEXT NOT NULL,
      url TEXT NOT NULL,
      method TEXT,
      status INTEGER,
      failure TEXT,
      duration_ms INTEGER,
      created_at TEXT NOT NULL
    );
  `);

  // Phase 4: audits (performance/accessibility/seo)
  _db.run(`
    CREATE TABLE IF NOT EXISTS audit_runs (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL, -- performance | accessibility | seo
      name TEXT,
      url TEXT NOT NULL,
      browser TEXT,
      viewport_label TEXT,
      width INTEGER,
      height INTEGER,
      score REAL, -- 0..1 (if applicable)
      summary_json TEXT NOT NULL, -- small JSON payload for UI
      raw_json TEXT NOT NULL, -- full JSON payload (can be trimmed later)
      created_at TEXT NOT NULL
    );
  `);

  _db.run(`
    CREATE TABLE IF NOT EXISTS figma_validation_runs (
      id TEXT PRIMARY KEY,
      name TEXT,
      website_url TEXT NOT NULL,
      figma_file_key TEXT NOT NULL,
      figma_node_id TEXT,
      source_type TEXT, -- figma | upload
      design_image_path TEXT,
      created_at TEXT NOT NULL
    );
  `);

  _db.run(`
    CREATE TABLE IF NOT EXISTS figma_validation_items (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      browser TEXT NOT NULL,
      viewport_label TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      figma_image_path TEXT NOT NULL,
      website_image_path TEXT NOT NULL,
      diff_image_path TEXT NOT NULL,
      mismatch_percent REAL NOT NULL,
      match_percent REAL NOT NULL,
      issues_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Lightweight migrations for figma_validation_items
  const colsFigmaItems = _db.exec(`PRAGMA table_info(figma_validation_items);`)?.[0];
  const figmaItemColNames = new Set((colsFigmaItems?.values || []).map((row) => String(row[1])));
  if (colsFigmaItems && !figmaItemColNames.has("browser")) {
    _db.run(`ALTER TABLE figma_validation_items ADD COLUMN browser TEXT;`);
  }

  // Lightweight migrations for figma_validation_runs
  const colsFigmaRuns = _db.exec(`PRAGMA table_info(figma_validation_runs);`)?.[0];
  const figmaRunColNames = new Set((colsFigmaRuns?.values || []).map((row) => String(row[1])));
  if (colsFigmaRuns && !figmaRunColNames.has("source_type")) {
    _db.run(`ALTER TABLE figma_validation_runs ADD COLUMN source_type TEXT;`);
  }
  if (colsFigmaRuns && !figmaRunColNames.has("design_image_path")) {
    _db.run(`ALTER TABLE figma_validation_runs ADD COLUMN design_image_path TEXT;`);
  }

  // Lightweight migrations (for existing DB files)
  const cols = _db.exec(`PRAGMA table_info(test_runs);`)?.[0];
  const colNames = new Set((cols?.values || []).map((row) => String(row[1])));
  if (!colNames.has("name")) {
    _db.run(`ALTER TABLE test_runs ADD COLUMN name TEXT;`);
  }
  if (!colNames.has("finished_at")) {
    _db.run(`ALTER TABLE test_runs ADD COLUMN finished_at TEXT;`);
  }

  await persist();
}

module.exports = { initDatabase, db };
