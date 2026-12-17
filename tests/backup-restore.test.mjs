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

/**
 * 486: putting a backup file back from the console.
 *
 * The command-line restore copies the file over the database, which needs the
 * app stopped. From the console the app is running, so the file is read where it
 * lies, what it holds is shown next to what the database holds now, and nothing
 * is replaced until a second request says yes. The database as it was is backed
 * up first, so the restore can itself be undone.
 */
test('a backup uploaded from the console is shown before it replaces anything', async (t) => {
  const { startApp, login, ACCOUNTS } = await import('./helpers.mjs');
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=/admin/backups');

  const page = await (await admin.request('/admin/backups')).text();
  assert.match(page, /Put a backup file back/, 'the console offers an upload');
  const token = /name="_csrf"\s+value="([^"]+)"/.exec(page)[1];

  // A snapshot of the database as it is, taken the way the app takes one.
  const candidate = path.join(os.tmpdir(), `candidate-${Date.now()}.db`);
  app.db.exec(`VACUUM INTO '${candidate}'`);
  const bytes = fs.readFileSync(candidate);
  const car = app.db.prepare('SELECT CarID, Price FROM Car ORDER BY CarID LIMIT 1').get();
  app.db.prepare('UPDATE Car SET Price = 42 WHERE CarID = ?').run(car.CarID);

  const upload = async (body, fileName = 'backup.db') => {
    const boundary = `----ah${Date.now()}${Math.random().toString(16).slice(2)}`;
    const head = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="_csrf"\r\n\r\n${token}\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="backupfile"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    );
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
    return admin.request('/admin/backups/restore', {
      method: 'POST',
      headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
      body: Buffer.concat([head, body, tail]),
    });
  };

  const preview = await upload(bytes);
  assert.equal(preview.status, 200, 'the upload answers with what the file holds');
  const previewHtml = await preview.text();
  assert.match(previewHtml, /What this file holds/, 'the page says what it is');
  assert.match(previewHtml, /Nothing has been replaced yet/, 'and that nothing has changed');
  assert.equal(Number(app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price), 42, 'the preview writes nothing');

  const confirmToken = /name="_csrf"\s+value="([^"]+)"/.exec(previewHtml)[1];
  const done = await admin.request('/admin/backups/restore/confirm', { method: 'POST', body: new URLSearchParams({ _csrf: confirmToken }) });
  assert.equal(done.status, 303, 'the confirm goes back to the backups page');
  assert.equal(Number(app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price), Number(car.Price), 'the price is the one the backup held');
  const after = await (await admin.request('/admin/backups')).text();
  assert.match(after, /Database restored from restore-/, 'and the page says it happened');
  assert.match(after, /saved as autohub-/, 'naming the copy of the database as it was');

  // A file that is not a database at all, and one that is a database of
  // something else, are both refused before they can touch the showroom.
  const notADatabase = await upload(Buffer.from('this is not a sqlite file at all'), 'notes.txt');
  assert.equal(notADatabase.status, 303, 'a refused upload goes back to the list');
  assert.match(await (await admin.request('/admin/backups')).text(), /not a SQLite database/, 'a text file is refused');
  const { DatabaseSync } = await import('node:sqlite');
  const stranger = path.join(os.tmpdir(), `stranger-${Date.now()}.db`);
  const other = new DatabaseSync(stranger);
  other.exec('CREATE TABLE Something (id INTEGER PRIMARY KEY)');
  other.close();
  const wrongDatabase = await upload(fs.readFileSync(stranger), 'other.db');
  assert.equal(wrongDatabase.status, 303, 'and so does a database of something else');
  assert.match(await (await admin.request('/admin/backups')).text(), /not an Auto Hub database/, 'a database of something else is refused');
  assert.equal(Number(app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price), Number(car.Price), 'and neither refusal touched a price');
});
