'use strict';
/**
 * Database backups (approved extras 12 and 31).
 *
 * A backup is a copy of the SQLite file, written with SQLite's own
 * `VACUUM INTO`, which produces a consistent snapshot even while the app is
 * running. Backups live next to the database in data/backups and are named
 * autohub-YYYYMMDD-HHMMSS-<manual|scheduled>.db, so the list reads in date order.
 */
const fs = require('node:fs');
const path = require('node:path');
const { DB_PATH, loadDriver } = require('./db');

const BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');
const MAX_BACKUPS = 30;
const NAME_PATTERN = /^autohub-\d{8}-\d{6}-(manual|scheduled)\.db$/;

function stamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => NAME_PATTERN.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, name));
      return {
        fileName: name,
        size: stat.size,
        modified: stat.mtime.toISOString(),
        kind: name.endsWith('-scheduled.db') ? 'scheduled' : 'manual',
      };
    })
    .sort((a, b) => b.fileName.localeCompare(a.fileName));
}

function pruneOld() {
  const all = listBackups();
  for (const backup of all.slice(MAX_BACKUPS)) {
    try {
      fs.rmSync(path.join(BACKUP_DIR, backup.fileName));
    } catch (err) {
      // A backup we cannot delete is not a reason to fail the new one.
    }
  }
}

function createBackup(db, kind = 'manual') {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  /* Two backups in the same second would collide, and VACUUM INTO refuses to
     write over a file. The name keeps its shape and moves a second forward
     instead, so a restore that takes its own safety copy right after a manual
     one still gets a file of its own. */
  let when = new Date();
  let fileName = `autohub-${stamp(when)}-${kind}.db`;
  for (let guard = 0; guard < 120 && fs.existsSync(path.join(BACKUP_DIR, fileName)); guard += 1) {
    when = new Date(when.getTime() + 1000);
    fileName = `autohub-${stamp(when)}-${kind}.db`;
  }
  const target = path.join(BACKUP_DIR, fileName);
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  pruneOld();
  return { fileName, size: fs.statSync(target).size, kind };
}

/** Resolve a backup name to a path, refusing anything that is not one of ours. */
function backupPath(fileName) {
  if (!NAME_PATTERN.test(String(fileName))) return null;
  const full = path.join(BACKUP_DIR, fileName);
  return fs.existsSync(full) ? full : null;
}

/* ---------------------------------------------------------------------------
 * 486: putting a backup file back from the browser.
 *
 * The command-line restore copies the file over the database, which needs the
 * app stopped. From the console the app is running, so the file is read where it
 * lies and its tables are copied in, one transaction, with foreign keys off
 * until it commits. A candidate is inspected first: the counts it holds are
 * shown next to the counts the database holds now, so nobody replaces a live
 * showroom with a file they have not looked at.
 * ------------------------------------------------------------------------- */

const UPLOAD_PATTERN = /^restore-\d{8}-\d{6}\.db$/;
const SQLITE_MAGIC = 'SQLite format 3';

/** Is this the first 16 bytes of a SQLite file? */
function looksLikeSqlite(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length >= 16 && buffer.subarray(0, 15).toString('latin1') === SQLITE_MAGIC;
}

/** A file name for an uploaded candidate, and the path it may be read from. */
function uploadPath(fileName) {
  if (!UPLOAD_PATTERN.test(String(fileName))) return null;
  const full = path.join(BACKUP_DIR, fileName);
  return fs.existsSync(full) ? full : null;
}

function saveUpload(buffer) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const fileName = `restore-${stamp()}.db`;
  const target = path.join(BACKUP_DIR, fileName);
  fs.writeFileSync(target, buffer);
  return { fileName, path: target };
}

/**
 * What a candidate file holds. Read with a connection of its own, so a file that
 * is not a database, or is a database of something else, fails here and never
 * reaches the live one.
 */
function inspectCandidate(filePath) {
  const Database = loadDriver();
  let db;
  try {
    db = new Database(filePath, { readOnly: true });
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((row) => row.name);
    if (!tables.includes('Car') || !tables.includes('Customer')) {
      return { ok: false, reason: 'That file is not an Auto Hub database: it has no Car and Customer tables.' };
    }
    const count = (table) => (tables.includes(table) ? Number(db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n) : 0);
    const newestSale = tables.includes('Sale') ? db.prepare('SELECT MAX(SaleDate) AS day FROM Sale').get().day : null;
    return {
      ok: true,
      tables: tables.length,
      counts: { Car: count('Car'), Customer: count('Customer'), Sale: count('Sale'), Employee: count('Employee'), Maintenance: count('Maintenance') },
      newestSale,
      schemaVersion: tables.includes('SchemaMigration') ? Number(db.prepare('SELECT COUNT(*) AS n FROM SchemaMigration').get().n) : 0,
    };
  } catch (err) {
    return { ok: false, reason: 'That file could not be read as a database.' };
  } finally {
    if (db) db.close();
  }
}

/**
 * Copy every table the candidate and the live database share, in one
 * transaction. Columns are matched by name rather than by position, so a backup
 * taken before a column was added restores the columns it has and leaves the new
 * ones at their defaults instead of failing on a `SELECT *`.
 */
function replaceFrom(db, filePath) {
  const escaped = String(filePath).replace(/'/g, "''");
  const liveTables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((row) => row.name);
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('ATTACH DATABASE \'' + escaped + '\' AS candidate');
  const copied = [];
  try {
    db.exec('BEGIN');
    for (const table of liveTables) {
      const there = db.prepare("SELECT 1 AS yes FROM candidate.sqlite_master WHERE type = 'table' AND name = ?").get(table);
      if (!there) continue;
      const liveCols = db.prepare(`PRAGMA main.table_info("${table}")`).all().map((row) => row.name);
      const candidateCols = db.prepare(`PRAGMA candidate.table_info("${table}")`).all().map((row) => row.name);
      const shared = liveCols.filter((name) => candidateCols.includes(name));
      if (!shared.length) continue;
      const list = shared.map((name) => `"${name}"`).join(', ');
      db.exec(`DELETE FROM main."${table}"`);
      db.exec(`INSERT INTO main."${table}" (${list}) SELECT ${list} FROM candidate."${table}"`);
      copied.push(table);
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch (rollbackError) {
      // The transaction is already gone; the original error is the useful one.
    }
    throw err;
  } finally {
    try {
      db.exec('DETACH DATABASE candidate');
    } catch (err) {
      // Nothing to detach if the attach itself failed.
    }
    db.exec('PRAGMA foreign_keys = ON');
  }
  return copied;
}

/**
 * Take a backup now if the newest one is older than `hours`, then keep checking
 * once an hour for as long as the app runs.
 */
function startScheduler(db, { hours = 24, log = () => {} } = {}) {
  const runIfDue = () => {
    try {
      const newest = listBackups()[0];
      const due = !newest || Date.now() - Date.parse(newest.modified) > hours * 60 * 60 * 1000;
      if (!due) return;
      const backup = createBackup(db, 'scheduled');
      log(`Scheduled backup written: ${backup.fileName}`);
    } catch (err) {
      log(`Scheduled backup failed: ${err.message}`);
    }
  };
  runIfDue();
  const timer = setInterval(runIfDue, 60 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

module.exports = {
  BACKUP_DIR,
  MAX_BACKUPS,
  createBackup,
  listBackups,
  backupPath,
  startScheduler,
  looksLikeSqlite,
  saveUpload,
  uploadPath,
  inspectCandidate,
  replaceFrom,
};
