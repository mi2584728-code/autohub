import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 153: a sale timeline that shows every step and who did it.
 *
 * The sales list shows the finished deal. This page shows how it got there -
 * the test drive, the request, the sale, the car taken in, the money - in
 * order, with the name on each row that recorded it.
 */

test('the timeline reads the sale from the first step to the last', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const seller = app.db.prepare('SELECT Name FROM Employee WHERE EmployeeID = ?').get(sale.EmployeeID).Name;

  // A drive a week before, and a payment after the sale.
  app.db
    .prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)')
    .run(sale.CarID, sale.CustomerID, '2026-08-10 11:00', 'Completed');
  app.db
    .prepare(
      'INSERT INTO Payment (SaleID, CustomerID, Method, Amount, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(sale.SaleID, sale.CustomerID, 'InstaPay', 50000, 'Confirmed', '2026-08-18 09:30');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const response = await admin.request(`/staff/sales/${sale.SaleID}`);
  assert.equal(response.status, 200, 'the page opens');
  const page = await response.text();

  assert.ok(page.includes('كل خطوة'), 'the timeline reads in Arabic');
  assert.ok(page.includes(`بيعة #${String(sale.SaleID).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])}`), 'so does the page heading');
  assert.ok(!page.includes(`Sale #${sale.SaleID}`), 'with no English left in it');
  assert.ok(!page.includes('All sales'), 'and the way back is Arabic too');
  assert.ok(page.includes('تجربة قيادة'), 'the test drive is a step');
  assert.ok(page.includes('بيعة اتسجلت'), 'so is the sale itself');
  assert.ok(page.includes('إنستاباي'), 'and the payment');
  assert.ok(page.includes(seller), 'each step carries the name on it');

  // Order: the drive (August 10) comes before the sale (August 17), and the
  // payment (August 18) after it.
  const at = (needle) => page.indexOf(needle);
  assert.ok(at('تجربة قيادة') < at('بيعة اتسجلت'), 'the drive comes first');
  assert.ok(page.includes('ج.م ٥٠,٠٠٠'), 'the money reads in Arabic');
  assert.ok(!page.includes('EGP'), 'with nothing left in English');
});

test('a sale with a trade-in shows the car taken in', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  app.db
    .prepare('INSERT INTO SaleTradeIn (SaleID, Brand, Model, ModelYear, Plate, Mileage, Value, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(sale.SaleID, 'Kia', 'Cerato', 2016, 'س ط ص ٤٨٢١', 120000, 420000, '2026-08-17 12:00');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request(`/staff/sales/${sale.SaleID}`)).text();
  assert.ok(page.includes('استبدال مستلم'), 'the trade-in is a step');
  assert.ok(page.includes('Kia Cerato 2016'), 'with the car named');
  assert.ok(page.includes('ج.م ٤٢٠,٠٠٠'), 'and what it was valued at');
});

test('a salesperson cannot open another branch sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const other = app.db
    .prepare(
      `SELECT s.SaleID FROM Sale s JOIN Car c ON c.CarID = s.CarID WHERE c.BranchID <> 1 LIMIT 1`,
    )
    .get();
  assert.ok(other, 'there is a sale in another branch');

  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const response = await sales.request(`/staff/sales/${other.SaleID}`);
  assert.equal(response.status, 403, 'and it is refused to the salesperson in branch 1');
});
