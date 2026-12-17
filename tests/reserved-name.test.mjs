import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client, login, useEnglish, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { refreshCarStatus, reservedFor } = require('../src/cars.js');

/**
 * Idea 98: a reserved car with the customer's name on it.
 *
 * "Reserved" on its own tells the desk nothing, and three different records can
 * hold a car: a customer's own 24-hour hold, a pending purchase request, or a
 * confirmed test drive. Each one belongs to somebody, so the staff screens name
 * that person. The public car page says a car is held, never by whom.
 */

function freeCar(app) {
  const car = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL LIMIT 1").get();
  assert.ok(car, 'the demo should hold a free car');
  return car.CarID;
}

/**
 * 251: the staff list prints fifty cars a page, so the car these tests reserve is
 * not always on the first one. This walks to the page that holds it, and stops
 * where the pager does.
 */
async function staffPageWith(session, carId) {
  for (let page = 1; page <= 400; page += 1) {
    const html = await (await session.request(`/staff/cars?page=${page}`)).text();
    if (html.includes(`/staff/cars/${carId}/edit`)) return html;
    if (/class="page-btn is-disabled"[^>]*>(?:Next|التالي)</.test(html)) break;
  }
  return '';
}

function aCustomer(app) {
  const row = app.db.prepare('SELECT CustomerID, Name FROM Customer ORDER BY CustomerID LIMIT 1').get();
  assert.ok(row, 'the demo should hold a customer');
  return row;
}

test('a car held by a customer names the holder in the staff list, and only there', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  const customer = aCustomer(app);
  const until = '2099-01-02 10:00';
  app.db.prepare('UPDATE Car SET HoldUntil = ?, HoldCustomerID = ? WHERE CarID = ?').run(until, customer.CustomerID, carId);
  refreshCarStatus(app.db, carId);

  assert.deepEqual(reservedFor(app.db, carId), { name: customer.Name, kind: 'hold', until });

  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const staffList = await staffPageWith(session, carId);
  assert.ok(staffList, 'the list reaches the reserved car');
  assert.match(staffList, /Reserved for/, 'the console should say who the car is reserved for');
  assert.match(staffList, new RegExp(customer.Name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'with the customer name');
  assert.match(staffList, /on hold until/, 'and what is holding it');

  const visitor = await useEnglish(client(app.base));
  const publicPage = await (await visitor.request(`/cars/${carId}`)).text();
  assert.doesNotMatch(publicPage, new RegExp(customer.Name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'a visitor never learns who holds it');
  assert.doesNotMatch(publicPage, /Reserved for/, 'the public page has no reserved-for line');
});

test('a pending purchase request and a confirmed test drive both name their customer', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const buyer = aCustomer(app);
  const employee = app.db.prepare('SELECT EmployeeID FROM Employee LIMIT 1').get();

  const requested = freeCar(app);
  app.db
    .prepare(
      `INSERT INTO PurchaseRequest (CarID, CustomerID, EmployeeID, Amount, PaymentMethod, RequestedAt, Status)
       VALUES (?, ?, ?, 500000, 'Cash', '2026-12-01 10:00', 'Pending')`,
    )
    .run(requested, buyer.CustomerID, employee.EmployeeID);
  refreshCarStatus(app.db, requested);
  const forRequest = reservedFor(app.db, requested);
  assert.equal(forRequest.kind, 'request', 'a pending request is what holds it');
  assert.equal(forRequest.name, buyer.Name);

  const booked = app.db
    .prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND CarID != ? AND DeletedAt IS NULL LIMIT 1")
    .get(requested);
  app.db
    .prepare("INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, '2099-02-03 11:00', 'Confirmed')")
    .run(booked.CarID, buyer.CustomerID);
  refreshCarStatus(app.db, booked.CarID);
  const forDrive = reservedFor(app.db, booked.CarID);
  assert.equal(forDrive.kind, 'test drive', 'a confirmed future drive holds it');
  assert.equal(forDrive.until, '2099-02-03 11:00');

  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const staffList = await (await session.request('/staff/cars?status=Reserved')).text();
  assert.match(staffList, /asked to buy it/, 'the request is named as one');
  assert.match(staffList, /test drive on/, 'and the test drive as one');
});

test('the Arabic console says who it is reserved for in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  const customer = aCustomer(app);
  app.db.prepare('UPDATE Car SET HoldUntil = ?, HoldCustomerID = ? WHERE CarID = ?').run('2099-01-02 10:00', customer.CustomerID, carId);
  refreshCarStatus(app.db, carId);

  const session = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const arabic = await staffPageWith(session, carId);
  assert.ok(arabic, 'the list reaches the reserved car');
  assert.match(arabic, /محجوزة لـ/, 'the label is Arabic');
  assert.doesNotMatch(arabic, /Reserved for/, 'with no English line left behind');
  assert.match(arabic, /محجوزة لحد/, 'and the reason is Arabic too');
});

test('a car that says Reserved with nothing behind it says so', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  app.db.prepare("UPDATE Car SET Status = 'Reserved' WHERE CarID = ?").run(carId);
  assert.equal(reservedFor(app.db, carId), null, 'nothing holds this car');

  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const staffList = await (await session.request('/staff/cars?status=Reserved')).text();
  assert.match(staffList, /no hold or request on file/, 'the console says the record is missing');
});
