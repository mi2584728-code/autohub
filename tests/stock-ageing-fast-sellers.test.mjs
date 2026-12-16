import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 235: the ten cars that sold fastest.
 *
 * The figure is days from the day the car arrived to the day it sold, so the
 * test sets both dates itself rather than trusting the seed. A sale dated
 * before the arrival is a typo, not a fast sale, and must not print a negative
 * number of days.
 */

const arabicToNumber = (text) =>
  Number(
    String(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d-]/g, ''),
  );

function fastSection(html) {
  const start = html.indexOf('أسرع عشر');
  assert.ok(start >= 0, 'the fastest-sellers card is on the page');
  return html.slice(start, html.indexOf('</section>', start));
}

function addCar(app, { brand, arrival }) {
  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  const info = app.db
    .prepare("INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID, ArrivalDate) VALUES (?, 'Test', 2024, 'White', 500000, 'Sold', ?, ?)")
    .run(brand, branch.id, arrival);
  return Number(info.lastInsertRowid);
}

function sellCar(app, carId, soldOn) {
  const customer = app.db.prepare('SELECT CustomerID AS id FROM Customer LIMIT 1').get();
  const employee = app.db.prepare('SELECT EmployeeID AS id FROM Employee LIMIT 1').get();
  app.db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, 500000, ?)')
    .run(carId, customer.id, employee.id, soldOn, 'Cash');
}

test('the list counts days from arrival to sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = addCar(app, { brand: 'Quickling', arrival: '2026-01-01' });
  sellCar(app, carId, '2026-01-04 10:00');
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/stock-ageing')).text();
  const section = fastSection(html);
  const row = section.split('<tr>').find((r) => r.includes('Quickling'));
  assert.ok(row, 'the car that sold in three days is listed');
  const cells = [...row.matchAll(/<td class="num">([^<]+)<\/td>/g)].map((m) => m[1]);
  assert.equal(arabicToNumber(cells[1]), 3, 'three days from arrival to sale');
  assert.ok(Number(cells[1] && arabicToNumber(cells[1])) >= 0, 'never a negative figure');
});

test('a sale dated before the arrival is left out, not printed as a negative', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = addCar(app, { brand: 'Timelord', arrival: '2026-03-10' });
  sellCar(app, carId, '2026-03-01 10:00');
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/stock-ageing')).text();
  const section = fastSection(html);
  assert.ok(!section.includes('Timelord'), 'the impossible row is not on the page');
  assert.ok(!/<td class="num">\s*-/.test(section), 'and no negative day count is printed');
});

test('a car with no arrival date is not counted', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  const info = app.db
    .prepare("INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES ('Undated', 'Test', 2024, 'Grey', 400000, 'Sold', ?)")
    .run(branch.id);
  sellCar(app, Number(info.lastInsertRowid), '2026-02-01 10:00');
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/stock-ageing')).text();
  assert.ok(!fastSection(html).includes('Undated'), 'no arrival date, no days to sell');
});
