import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 238 and 239 on the owner dashboard.
 *
 * The dashboard used to assume a missing cost was 88% of the list price, so its
 * gross profit and its top-profit list were partly invented. Profit now counts
 * only sales whose intake cost is recorded, and the page says how many sales
 * were left out.
 */

const arabicToNumber = (text) =>
  Number(String(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d-]/g, ''));

function saleWithoutCost(app, { brand, amount }) {
  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  const car = app.db
    .prepare('INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES (?, \'Test\', 2024, \'Red\', 700000, \'Sold\', ?)')
    .run(brand, branch.id);
  const customer = app.db.prepare('SELECT CustomerID AS id FROM Customer LIMIT 1').get();
  const employee = app.db.prepare('SELECT EmployeeID AS id FROM Employee LIMIT 1').get();
  app.db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)')
    .run(Number(car.lastInsertRowid), customer.id, employee.id, '2026-12-10 10:00', amount, 'Cash');
  return Number(car.lastInsertRowid);
}

function profitStat(html) {
  const start = html.indexOf('إجمالي الربح');
  assert.ok(start >= 0, 'the gross profit stat is on the page');
  return html.slice(start, html.indexOf('</div>', start));
}

test('a sale with no recorded cost does not change gross profit, and is counted as left out', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = profitStat(await (await admin.request('/staff/owner')).text());

  saleWithoutCost(app, { brand: 'Nocost', amount: 650000 });
  const after = profitStat(await (await admin.request('/staff/owner')).text());

  assert.equal(after.replace(/\s+/g, ' '), before.replace(/\s+/g, ' '), 'profit and margin are unchanged by a sale whose cost is unknown');
  const page = await (await admin.request('/staff/owner')).text();
  const line = page.slice(page.indexOf('مستبعدة') - 120, page.indexOf('مستبعدة') + 40);
  assert.match(line, /<strong>/, 'the left-out count is shown');
  assert.equal(arabicToNumber(/<strong>([^<]+)<\/strong>/.exec(line)[1]), 1, 'and it counts the one sale');
});

test('the top-profit list holds only cars with a recorded cost', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  saleWithoutCost(app, { brand: 'Nocostlist', amount: 900000 });
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/owner')).text();
  const start = html.indexOf('الأعلى ربحاً');
  const table = html.slice(start, html.indexOf('</table>', start));
  assert.ok(!table.includes('Nocostlist'), 'a car with no cost is not ranked on an invented profit');
  assert.match(table, /Toyota|Hyundai|Kia|Chery|Jaguar|Fiat|Dacia|Zeekr|Geely|Porsche/, 'and the cars that do have a cost are still there');
});
