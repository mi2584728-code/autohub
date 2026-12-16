import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);
const reports = require('../src/reports');

/**
 * 256: staff activity per day.
 *
 * The log stores a UTC time, so the report has to work out the Cairo day before
 * it groups: a save at half past midnight belongs to the new day, not the one
 * that just ended.
 */

function addLog(app, { who, action, at }) {
  app.db
    .prepare("INSERT INTO ActivityLog (ActorType, ActorName, Action, Details, CreatedAt) VALUES ('employee', ?, ?, '', ?)")
    .run(who, action, at);
}

test('two actions by one person on one day are one row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  addLog(app, { who: 'Tester', action: 'Price changed', at: '2026-12-10 09:00' });
  addLog(app, { who: 'Tester', action: 'Sale completed', at: '2026-12-10 15:00' });

  const row = reports.getReport(app.db, 'staffactivity').rows.find((r) => r[1] === 'Tester' && r[0] === '2026-12-10');
  assert.ok(row, 'the day is one row');
  assert.equal(row[2], 2, 'with both actions counted');
  assert.match(row[3], /Price changed/, 'and what they did');
  assert.match(row[3], /Sale completed/, 'named, not just counted');
});

test('a save just after midnight counts on the new Cairo day', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // 22:30 UTC on the 10th is 00:30 on the 11th in Cairo.
  addLog(app, { who: 'Nightowl', action: 'Stock count saved', at: '2026-12-10 22:30' });

  const rows = reports.getReport(app.db, 'staffactivity').rows.filter((r) => r[1] === 'Nightowl');
  assert.equal(rows.length, 1);
  assert.equal(rows[0][0], '2026-12-11', 'the entry belongs to the day the manager would call it');
});

test('the report is reachable as a file', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/reports')).text();
  assert.ok(page.includes('/staff/export/staffactivity.csv'), 'the CSV link is on the reports page');
  const csv = await admin.request('/staff/export/staffactivity.csv');
  assert.equal(csv.status, 200);
});

test('failed logins lists the emails that failed, and only those', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db
    .prepare("INSERT OR REPLACE INTO LoginAttempt (Email, Fails, FirstAt, LockedUntil) VALUES ('thief@example.test', 3, '2026-12-10 09:00', '2026-12-10 09:30')")
    .run();
  app.db
    .prepare("INSERT OR REPLACE INTO LoginAttempt (Email, Fails, FirstAt, LockedUntil) VALUES ('clumsy@example.test', 1, '2026-12-11 09:00', NULL)")
    .run();

  const rows = reports.getReport(app.db, 'failedlogins').rows;
  const thief = rows.find((row) => row[0] === 'thief@example.test');
  assert.ok(thief, 'the email with three failures is listed');
  assert.equal(thief[1], 3, 'with its count');
  assert.equal(thief[3], '2026-12-10 09:30', 'and the time the door shuts');
  assert.equal(rows.find((row) => row[0] === 'clumsy@example.test')[3], 'Not locked', 'a single failure is not a lock');
  assert.ok(!rows.some((row) => row[0] === 'admin@autohub.eg'), 'an email that never failed is not on the list');
});
