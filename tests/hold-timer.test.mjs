import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 99: a hold timer that releases a car automatically.
 *
 * A customer can hold a car for 24 hours. The release already happened on the
 * pages that show cars; what was missing was the timer being visible, the
 * release happening on every surface (the customer's account, the JSON API),
 * and the hold line being written in Arabic only - an English customer saw
 * Arabic on the buy box.
 */

function customerId(app) {
  const row = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email);
  assert.ok(row, 'the demo should hold the customer account');
  return row.CustomerID;
}

function freeCar(app) {
  const car = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL LIMIT 1").get();
  assert.ok(car, 'the demo should hold a free car');
  return car.CarID;
}

function hold(app, carId, until) {
  app.db.prepare('UPDATE Car SET HoldUntil = ?, HoldCustomerID = ?, Status = ? WHERE CarID = ?').run(
    until,
    customerId(app),
    'Reserved',
    carId,
  );
}

test('a hold that has run out releases the car on its own', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  hold(app, carId, '2020-01-01 10:00');

  const visitor = await useEnglish(client(app.base));
  const page = await (await visitor.request(`/cars/${carId}`)).text();
  assert.doesNotMatch(page, /Held until/, 'the expired hold is not shown');

  const status = app.db.prepare('SELECT Status, HoldUntil, HoldCustomerID FROM Car WHERE CarID = ?').get(carId);
  assert.equal(status.Status, 'Available', 'the car is back on sale');
  assert.equal(status.HoldUntil, null, 'and the hold is cleared');
  assert.equal(status.HoldCustomerID, null, 'with nobody attached to it');
});

test('the JSON API releases an expired hold before it lists cars', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  hold(app, carId, '2020-01-01 10:00');

  const response = await fetch(`${app.base}/api/cars?status=Reserved&limit=100`);
  assert.equal(response.status, 200);
  const body = await response.json();
  const ids = (body.cars || []).map((car) => car.id);
  assert.ok(!ids.includes(carId), 'a car whose hold ran out is not listed as reserved');
});

test('the holder sees the time left, in English', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  const until = new Date(Date.now() + 5 * 60 * 60 * 1000 + 12 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${until.getFullYear()}-${pad(until.getMonth() + 1)}-${pad(until.getDate())} ${pad(until.getHours())}:${pad(until.getMinutes())}`;
  hold(app, carId, stamp);

  const session = await useEnglish(await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password));
  const page = await (await session.request(`/cars/${carId}`)).text();
  assert.match(page, /Held for you until/, 'the holder is told the hold is theirs');
  assert.match(page, /5 hours and \d+ minutes left/, 'with a countdown, not a bare timestamp');
  assert.doesNotMatch(page, /محجوزة/, 'and no Arabic left on the English page');
  assert.match(page, /Release my hold/, 'plus a way out');
});

test('the same page in Arabic carries the countdown in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  hold(app, carId, '2099-01-02 10:00');

  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const page = await (await session.request(`/cars/${carId}`)).text();
  assert.match(page, /محجوزة لك لحد/, 'the label is Arabic');
  assert.match(page, /باقي/, 'and so is the countdown');
  assert.doesNotMatch(page, /Held for you until/, 'with no English left behind');
});

test('the account page lists the hold with its time left, and clears an expired one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const carId = freeCar(app);
  hold(app, carId, '2099-01-02 10:00');

  const session = await useEnglish(await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password));
  const account = await (await session.request('/account')).text();
  assert.match(account, /Cars held for you/, 'the account shows the holds');
  assert.match(account, /Time left/, 'with the time each one has left');
  assert.match(account, /left/, 'and the countdown itself');

  // The same page frees a car whose hold has run out.
  hold(app, carId, '2020-01-01 10:00');
  await session.request('/account');
  const status = app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(carId);
  assert.equal(status.Status, 'Available', 'the account releases it too');
});
