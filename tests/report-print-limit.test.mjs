import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS, useEnglish } from './helpers.mjs';

/**
 * 251: a report that stays light with many rows.
 *
 * The stock report holds thousands of cars. The printed sheet now stops at 500
 * rows and says where it stopped; the files keep every row. A sheet that stops
 * without saying so would be the worse bug, so the notice is part of the test.
 */

const rowCount = (html) => (html.match(/<tr/g) || []).length;

test('the stock sheet stops at 500 rows and says so', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/reports/inventory/print')).text();
  assert.equal(rowCount(html), 501, '500 rows plus the heading row');
  assert.match(html, /first 500 of \d+ rows/, 'the sheet says where it stopped');
  assert.match(html, /carry every row/, 'and points at the files for the rest');
});

test('a year prints as a year, not as a quantity', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/reports/inventory/print')).text();
  assert.match(html, /<td>202[0-9]<\/td>/, 'a model year prints without a thousands separator');
  assert.doesNotMatch(html, /<td>2,0\d\d<\/td>/, 'and never as 2,026');
});

test('a small report prints whole, with no notice', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/reports/sales/print')).text();
  assert.ok(rowCount(html) < 500, 'the sales sheet is short');
  assert.doesNotMatch(html, /first 500/, 'and carries no truncation notice');
});

test('the CSV still carries every row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const csv = await (await admin.request('/staff/export/inventory.csv')).text();
  const lines = csv.trim().split('\r\n').length;
  const cars = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  assert.equal(lines - 1, Number(cars), 'one line per car, plus the heading');
  assert.ok(lines - 1 > 500, 'which is more than the sheet shows');
});
