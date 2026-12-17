#!/usr/bin/env node
/**
 * 262: a report written to a file, for a host that runs jobs on a schedule.
 *
 * The console shows a report on a screen; this writes one to disk so a host's
 * scheduler can take a copy every night without anybody opening the app. It is
 * the same report the console shows - src/reports.js answers both - so the file
 * and the page can never disagree.
 *
 *   node scripts/report.mjs --list                     what can be written
 *   node scripts/report.mjs --report=sales             write it to ./reports
 *   node scripts/report.mjs --report=inventory --out=/var/backups/autohub
 *
 * The file is CSV with a byte-order mark, so Excel opens Arabic names correctly,
 * and every write leaves a line in the export log: a file that leaves the shop is
 * an export whether a person or a timer took it.
 *
 * On a host with a scheduler (a Render cron job, a systemd timer, a cron entry),
 * the job is this command with AUTOHUB_DB pointing at the database. Nothing here
 * needs the web process to be running.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { config } = require('../src/config.js');
const { openDatabase } = require('../src/db.js');
const reports = require('../src/reports.js');
const exportLog = require('../src/exports.js');

const args = process.argv.slice(2);
const flag = (name) => {
  const found = args.find((arg) => arg === `--${name}` || arg.startsWith(`--${name}=`));
  if (!found) return '';
  return found.includes('=') ? found.slice(found.indexOf('=') + 1) : '';
};

const pad = (n) => String(n).padStart(2, '0');
const stamp = (date = new Date()) =>
  `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;

/** One CSV cell, quoted only when it has to be. */
function cell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

if (args.includes('--list') || args.includes('--help')) {
  const lines = reports.listReports().map((report) => `  ${report.key.padEnd(12)} ${report.title} - ${report.description}`);
  console.log(`Reports that can be written to a file:\n${lines.join('\n')}\n\nUsage: node scripts/report.mjs --report=<key> [--out=<folder>]`);
  process.exit(0);
}

const key = flag('report');
if (!key) {
  console.error('Say which report: --report=sales. Run with --list to see them all.');
  process.exit(2);
}

const dbPath = config.dbPath || path.join(root, 'data', 'autohub.db');
if (!fs.existsSync(dbPath)) {
  console.error(`No database at ${dbPath}. Point AUTOHUB_DB at it, or take a backup first.`);
  process.exit(1);
}

const outDir = path.resolve(flag('out') || path.join(root, 'reports'));
fs.mkdirSync(outDir, { recursive: true });

const db = openDatabase({ quiet: true });
let report;
try {
  report = reports.getReport(db, key);
  if (!report) {
    console.error(`There is no report called "${key}". Run with --list to see them all.`);
    process.exit(2);
  }
  const lines = [report.columns.map(cell).join(',')];
  for (const row of report.rows) lines.push(row.map(cell).join(','));
  // The BOM makes Excel open the file as UTF-8, so Arabic names survive.
  const body = '\uFEFF' + lines.join('\r\n') + '\r\n';
  const file = path.join(outDir, `${key}-${stamp()}.csv`);
  fs.writeFileSync(file, body, 'utf8');
  exportLog.record(db, { id: null, name: 'Scheduled job' }, {
    reportKey: key,
    reportName: report.title,
    format: 'csv',
    rows: report.rows.length,
  });
  console.log(`${report.title}: ${report.rows.length} row${report.rows.length === 1 ? '' : 's'} written to ${file}`);
} finally {
  db.close();
}
