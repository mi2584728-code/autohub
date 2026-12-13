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
  ensureColumns(db);
}

/**
 * Columns added after the first release.
 *
 * The demo database is a file that outlives a code change, so a build that
 * starts against yesterday's file has to add its new columns itself instead of
 * asking the owner to throw the demo data away. A fresh install gets them from
 * the schema file, and this is a no-op there.
 */
function ensureColumns(db) {
  const columns = db.prepare('PRAGMA table_info(Car)').all().map((row) => row.name);
  if (!columns.includes('DeletedAt')) {
    db.exec('ALTER TABLE Car ADD COLUMN DeletedAt TEXT');
  }
  // 24: a customer can hold a car for a few hours while they decide.
  if (!columns.includes('HoldUntil')) {
    db.exec('ALTER TABLE Car ADD COLUMN HoldUntil TEXT');
  }
  if (!columns.includes('HoldCustomerID')) {
    db.exec('ALTER TABLE Car ADD COLUMN HoldCustomerID INTEGER');
  }
}

function openDatabase({ quiet = false } = {}) {
  const Database = loadDriver();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const isNew = !fs.existsSync(DB_PATH);
  const db = new Database(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON');
  if (!isNew && db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'Car'").get()) {
    ensureColumns(db);
  }
  if (isNew) {
    createSchema(db);
    const { seed } = require('./seed');
    seed(db);
    if (!quiet) console.log(`Created a fresh database with demo data: ${DB_PATH}`);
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

module.exports = { openDatabase, resetDatabase, reseedDatabase, DB_PATH };
