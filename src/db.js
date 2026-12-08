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
}

function openDatabase({ quiet = false } = {}) {
  const Database = loadDriver();
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const isNew = !fs.existsSync(DB_PATH);
  const db = new Database(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON');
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
function reseedDatabase(db) {
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    createSchema(db);
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  const { seed } = require('./seed');
  seed(db);
  return db;
}

module.exports = { openDatabase, resetDatabase, reseedDatabase, DB_PATH };
