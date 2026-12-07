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
const { DB_PATH } = require('./db');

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
  const fileName = `autohub-${stamp()}-${kind}.db`;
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

module.exports = { BACKUP_DIR, MAX_BACKUPS, createBackup, listBackups, backupPath, startScheduler };
