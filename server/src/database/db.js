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
      url TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  await persist();
}

module.exports = { initDatabase, db };

