import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 511: who is waiting for this car.
 *
 * A customer can ask to be told when a model arrives, and until now nobody ever
 * told them: the wait was collected and never acted on. The car's page finds the
 * waits that match it and one button marks them told.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function wait(app, { brand, model, body = null, branch = null, name = 'Waiter' }) {
  const row = app.db
    .prepare(
      `INSERT INTO StockAlert (CustomerID, Name, Phone, Brand, Model, BodyType, BranchID, CreatedAt, Status)
       VALUES (NULL, ?, '01000000000', ?, ?, ?, ?, '2026-12-20 10:00:00', 'Waiting')`,
    )
    .run(name, brand, model, body, branch);
  return Number(row.lastInsertRowid);
}

test('the car page lists the waits that match it, and only those', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  // A car with a body type, so the body rule has something to judge.
  const car = app.db
    .prepare(
      `SELECT c.*, sp.BodyType FROM Car c JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.DeletedAt IS NULL ORDER BY c.CarID LIMIT 1`,
    )
    .get();

  const exact = wait(app, { brand: car.Brand, model: car.Model, name: 'Exact Waiter' });
  const otherModel = wait(app, { brand: car.Brand, model: 'NoSuchModel', name: 'Other Waiter' });
  const anyBranch = wait(app, { brand: car.Brand, model: car.Model, name: 'Any Branch Waiter' });

  const page = await (await admin.request(`/staff/cars/${car.CarID}/edit`)).text();
  assert.ok(page.includes('Waiting for this model'), 'the card is on the car page');
  assert.ok(page.includes('Exact Waiter'), 'the customer waiting for this model is listed');
  assert.ok(page.includes('Any Branch Waiter'), 'and one who did not name a branch');
  assert.ok(!page.includes('Other Waiter'), 'a customer waiting for a different model is not');

  const response = await admin.request(`/staff/cars/${car.CarID}/notify-waiters`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(response.status, 303, 'the button answers with a redirect');

  const status = (id) => app.db.prepare('SELECT Status FROM StockAlert WHERE AlertID = ?').get(id).Status;
  assert.equal(status(exact), 'Notified', 'the matching wait is marked told');
  assert.equal(status(anyBranch), 'Notified', 'and so is the one with no branch');
  assert.equal(status(otherModel), 'Waiting', 'a different model is untouched');

  const line = app.db
    .prepare("SELECT * FROM ActivityLog WHERE Action = 'Stock alerts notified' ORDER BY LogID DESC LIMIT 1")
    .get();
  assert.ok(line, 'the desk action leaves a line');
  assert.match(line.Details, /2 waiting for/, 'with how many were told');
});

test('a car nobody is waiting for says so and marks nothing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const car = app.db
    .prepare("SELECT c.* FROM Car c WHERE c.DeletedAt IS NULL AND c.Brand = 'Kia' AND c.Model = 'Sportage' ORDER BY c.CarID LIMIT 1")
    .get();
  assert.ok(car, 'the demo stock has a Kia Sportage');
  app.db.prepare("UPDATE StockAlert SET Status = 'Closed' WHERE Brand = ? AND Model = ?").run(car.Brand, car.Model);

  const page = await (await admin.request(`/staff/cars/${car.CarID}/edit`)).text();
  assert.ok(!page.includes('Waiting for this model'), 'no card when nobody is waiting');

  const before = app.db.prepare("SELECT COUNT(*) AS n FROM StockAlert WHERE Status = 'Waiting'").get().n;
  const response = await admin.request(`/staff/cars/${car.CarID}/notify-waiters`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(response.status, 303, 'the action answers with a redirect');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM StockAlert WHERE Status = 'Waiting'").get().n, before, 'and changes nothing');
});

test('a customer cannot mark waits as told', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT * FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 1').get();
  wait(app, { brand: car.Brand, model: car.Model });
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await customer.request('/account')).text();
  const response = await customer.request(`/staff/cars/${car.CarID}/notify-waiters`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  assert.equal(response.status, 403, 'only the desk does this');
  assert.ok(app.db.prepare("SELECT COUNT(*) AS n FROM StockAlert WHERE Status = 'Waiting'").get().n > 0, 'nothing was marked');
});
