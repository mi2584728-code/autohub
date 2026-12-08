#!/usr/bin/env node
/**
 * Backup and restore for the Auto Hub database.
 *
 * The whole application state is one SQLite file (data/autohub.db), so a backup
 * is a copy of that file and a restore is a copy back. Nothing else is needed.
 *
 *   node scripts/backup.mjs                     take a backup now
 *   node scripts/backup.mjs --list              list the backups, newest first
 *   node scripts/backup.mjs --restore <file>    put a backup back
 *   node scripts/backup.mjs --restore latest    put the newest backup back
 *
 * A backup is written with SQLite's own VACUUM INTO, which produces a consistent
 * snapshot even while the app is running. A restore replaces the database file,
 * so stop the app first (Ctrl+C in its window): a running app keeps the old file
 * open and would keep writing to it.
 *
 * The folder and the file names are the same ones the admin console uses
 * (/admin/backups), so a backup taken here appears there and the other way round.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// node:sqlite still prints an "experimental" warning on first use; the output of
// this script is meant to be read by a person, so the warning is hidden. The
// import is dynamic because the warning fires when the module loads.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) =>
  typeof warning === 'string' && warning.includes('SQLite is an experimental feature')
    ? undefined
    : emitWarning.call(process, warning, ...rest);
const { DatabaseSync } = await import('node:sqlite');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = process.env.AUTOHUB_DB || path.join(root, 'data', 'autohub.db');
const backupDir = path.join(path.dirname(dbPath), 'backups');
const NAME_PATTERN = /^autohub-\d{8}-\d{6}-(manual|scheduled)\.db$/;

function pad(n) {
  return String(n).padStart(2, '0');
}

function stamp(date = new Date()) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function humanSize(bytes) {
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes > 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** A backup file name that is not taken yet, even if two run in the same second. */
function freeName() {
  let offset = 0;
  for (;;) {
    const full = path.join(backupDir, `autohub-${stamp(new Date(Date.now() + offset))}-manual.db`);
    if (!fs.existsSync(full)) return full;
    offset += 1000;
  }
}

function list() {
  if (!fs.existsSync(backupDir)) return [];
  return fs
    .readdirSync(backupDir)
    .filter((name) => NAME_PATTERN.test(name))
    .map((name) => {
      const full = path.join(backupDir, name);
      const stat = fs.statSync(full);
      return { name, full, size: stat.size, modified: stat.mtime };
    })
    .sort((a, b) => b.name.localeCompare(a.name));
}

function take() {
  if (!fs.existsSync(dbPath)) {
    console.error(`There is no database at ${dbPath} yet. Start the app once, then take a backup.`);
    process.exit(1);
  }
  fs.mkdirSync(backupDir, { recursive: true });
  const target = freeName();
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }
  const size = fs.statSync(target).size;
  console.log(`Backup written: ${target} (${humanSize(size)})`);
  console.log(`Restore it with: node scripts/backup.mjs --restore ${path.basename(target)}`);
}

function checkIsAutoHub(file) {
  const db = new DatabaseSync(file);
  try {
    const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name);
    return names.includes('Car') && names.includes('Customer');
  } finally {
    db.close();
  }
}

function restore(name) {
  const all = list();
  if (!all.length) {
    console.error(`There are no backups in ${backupDir}.`);
    process.exit(1);
  }
  const chosen = name === 'latest' ? all[0] : all.find((entry) => entry.name === name || entry.full === name);
  if (!chosen) {
    console.error(`No backup called "${name}". Run: node scripts/backup.mjs --list`);
    process.exit(1);
  }
  if (!checkIsAutoHub(chosen.full)) {
    console.error(`${chosen.full} is not an Auto Hub database (no Car and Customer tables). Nothing was changed.`);
    process.exit(1);
  }
  if (fs.existsSync(dbPath)) {
    const safety = freeName();
    fs.copyFileSync(dbPath, safety);
    console.log(`The database as it was before the restore: ${safety}`);
  }
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.copyFileSync(chosen.full, dbPath);
  console.log(`Restored ${chosen.name} (${humanSize(chosen.size)}, saved ${chosen.modified.toISOString()}) to ${dbPath}.`);
  console.log('Start the app again: npm start');
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage:
  node scripts/backup.mjs                    take a backup now
  node scripts/backup.mjs --list             list the backups
  node scripts/backup.mjs --restore <file>   restore a backup (or --restore latest)

The database is ${dbPath}
The backups are in ${backupDir}`);
} else if (args.includes('--list')) {
  const all = list();
  if (!all.length) {
    console.log(`No backups in ${backupDir} yet. Take one with: node scripts/backup.mjs`);
  } else {
    console.log(`${all.length} backup${all.length === 1 ? '' : 's'} in ${backupDir}:`);
    for (const entry of all) {
      console.log(`  ${entry.name}  ${humanSize(entry.size).padStart(8)}  ${entry.modified.toISOString().slice(0, 16).replace('T', ' ')}`);
    }
  }
} else if (args.includes('--restore')) {
  const index = args.indexOf('--restore');
  const name = args[index + 1];
  if (!name) {
    console.error('Which backup? node scripts/backup.mjs --restore <file|latest>');
    process.exit(1);
  }
  restore(name);
} else {
  take();
}
