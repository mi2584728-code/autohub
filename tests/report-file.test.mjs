import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { root } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 262: a report written to a file, for a host that runs jobs on a schedule.
 *
 * The console shows a report on a screen; scripts/report.mjs writes the same
 * one to disk so a timer can take a copy every night. These tests prove the
 * file says what the page says: the same columns, the same number of rows, a
 * byte-order mark so Excel reads Arabic names correctly, and a line in the
 * export log - a file that leaves the shop is an export whoever took it.
 *
 * Everything that reads or writes the database here runs in its own process:
 * src/db.js fixes its path when it is first loaded, so one process cannot
 * open two databases.
 */

/** One seeded showroom, copied for each test so the export log starts clean. */
let seed = '';
function seeded() {
  if (seed) return seed;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-report-seed-'));
  process.env.AUTOHUB_DB = path.join(dir, 'template.db');
  const { openDatabase } = require('../src/db');
  openDatabase({ quiet: true }).close();
  seed = dir;
  return seed;
}

/** A fresh copy of the showroom database, and somewhere to write files. */
function showroom(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-report-'));
  for (const name of fs.readdirSync(seeded())) {
    fs.copyFileSync(path.join(seeded(), name), path.join(dir, name));
  }
  const dbPath = path.join(dir, 'template.db');
  const out = path.join(dir, 'reports');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, dbPath, out };
}

const env = (dbPath) => ({ ...process.env, AUTOHUB_DB: dbPath });

const run = (args, dbPath) =>
  execFileSync('node', [path.join(root, 'scripts/report.mjs'), ...args], {
    cwd: root,
    env: env(dbPath),
    encoding: 'utf8',
    timeout: 60000,
  });

/** Ask the database a question in its own process, and get JSON back. */
function ask(dbPath, body) {
  const script = `
    const { createRequire } = require('node:module');
    const load = createRequire(${JSON.stringify(path.join(root, 'package.json'))});
    const { openDatabase } = load('./src/db');
    const reports = load('./src/reports.js');
    const db = openDatabase({ quiet: true });
    try {
      process.stdout.write(JSON.stringify((${body})(db)));
    } finally {
      db.close();
    }
  `;
  return JSON.parse(execFileSync('node', ['-e', script], { cwd: root, env: env(dbPath), encoding: 'utf8', timeout: 60000 }));
}

/** The CSV as rows of cells, without the byte-order mark. */
function rows(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  return text.trimEnd().split('\r\n').map((line) => {
    const cells = [];
    let current = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          quoted = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ',') {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  });
}

test('--list names every report the console can show', (t) => {
  const { dbPath } = showroom(t);
  const output = run(['--list'], dbPath);
  const offered = require('../src/reports.js').listReports();
  assert.ok(offered.length > 5, 'there are reports to offer');
  for (const { key, title } of offered) {
    assert.match(output, new RegExp(`\\b${key}\\b`), `${key} is offered`);
    assert.ok(output.includes(title), `${key} carries its title`);
  }
});

test('the file says what the page says: same columns, same rows', (t) => {
  const { dbPath, out } = showroom(t);
  const output = run(['--report=sales', `--out=${out}`], dbPath);
  const files = fs.readdirSync(out);
  assert.equal(files.length, 1, 'one file written');
  assert.match(files[0], /^sales-\d{8}-\d{6}\.csv$/, 'named for the report and the moment');

  const written = rows(path.join(out, files[0]));
  const expected = ask(dbPath, "(db) => { const r = reports.getReport(db, 'sales'); return { columns: r.columns, rows: r.rows.length }; }");
  assert.deepEqual(written[0], expected.columns, 'the header is the report the console shows');
  assert.equal(written.length - 1, expected.rows, 'and every row of it');
  assert.match(output, new RegExp(`${expected.rows} rows? written`), 'the script says how many went out');
});

test('the file opens in Excel as Arabic, not mojibake', (t) => {
  const { dbPath, out } = showroom(t);
  run(['--report=sales', `--out=${out}`], dbPath);
  const file = path.join(out, fs.readdirSync(out)[0]);
  const bytes = fs.readFileSync(file);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'a byte-order mark leads the file');

  const arabic = ask(dbPath, "(db) => db.prepare(\"SELECT Name FROM Customer WHERE Name GLOB '*[^ -~]*' LIMIT 1\").get()");
  assert.ok(arabic && arabic.Name, 'the showroom has a customer whose name is not Latin script');
  assert.ok(fs.readFileSync(file, 'utf8').includes(arabic.Name), `the Arabic name survives: ${arabic.Name}`);
});

test('a file that leaves the shop leaves a line in the export log', (t) => {
  const { dbPath, out } = showroom(t);
  const before = ask(dbPath, '(db) => db.prepare("SELECT COUNT(*) AS n FROM ExportLog").get().n');
  run(['--report=inventory', `--out=${out}`], dbPath);
  const log = ask(
    dbPath,
    '(db) => ({ count: db.prepare("SELECT COUNT(*) AS n FROM ExportLog").get().n, last: db.prepare("SELECT * FROM ExportLog ORDER BY ExportID DESC LIMIT 1").get() })',
  );
  assert.equal(log.count, before + 1, 'exactly one line added');
  assert.equal(log.last.ReportKey, 'inventory', 'what was taken');
  assert.equal(log.last.Format, 'csv', 'in what shape');
  assert.equal(log.last.StaffName, 'Scheduled job', 'and that a timer took it, not a person');
  const written = rows(path.join(out, fs.readdirSync(out)[0]));
  assert.equal(Number(log.last.Rows), written.length - 1, 'the log counts the rows that are in the file');
});

test('a report that does not exist stops, and writes nothing', (t) => {
  const { dbPath, out } = showroom(t);
  assert.throws(() => run(['--report=not-a-report', `--out=${out}`], dbPath), (error) => {
    assert.notEqual(error.status, 0, 'the job fails, so a scheduler can notice');
    assert.match(String(error.stderr), /no report called/i, 'and says which one it could not find');
    return true;
  });
  assert.equal(fs.existsSync(out) ? fs.readdirSync(out).length : 0, 0, 'no half-written file');
});

test('a job with no database stops instead of writing an empty file', (t) => {
  const { dir, out } = showroom(t);
  const missing = path.join(dir, 'not-here.db');
  assert.throws(() => run(['--report=sales', `--out=${out}`], missing), (error) => {
    assert.notEqual(error.status, 0);
    assert.match(String(error.stderr), /no database/i);
    return true;
  });
  assert.equal(fs.existsSync(out) ? fs.readdirSync(out).length : 0, 0, 'no file');
});
