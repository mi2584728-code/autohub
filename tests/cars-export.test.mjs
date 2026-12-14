import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 113: a manager who has filtered the stock wants the same cars in a file. The
 * download answers the list's own query, so the file and the screen can never
 * disagree, and its first columns are the ones the import asks for, so the file
 * can come back after being edited in a spreadsheet.
 */

const rowsOf = (csv) =>
  csv
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));

test('the cars list offers its own stock as a CSV, with the columns the import reads', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const listHtml = await (await admin.request('/staff/cars')).text();
  assert.ok(listHtml.includes('href="/staff/cars/export.csv"'), 'the toolbar links the download');
  assert.ok(listHtml.includes('نزّل العربيات دي (CSV)'), 'the link reads in Arabic');

  const response = await admin.request('/staff/cars/export.csv');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/csv/);
  assert.match(response.headers.get('content-disposition'), /attachment; filename="autohub-stock-\d{4}-\d{2}-\d{2}\.csv"/);

  const rows = rowsOf(await response.text());
  const header = rows[0].map((cell) => cell.toLowerCase());
  assert.deepEqual(header.slice(0, 7), ['brand', 'model', 'year', 'color', 'price', 'branch', 'vin'], 'the import can read it back');
  assert.ok(header.includes('status'), 'the file says what each car is');

  // The file holds every car the list shows, and no more. The count comes from
  // the database because the label on screen is Arabic.
  const shown = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL').get().n;
  assert.equal(rows.length - 1, shown, 'one line per car on the screen');
});

test('the download follows the status filter and the search', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const all = rowsOf(await (await admin.request('/staff/cars/export.csv')).text()).slice(1);
  const reserved = rowsOf(await (await admin.request('/staff/cars/export.csv?status=Reserved')).text()).slice(1);
  assert.ok(reserved.length > 0, 'there is reserved stock in the demo');
  assert.ok(reserved.length < all.length, 'the filter narrows the file');
  const statusAt = rowsOf(await (await admin.request('/staff/cars/export.csv')).text())[0].indexOf('status');
  for (const row of reserved) assert.equal(row[statusAt], 'Reserved', 'every line in the file is a reserved car');

  const searched = rowsOf(await (await admin.request('/staff/cars/export.csv?q=Kia')).text()).slice(1);
  assert.ok(searched.length > 0, 'the search finds cars');
  for (const row of searched) assert.match(`${row[0]} ${row[1]}`, /Kia/i, 'every line matches the search');

  // The link carries the filter, so one click downloads what is on the screen.
  const filtered = await (await admin.request('/staff/cars?status=Reserved')).text();
  assert.ok(filtered.includes('href="/staff/cars/export.csv?status=Reserved"'), 'the link keeps the filter');
});

test('the stock file leaves a line in the activity log', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  await admin.request('/staff/cars/export.csv');
  const logged = app.db.prepare("SELECT Details FROM ActivityLog WHERE Action = 'Stock exported' ORDER BY LogID DESC LIMIT 1").get();
  assert.ok(logged, 'the download is recorded');
  assert.match(logged.Details, /\d+ car\(s\), all statuses/);
});
