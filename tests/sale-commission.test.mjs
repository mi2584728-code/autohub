import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 149: a commission line per sale, hidden from most roles.
 *
 * Commission is pay, so the sales list only shows a line to the owner and to
 * the salesperson whose line it is. A colleague's line reads as a dash, and a
 * customer never reaches the page at all. The rate is the one the dashboard
 * already uses, so the line and the monthly total cannot disagree.
 */

const require = createRequire(import.meta.url);
const growth = require('../src/routes/growth.js');

const anySale = (app) => app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();

/** A car in the salesperson's branch that is not sold, so a sale can be added. */
const branchOneCar = (app) =>
  app.db.prepare("SELECT CarID FROM Car WHERE BranchID = 1 AND Status <> 'Sold' ORDER BY CarID LIMIT 1").get();

test('the owner sees a commission line on every sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = anySale(app);
  const expected = Math.round(Number(sale.Amount) * growth.COMMISSION_RATE);
  assert.equal(expected, 17250, 'the first seeded sale pays 1.5% of 1,150,000');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/sales')).text();

  assert.ok(page.includes('العمولة'), 'the column heading reads in Arabic');
  assert.ok(page.includes('١٧,٢٥٠'), 'and the line carries 1.5% of the sale, in Arabic digits');
  assert.ok(page.includes('صاحب المعرض بيشوف كل سطر'), 'with the hint that says who may see it');
  assert.ok(!page.includes('EGP'), 'no money is left in English on the page');
});

test('a salesperson sees their own commission and a dash for a colleague', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = branchOneCar(app);
  assert.ok(car, 'there is a car in branch 1 to sell');

  // Someone else in the same branch sells a car: 1,000,000 pays 15,000.
  app.db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)')
    .run(car.CarID, 2, 3, '2026-12-14 10:00', 1000000, 'Cash');

  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const page = await (await sales.request('/staff/sales')).text();

  assert.ok(page.includes('العمولة'), 'the column is there for their own sales');
  assert.ok(page.includes('١٧,٢٥٠'), 'their own line shows what it pays, in Arabic digits');
  assert.ok(!page.includes('١٥,٠٠٠'), "a colleague's commission is not theirs to see");
  assert.ok(page.includes('<span class="muted">-</span>'), "the colleague's line reads as a dash");
  assert.ok(page.includes('كريم عادل'), 'the colleague sale is still on the list, without its commission');
});

test('a customer cannot open the sales list', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await customer.request('/staff/sales');
  assert.equal(response.status, 403, 'the page is refused');
  const page = await response.text();
  assert.ok(!page.includes('17,250'), 'and no commission leaks through it');
});

test('the invoice a customer receives carries no commission', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = anySale(app);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request(`/staff/sales/${sale.SaleID}/invoice`)).text();
  assert.ok(page.includes('فاتورة'), 'the invoice renders');
  assert.ok(!page.includes('العمولة'), 'with no commission line on it');
  assert.ok(!page.includes('Commission'), 'in either language');
});
