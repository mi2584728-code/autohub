'use strict';
/**
 * Data layer.
 *
 * The assignment allows MySQL or PostgreSQL. The deliverable ships
 * db/schema.sql for MySQL, and the running demo uses SQLite so that it works
 * with zero setup: no server to install, the database is one file that is
 * created and seeded on first start.
 *
 * Node 22.13+ has SQLite built in (node:sqlite). If you run an older Node and
 * have run `npm install better-sqlite3`, that driver is used instead; both
 * expose the same prepare/all/get/run API, so nothing else in the code changes.
 */
const fs = require('node:fs');
const path = require('node:path');

const DB_PATH = process.env.AUTOHUB_DB || path.join(__dirname, '..', 'data', 'autohub.db');
const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sqlite.sql');

// node:sqlite is still flagged "experimental" and prints a warning on first use.
// The app handles it fine, so the warning is hidden to keep the console readable.
function silenceSqliteWarning() {
  const original = process.emitWarning;
  process.emitWarning = function patched(warning, ...rest) {
    if (typeof warning === 'string' && warning.includes('SQLite is an experimental feature')) return;
    return original.call(process, warning, ...rest);
  };
}

function loadDriver() {
  silenceSqliteWarning();
  try {
    return require('node:sqlite').DatabaseSync;
  } catch (err) {
    try {
      return require('better-sqlite3');
    } catch (err2) {
      console.error('');
      console.error('Auto Hub needs SQLite support.');
      console.error('  - Use Node 22.13 or newer (SQLite is built in), or');
      console.error('  - run: npm install better-sqlite3');
      console.error('');
      process.exit(1);
    }
  }
}

function createSchema(db) {
  db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  // A fresh database already has what the migrations add; running them records
  // that, so the ledger and the file agree on day one.
  require('./migrations').applyMigrations(db);
}

/* 325: in development, any statement that takes longer than this is printed
   with the time it took and the first part of the SQL. A page that feels slow
   says which query is to blame instead of leaving it to guesswork. Off in
   production, where the log belongs to the platform, and switchable with
   AUTOHUB_SLOW_QUERIES=off. */
const SLOW_QUERY_MS = Number(process.env.AUTOHUB_SLOW_QUERY_MS || 50);

function instrumentSlowQueries(db, limitMs = SLOW_QUERY_MS) {
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const statement = prepare(sql);
    for (const method of ['all', 'get', 'run']) {
      const original = statement[method].bind(statement);
      statement[method] = (...args) => {
        const started = process.hrtime.bigint();
        try {
          return original(...args);
        } finally {
          const ms = Number(process.hrtime.bigint() - started) / 1e6;
          if (ms >= limitMs) {
            console.warn(
              JSON.stringify({ slowQueryMs: Number(ms.toFixed(1)), sql: String(sql).replace(/\s+/g, ' ').trim().slice(0, 160) }),
            );
          }
        }
      };
    }
    return statement;
  };
  return db;
}

function openDatabase({ quiet = false } = {}) {
  const Database = loadDriver();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const isNew = !fs.existsSync(DB_PATH);
  const db = new Database(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON');
  if (!isNew) {
    // Bring an older file up to date: the schema file creates a fresh database,
    // and db/migrations carries what changed after the first release.
    require('./migrations').applyMigrations(db);
  }
  if (isNew) {
    createSchema(db);
    const { seed } = require('./seed');
    seed(db);
    if (!quiet) console.log(`Created a fresh database with demo data: ${DB_PATH}`);
  }
  if (process.env.NODE_ENV !== 'production' && process.env.AUTOHUB_SLOW_QUERIES !== 'off') {
    instrumentSlowQueries(db);
  }
  return db;
}

function resetDatabase() {
  if (fs.existsSync(DB_PATH)) fs.rmSync(DB_PATH);
  const db = openDatabase({ quiet: true });
  db.close();
}

/**
 * Wipe every table on an open connection and write the demo data again.
 *
 * The schema file drops and recreates each table, so the result is exactly the
 * state a first start produces. This is what the "Reset the demo data" button
 * in the admin console runs: no restart, no file handling, the same process.
 */
/**
 * Drop every table and view on the connection.
 *
 * The schema file drops the tables it knows about, but the app grew new ones
 * over time (BranchTaxInfo, for example) and a missing DROP made a reset fail
 * with "table already exists". Reading the catalogue is the reliable way: what
 * is in the database is what gets dropped.
 */
function dropEverything(db) {
  const rows = db
    .prepare("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'")
    .all();
  for (const row of rows) {
    db.exec(`DROP ${row.type === 'view' ? 'VIEW' : 'TABLE'} IF EXISTS "${String(row.name).replace(/"/g, '""')}"`);
  }
  return rows.length;
}

function reseedDatabase(db) {
  db.exec('PRAGMA foreign_keys = OFF');
  const { seed } = require('./seed');
  try {
    // Only the schema swap runs in a transaction; seed() opens its own.
    db.exec('BEGIN');
    dropEverything(db);
    createSchema(db);
    db.exec('COMMIT');
  } catch (err) {
    // Half a schema is worse than no reset: roll back so the site keeps working.
    try {
      db.exec('ROLLBACK');
    } catch (ignored) {
      /* the transaction may already be closed by the failing statement */
    }
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  seed(db);
  return db;
}

module.exports = { openDatabase, resetDatabase, reseedDatabase, DB_PATH, instrumentSlowQueries };
