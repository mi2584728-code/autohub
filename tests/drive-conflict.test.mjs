import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 136: one car, one test drive at a time.
 *
 * A test drive is an hour on the car and an hour of the customer's day, so two
 * bookings that overlap mean a car in two places at once, or a person. Both are
 * refused when the booking is made rather than discovered at the branch.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];
const DAY = '2027-02-10';

test('a car cannot be booked twice at the same time, by anyone', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // The demo seed already books a few drives; start from none so the only
  // bookings in play are the ones this test makes.
  app.db.prepare('DELETE FROM TestDrive').run();
  const first = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const second = await login(app.base, 'mona.khaled@example.com', 'Customer@123');
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;

  const page = await (await first.request(`/cars/${carId}`)).text();
  const booked = await first.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), carId: String(carId), date: DAY, time: '11:00' }),
  });
  assert.equal(booked.status, 303);
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE CarID = ? AND DriveDate = ?").get(carId, `${DAY} 11:00`).n, 1);

  // The same car, the same hour, a different customer.
  const other = await (await second.request(`/cars/${carId}`)).text();
  await second.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(other), carId: String(carId), date: DAY, time: '11:30' }),
  });
  assert.equal(
    app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE CarID = ? AND DriveDate = ?").get(carId, `${DAY} 11:30`).n,
    0,
    'a booking that overlaps the first is refused',
  );
  const after = await (await second.request(`/cars/${carId}`)).text();
  assert.match(after, /محجوزة لتجربة قيادة/, 'and it says why, in Arabic');
});

test('an hour later is free, and the next customer can take it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // The demo seed already books a few drives; start from none so the only
  // bookings in play are the ones this test makes.
  app.db.prepare('DELETE FROM TestDrive').run();
  const first = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const second = await login(app.base, 'mona.khaled@example.com', 'Customer@123');
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;

  const page = await (await first.request(`/cars/${carId}`)).text();
  await first.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), carId: String(carId), date: DAY, time: '11:00' }),
  });
  const other = await (await second.request(`/cars/${carId}`)).text();
  await second.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(other), carId: String(carId), date: DAY, time: '12:00' }),
  });
  assert.equal(
    app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE CarID = ? AND DriveDate = ?").get(carId, `${DAY} 12:00`).n,
    1,
    'the slot after it is taken',
  );
});

test('a customer cannot be in two places at once, even in different cars', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // The demo seed already books a few drives; start from none so the only
  // bookings in play are the ones this test makes.
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const cars = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 2").all().map((row) => row.CarID);

  const page = await (await customer.request(`/cars/${cars[0]}`)).text();
  await customer.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), carId: String(cars[0]), date: DAY, time: '14:00' }),
  });
  const secondPage = await (await customer.request(`/cars/${cars[1]}`)).text();
  await customer.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(secondPage), carId: String(cars[1]), date: DAY, time: '14:30' }),
  });
  assert.equal(
    app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE CustomerID = (SELECT CustomerID FROM Customer WHERE Email = ?) AND DriveDate = ?").get(ACCOUNTS.customer.email, `${DAY} 14:30`).n,
    0,
    'the second car at the same hour is refused',
  );
  const after = await (await customer.request(`/cars/${cars[1]}`)).text();
  assert.match(after, /عندك تجربة قيادة/, 'and it says the person is already booked');
});

test('the API refuses a clashing booking with a 409', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // The demo seed already books a few drives; start from none so the only
  // bookings in play are the ones this test makes.
  app.db.prepare('DELETE FROM TestDrive').run();
  const cars = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  app.db.prepare("INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, 'Pending')").run(cars, customerId, `${DAY} 09:00`);

  const { apiToken } = await import('./helpers.mjs');
  const token = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await fetch(`${app.base}/api/test-drives`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ carId: cars, date: `${DAY} 09:30` }),
  });
  assert.equal(response.status, 409, 'a clash is a conflict, not a created booking');
  const body = await response.json();
  assert.match(body.message, /already booked|already have/);
});

test('moving a booking onto a taken slot is refused, and onto a free one is fine', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // The demo seed already books a few drives; start from none so the only
  // bookings in play are the ones this test makes.
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const mine = Number(app.db.prepare("INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, 'Pending')").run(carId, customerId, `${DAY} 10:00`).lastInsertRowid);
  // Someone else holds eleven o'clock on the same car.
  const otherCustomer = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get('hassan.ali@example.com').CustomerID;
  app.db.prepare("INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, 'Pending')").run(carId, otherCustomer, `${DAY} 11:00`);

  const account = await (await customer.request('/account')).text();
  const csrf = csrfOf(account);
  await customer.request(`/test-drives/${mine}/reschedule`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, date: DAY, time: '11:30' }),
  });
  assert.equal(app.db.prepare('SELECT DriveDate FROM TestDrive WHERE TestDriveID = ?').get(mine).DriveDate, `${DAY} 10:00`, 'the clash is refused');

  await customer.request(`/test-drives/${mine}/reschedule`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, date: DAY, time: '15:00' }),
  });
  assert.equal(app.db.prepare('SELECT DriveDate FROM TestDrive WHERE TestDriveID = ?').get(mine).DriveDate, `${DAY} 15:00`, 'a free slot is taken');
});
