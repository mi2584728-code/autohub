/**
 * 448: next month's sales, or an honest refusal.
 *
 * The demo database holds five months of sales. An average of five months
 * presented as a forecast is arithmetic dressed up as knowledge, and in a demo
 * that may be shown to a buyer that is worse than a page which says it does not
 * have enough history. The rule lives in src/forecast.js so the page and these
 * tests ask the same function.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { forecastNextMonth } = require('../src/forecast.js');

const months = (count, revenue = 1000) =>
  Array.from({ length: count }, (_, index) => ({ key: `2026-${String(index + 1).padStart(2, '0')}`, revenue }));

test('448: fewer than twelve months of history gets no forecast', () => {
  const five = [{ key: '2026-08', revenue: 1 }, { key: '2026-12', revenue: 5 }];
  const result = forecastNextMonth(five);
  assert.equal(result.ok, false);
  assert.equal(result.have, 5, 'it counts the months from the first sale to the last, gaps included');
  assert.equal(result.need, 12);
  assert.equal(result.value, undefined, 'and gives no figure at all');
});

test('448: a year of history gives the average of the twelve months', () => {
  const twelve = months(12, 1000);
  twelve[11].revenue = 3400;
  const result = forecastNextMonth(twelve);
  assert.equal(result.ok, true);
  assert.equal(result.value, Math.round((1000 * 11 + 3400) / 12));
  assert.equal(result.months.length, 12);
});

test('448: the reports page says how much history there is instead of a figure', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Freports');

  const first = app.db.prepare('SELECT MIN(SaleDate) AS first FROM LiveSale').get().first;
  const html = await (await admin.request('/staff/reports')).text();
  const card = html.slice(html.indexOf('id="forecast-next-month"'), html.indexOf('id="compare-branches"'));
  assert.ok(first, 'the demo has sales');
  assert.match(card, /No forecast: \d+ months? of recorded sales, and a forecast needs 12\./, 'the card refuses and says why');
  assert.ok(!/Forecast revenue/.test(card), 'and shows no money figure');
});

test('448: with a year of sales the page prints the average', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Freports');

  // One sale in each of the last twelve Cairo months, so the span is a year.
  const now = db.prepare("SELECT strftime('%Y-%m', 'now') AS m").get().m;
  const [year, month] = now.split('-').map(Number);
  const car = db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 1').get().CarID;
  const customer = db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get().CustomerID;
  const employee = db.prepare("SELECT EmployeeID FROM Employee WHERE Role = 'Sales Employee' ORDER BY EmployeeID LIMIT 1").get().EmployeeID;
  const insert = db.prepare(
    `INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, 'Cash')`,
  );
  const keys = [];
  for (let back = 11; back >= 0; back -= 1) {
    const index = month - 1 - back;
    const key = `${year + Math.floor(index / 12)}-${String(((index % 12) + 12) % 12 + 1).padStart(2, '0')}`;
    keys.push(key);
    insert.run(car, customer, employee, `${key}-10 10:00:00`, 1000000);
  }

  const html = await (await admin.request('/staff/reports')).text();
  const card = html.slice(html.indexOf('id="forecast-next-month"'), html.indexOf('id="compare-branches"'));
  assert.match(card, /Forecast revenue/, 'the card shows a figure now');

  // The figure is the mean of the twelve months, read back from the rows.
  const taken = db
    .prepare(
      `SELECT substr(SaleDate, 1, 7) AS m, COALESCE(SUM(Amount), 0) AS revenue
       FROM LiveSale WHERE substr(SaleDate, 1, 7) IN (${keys.map(() => '?').join(',')})
       GROUP BY m`,
    )
    .all(...keys);
  const byMonth = new Map(taken.map((row) => [row.m, Number(row.revenue)]));
  const average = Math.round(keys.reduce((sum, key) => sum + (byMonth.get(key) || 0), 0) / 12);
  assert.ok(card.includes(average.toLocaleString('en-US')), `the page prints the average of its own rows (${average})`);
  assert.match(card, /no seasonal adjustment, and a month with no sale counts as zero/, 'and says what the figure is');
});
