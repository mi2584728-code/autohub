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
 * 353: a backup script with a restore that has been tested.
 *
 * The README says a backup can be put back. This proves it: take a backup of a
 * database, change the database, restore the backup, and the change is gone
 * while the original rows are back. It also checks the safety net the script
 * promises: the file that was replaced is kept, so a restore can itself be
 * undone.
 */

const run = (args, dbPath) =>
  execFileSync('node', [path.join(root, 'scripts/backup.mjs'), ...args], {
    cwd: root,
    env: { ...process.env, AUTOHUB_DB: dbPath },
    encoding: 'utf8',
    timeout: 60000,
  });

test('a backup can be put back, and the file it replaced is kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ah-backup-'));
  const dbPath = path.join(dir, 'autohub.db');
  process.env.AUTOHUB_DB = dbPath;
  const { openDatabase } = require('../src/db');

  const first = openDatabase({ quiet: true });
  const before = first.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const marker = first.prepare("SELECT Name FROM Branch ORDER BY BranchID LIMIT 1").get().Name;
  first.close();

  run([], dbPath);

  const second = openDatabase({ quiet: true });
  const car = second.prepare('SELECT CarID, Price FROM Car ORDER BY CarID LIMIT 1').get();
  second.prepare('UPDATE Branch SET Name = ?').run('Renamed after the backup');
  second.prepare('UPDATE Car SET Price = 1 WHERE CarID = ?').run(car.CarID);
  assert.equal(second.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price, 1, 'the database was changed');
  second.close();

  const output = run(['--restore', 'latest'], dbPath);
  assert.match(output, /Restored|restore/i, 'the script says what it did');

  const restored = openDatabase({ quiet: true });
  try {
    assert.equal(restored.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before, 'the cars are back');
    assert.equal(restored.prepare('SELECT Name FROM Branch ORDER BY BranchID LIMIT 1').get().Name, marker, 'and the names');
    assert.equal(restored.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price, car.Price, 'and the prices');
  } finally {
    restored.close();
  }

  assert.match(output, /before the restore/, 'the script names the copy it kept of the file it replaced');
  const kept = fs.readdirSync(path.join(dir, 'backups'));
  assert.ok(kept.length >= 2, `the replaced file was kept beside the backup (found ${kept.length})`);
});
