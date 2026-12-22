import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';
import time from '../src/time.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * Time: stored as UTC, read in Cairo.
 *
 * The whole app writes timestamps with the server clock (UTC) and no zone
 * marker, and reads them back as UTC. Everything a person sees is rendered in
 * Africa/Cairo. The cases below are the ones that go wrong when a display
 * offset is used instead: a sale late at night, a shift that starts just after
 * midnight, a month end, and the summer hour.
 */

test('a shift that starts at 1:40 pm Cairo is not shown two hours early', () => {
  assert.equal(time.formatTime('2026-12-15 11:40'), '1:40 pm');
  assert.match(time.formatDateTime('2026-12-15 11:40'), /1:40 pm$/);
  assert.ok(!/11:40/.test(time.formatDateTime('2026-12-15 11:40')), 'and not the UTC clock');
});

test('a sale at 23:30 Cairo stays on its own day', () => {
  /* 23:30 Cairo is 21:30 UTC, still the same date in both. */
  assert.equal(time.isoDate('2026-12-15 21:30'), '2026-12-15');
  assert.equal(time.formatDate('2026-12-15 21:30'), '15 Dec 2026');
});

test('a shift that starts at 00:15 Cairo belongs to that day, not the one before', () => {
  /* 00:15 on the 16th in Cairo is 22:15 on the 15th in UTC. */
  assert.equal(time.formatTime('2026-12-15 22:15'), '12:15 am');
  assert.equal(time.isoDate('2026-12-15 22:15'), '2026-12-16');
  assert.equal(time.formatDate('2026-12-15 22:15'), '16 Dec 2026');
});

test('a moment that crosses a month end lands in the right month', () => {
  /* 31 Jan 22:30 UTC is already 1 Feb in Cairo. */
  assert.equal(time.isoDate('2026-01-31 22:30'), '2026-02-01');
  assert.equal(time.formatMonth('2026-01-31 22:30'), 'Feb 2026');
});

test('the summer hour is read from the zone, not a fixed two hours', () => {
  /* Cairo is UTC+3 in July, UTC+2 in December. */
  assert.equal(time.formatTime('2026-07-15 10:00'), '1:00 pm');
  assert.equal(time.formatTime('2026-12-15 10:00'), '12:00 pm');
});

test('the time stays on the date line when the card is narrow', () => {
  // On a phone the test-drive card put «الجمعة، ١٨ ديسمبر ٢٠٢٦» on one line and
  // «٤:٠٠ م» alone on the next, centred - a stray fragment rather than a time.
  // The Arabic sentence now holds the time to the date with a non-breaking space,
  // the same way the English one does, so the line can only break earlier.
  const { translateText } = require('../src/i18n.js');
  const arabic = translateText('Fri, 18 Dec 2026, 4:00 pm');
  assert.ok(/٢٠٢٦،\u00A0٤:٠٠/.test(arabic), `the time is glued to the date (got ${JSON.stringify(arabic)})`);
  assert.ok(!/٢٠٢٦، ٤:٠٠/.test(arabic), 'and a plain space cannot break it off');
});

test('a calendar day with no time on it is never shifted', () => {
  assert.equal(time.formatDate('2026-12-15'), '15 Dec 2026');
  assert.equal(time.isoDate('2026-12-15'), '2026-12-15');
  assert.equal(time.formatMonth('2026-12-01'), 'Dec 2026');
});

test('today is Cairo today, not the UTC day', () => {
  /* 22:30 UTC on the 15th is already the 16th in Cairo. */
  assert.equal(time.today(new Date('2026-12-15T22:30:00Z')), '2026-12-16');
  assert.equal(time.today(new Date('2026-12-15T10:00:00Z')), '2026-12-15');
});

test('an empty or broken value says so instead of printing a wrong date', () => {
  assert.equal(time.formatDate(''), '-');
  assert.equal(time.formatDate('not a date'), '-');
  assert.equal(time.formatTime(null), '');
});

test('the dashboard prints the duty line in Cairo time', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const id = app.db.prepare('SELECT EmployeeID FROM Employee WHERE Name = ?').get('كريم عادل').EmployeeID;
  app.db.prepare('INSERT INTO ShiftDuty (StaffID, BranchID, StartedAt, EndedAt) VALUES (?, 1, ?, NULL)').run(id, '2026-12-15 11:40');
  const page = await (await sales.request('/staff')).text();
  assert.match(page, /في الخدمة من ١:٤٠ م/, 'the start time is the Cairo clock');
  assert.ok(!/١١:٤٠/.test(page), 'and not the UTC clock');
});

test('the last seven days end on the day Cairo is in, not the UTC day', () => {
  /* 22:30 UTC on the 22nd is 00:30 on the 23rd in Cairo: the chart's last day
     is the 23rd, not the 22nd, and the seven days end there. */
  const days = time.lastDays(7, new Date('2026-12-22T22:30:00Z'));
  assert.equal(days.length, 7);
  assert.equal(days[days.length - 1], '2026-12-23', 'the chart ends on the Cairo day');
  assert.equal(days[0], '2026-12-17', 'and starts six days before it');
  assert.deepEqual(time.lastDays(3, new Date('2026-12-22T10:00:00Z')), ['2026-12-20', '2026-12-21', '2026-12-22'], 'in the middle of the day both agree');
});

test('the pages take their day from the one module that knows the zone', () => {
  // A report's date, the analytics chart and the date input each worked the day
  // out from the server clock, which is UTC, so between midnight and two in the
  // morning Cairo they were a day behind the rest of the app.
  const fs = require('node:fs');
  const path = require('node:path');
  const ui = require('../src/ui');
  assert.equal(ui.todayInput(), time.today(), 'the date input default is the Cairo day');
  const reports = fs.readFileSync(path.join(root, 'src/reports.js'), 'utf8');
  assert.ok(!reports.includes('toISOString().slice(0, 10)'), 'the report does not take its own UTC day');
  const analytics = fs.readFileSync(path.join(root, 'src/analytics.js'), 'utf8');
  assert.ok(analytics.includes('time.lastDays'), 'the chart asks src/time.js for its days');
});
