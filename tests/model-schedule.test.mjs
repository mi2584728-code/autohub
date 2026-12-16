import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { serviceDue, modelInterval } from '../src/service-due.js';

/**
 * 219: a service interval per model. A model nobody set one for keeps the
 * workshop's default, so a catalogue of a thousand models does not need a
 * thousand rows to work.
 */

test('the demo sets an interval for the models it services', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const rows = app.db.prepare('SELECT Brand, Model, IntervalKm, IntervalMonths FROM ModelSchedule').all();
  assert.ok(rows.length > 0, 'some models have their own interval');
  for (const row of rows) {
    assert.ok(Number(row.IntervalKm) > 0, `${row.Brand} ${row.Model} has a distance interval`);
    assert.ok(Number(row.IntervalMonths) > 0, `${row.Brand} ${row.Model} has a time interval`);
  }
});

test('a model with its own interval uses it, and another keeps the default', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const own = app.db.prepare('SELECT Brand, Model, IntervalKm, IntervalMonths FROM ModelSchedule LIMIT 1').get();
  const car = app.db.prepare('SELECT CarID FROM Car WHERE Brand = ? AND Model = ? LIMIT 1').get(own.Brand, own.Model);
  assert.ok(car, 'a car of that model is in stock');
  const interval = modelInterval(app.db, car.CarID);
  assert.equal(interval.km, Number(own.IntervalKm));
  assert.equal(interval.months, Number(own.IntervalMonths));
  assert.equal(interval.own, true);

  const other = app.db
    .prepare(
      `SELECT CarID FROM Car WHERE NOT EXISTS (
         SELECT 1 FROM ModelSchedule s WHERE s.Brand = Car.Brand AND s.Model = Car.Model) LIMIT 1`,
    )
    .get();
  const fallback = modelInterval(app.db, other.CarID);
  assert.equal(fallback.own, false, 'a model with no row takes the workshop default');
  assert.equal(fallback.km, 10000);
});

test('a model on a longer interval is not due when the default would say it is', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A car serviced eight months ago: due on the six-month default, not due on a
  // twelve-month interval. The model's own schedule decides.
  const own = app.db.prepare('SELECT Brand, Model FROM ModelSchedule WHERE IntervalMonths >= 12 LIMIT 1').get();
  assert.ok(own, 'the demo has a model on a yearly interval');
  const car = app.db.prepare('SELECT CarID FROM Car WHERE Brand = ? AND Model = ? LIMIT 1').get(own.Brand, own.Model);
  const eightMonthsAgo = new Date(Date.now() - 240 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE CarID = ?').run(eightMonthsAgo, car.CarID);
  app.db
    .prepare(`UPDATE ServiceStatus SET Status = 'Completed' WHERE MaintenanceID IN (SELECT MaintenanceID FROM Maintenance WHERE CarID = ?)`)
    .run(car.CarID);
  const due = serviceDue(app.db, car.CarID);
  assert.equal(due.byDate, false, 'a yearly interval is not up after eight months');
});

test("the customer's garage says how often the car is serviced", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const page = await (await customer.request('/account')).text();
  assert.match(page, /بتتخدم كل/, 'the interval is on the page in Arabic');
});
