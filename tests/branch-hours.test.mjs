import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 131: a test drive happens inside the branch's own hours.
 *
 * The form printed the hours and limited the field to them, but the server
 * checked a flat nine-to-seven for every branch, so a branch that closes at
 * eight in the evening accepted a booking at half past eight. The hours come
 * from the branch row now, Friday has its own opening time, and a drive takes an
 * hour, so the last one starts an hour before closing.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];
const book = (client, carId, csrf, date, time) =>
  client.request('/test-drives', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, carId: String(carId), date, time }),
  });

test('a time after the branch closes is refused, and one inside the hours is kept', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  // A branch that shuts at eight: a drive cannot start at half past seven,
  // because it would still be running at half past eight.
  const car = app.db
    .prepare(
      `SELECT c.CarID FROM Car c JOIN BranchDetail bd ON bd.BranchID = c.BranchID
       WHERE c.Status = 'Available' AND bd.ClosesAt = '20:00' LIMIT 1`,
    )
    .get();
  assert.ok(car, 'there is a branch that closes at eight');

  const page = await (await customer.request(`/cars/${car.CarID}`)).text();
  const csrf = csrfOf(page);
  const day = '2027-01-20';

  await book(customer, car.CarID, csrf, day, '19:30');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM TestDrive WHERE DriveDate = ?').get(`${day} 19:30`).n, 0, 'too late to finish before closing');

  // The refusal is the flash on the page it sends you back to.
  const refused = await (await customer.request(`/cars/${car.CarID}`)).text();
  assert.match(refused, /الفرع ده بيعمل تجارب قيادة من/, 'the refusal names the hours in Arabic');

  await book(customer, car.CarID, csrf, day, '10:00');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM TestDrive WHERE DriveDate = ?').get(`${day} 10:00`).n, 1, 'inside the hours is kept');
});

test('Friday keeps the Friday opening time', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const car = app.db
    .prepare(
      `SELECT c.CarID, bd.FridayOpensAt FROM Car c JOIN BranchDetail bd ON bd.BranchID = c.BranchID
       WHERE c.Status = 'Available' AND bd.FridayOpensAt = '14:00' LIMIT 1`,
    )
    .get();
  assert.ok(car, 'there is a branch with Friday hours');

  const page = await (await customer.request(`/cars/${car.CarID}`)).text();
  const csrf = csrfOf(page);

  // 2027-01-22 is a Friday, and inside the sixty days a booking may reach.
  const friday = '2027-01-22';
  assert.equal(new Date(`${friday}T00:00:00`).getDay(), 5, 'the date really is a Friday');

  await book(customer, car.CarID, csrf, friday, '10:00');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM TestDrive WHERE DriveDate = ?').get(`${friday} 10:00`).n, 0, 'before the Friday opening is refused');

  await book(customer, car.CarID, csrf, friday, '15:00');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM TestDrive WHERE DriveDate = ?').get(`${friday} 15:00`).n, 1, 'after the Friday opening is kept');
});

test('the form says the last start is an hour before closing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const car = app.db
    .prepare(
      `SELECT c.CarID FROM Car c JOIN BranchDetail bd ON bd.BranchID = c.BranchID
       WHERE c.Status = 'Available' AND bd.ClosesAt = '20:00' LIMIT 1`,
    )
    .get();
  const page = await (await customer.request(`/cars/${car.CarID}`)).text();
  assert.ok(page.includes('max="19:00"'), 'the time field stops at the last start that fits');
  assert.ok(page.includes('فآخر ميعاد بيبدأ 19:00'), 'and the note says so, in Arabic');
});

test('the hours note reads in Arabic, including the Friday line', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const car = app.db
    .prepare(
      `SELECT c.CarID FROM Car c JOIN BranchDetail bd ON bd.BranchID = c.BranchID
       WHERE c.Status = 'Available' AND bd.FridayOpensAt <> bd.OpensAt LIMIT 1`,
    )
    .get();
  const page = await (await customer.request(`/cars/${car.CarID}`)).text();
  assert.ok(page.includes('اختار وقت جوه مواعيد الفرع'), 'the note is Arabic');
  assert.ok(page.includes('يوم الجمعة بيفتح'), 'and so is the Friday line');
  assert.ok(!/Pick a time inside|On Friday it opens/.test(page), 'nothing is left in English');
});
