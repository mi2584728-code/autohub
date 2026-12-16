import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 210: a car in the workshop cannot be sold.
 *
 * The catalogue is where a buyer decides, and a car with an open job is not for
 * sale - not because the badge says so, but because the workshop has it. That
 * includes a car parked waiting for parts, which is neither in the bay nor done.
 */

function carWithOpenJob(app, status) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS jobId, m.CarID AS carId FROM Maintenance m
       JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       WHERE s.Status = ? AND c.DeletedAt IS NULL LIMIT 1`,
    )
    .get(status);
}

test('a car waiting for parts is in maintenance, not on sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { deriveCarStatus } = await import('../src/cars.js');
  const row = carWithOpenJob(app, 'Waiting for parts');
  assert.ok(row, 'the seed has a job waiting for parts');
  assert.equal(deriveCarStatus(app.db, row.carId), 'In Maintenance', 'a car waiting for parts is in the workshop');
});

test('a car in the workshop is not in the catalogue at all', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const row = carWithOpenJob(app, 'In Progress');
  // The catalogue lists what is for sale; a car with an open job is not. The card
  // note stays as a guard for a stale row, but the listing is the real rule.
  const page = await (await fetch(`${app.base}/cars?q=`)).text();
  assert.doesNotMatch(page, new RegExp(`href="/cars/${row.carId}"`), 'the car is not offered');
  assert.match(page, /في الصيانة - مش للبيع|href="\/cars\/\d+"/, 'and the page still lists cars');
});

test('the car page says why it is not for sale, and offers no buy form', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const row = carWithOpenJob(app, 'Waiting for parts');
  const page = await (await fetch(`${app.base}/cars/${row.carId}`)).text();
  assert.match(page, /في الصيانة - مش للبيع/, 'the page says the car is in service and not for sale');
  assert.doesNotMatch(page, /action="\/purchases"/, 'and there is no form to request it');
});

test('a purchase request for a car in the workshop is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const row = carWithOpenJob(app, 'Waiting for parts');
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM PurchaseRequest WHERE CarID = ?').get(row.carId).n;
  const page = await (await customer.request(`/cars/${row.carId}`)).text();
  const csrf = /name="_csrf" value="([^"]+)"/.exec(page)[1];
  await customer.request('/purchases', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, carId: String(row.carId), paymentMethod: 'Cash' }),
  });
  const after = app.db.prepare('SELECT COUNT(*) AS n FROM PurchaseRequest WHERE CarID = ?').get(row.carId).n;
  assert.equal(Number(after), Number(before), 'no purchase request is written for a car in the workshop');
});
