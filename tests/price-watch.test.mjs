import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 512: who is watching this car's price.
 *
 * A price alert is a customer asking to hear when the price drops. The wait was
 * collected and shown on the request list, and the car itself never said who was
 * waiting for it. The car's page now lists them, says how many of their targets
 * the price already meets, and one button marks them told.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function watch(app, car, { phone = '01000000000', target = null } = {}) {
  const row = app.db
    .prepare(
      `INSERT INTO PriceAlert (CustomerID, CarID, Phone, TargetPrice, CreatedAt, Status)
       VALUES (NULL, ?, ?, ?, '2026-12-20 10:00:00', 'Watching')`,
    )
    .run(car.CarID, phone, target);
  return Number(row.lastInsertRowid);
}

test('the car page lists who is watching its price, and how many targets are met', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const car = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT 1").get();

  const met = watch(app, car, { phone: '01011111111', target: Number(car.Price) + 50000 });
  const notMet = watch(app, car, { phone: '01022222222', target: Number(car.Price) - 50000 });
  const noTarget = watch(app, car, { phone: '01033333333', target: null });

  const page = await (await admin.request(`/staff/cars/${car.CarID}/edit`)).text();
  assert.ok(page.includes("Watching this car's price"), 'the card is on the car page');
  assert.ok(page.includes('01011111111'), 'the watcher whose target the price meets is listed');
  assert.ok(page.includes('01033333333'), 'and one who named no target');
  assert.ok(page.includes('1 of their targets are met at the price here.'), 'and the card counts the targets the price meets');

  const response = await admin.request(`/staff/cars/${car.CarID}/notify-watchers`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(response.status, 303, 'the button answers with a redirect');

  const status = (id) => app.db.prepare('SELECT Status, NotifiedAt FROM PriceAlert WHERE PriceAlertID = ?').get(id);
  for (const id of [met, notMet, noTarget]) {
    assert.equal(status(id).Status, 'Notified', 'every watcher of this car is marked told');
    assert.ok(status(id).NotifiedAt, 'and the moment is written down');
  }

  const line = app.db.prepare("SELECT * FROM ActivityLog WHERE Action = 'Price watchers notified' ORDER BY LogID DESC LIMIT 1").get();
  assert.ok(line, 'the desk action leaves a line');
  assert.match(line.Details, /3 watching car #/, 'with how many were told');
});

test('a watcher of another car is left alone, and a customer cannot mark anyone', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const cars = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT 2").all();
  assert.equal(cars.length, 2, 'two cars to watch');
  const mine = watch(app, cars[0], { phone: '01099999999' });
  const theirs = watch(app, cars[1], { phone: '01088888888' });

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await customer.request('/account')).text();
  const refused = await customer.request(`/staff/cars/${cars[0].CarID}/notify-watchers`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  assert.equal(refused.status, 403, 'only the desk marks watchers');
  assert.equal(app.db.prepare('SELECT Status FROM PriceAlert WHERE PriceAlertID = ?').get(mine).Status, 'Watching', 'nothing moved');

  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const page = await (await admin.request(`/staff/cars/${cars[0].CarID}/edit`)).text();
  await admin.request(`/staff/cars/${cars[0].CarID}/notify-watchers`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(app.db.prepare('SELECT Status FROM PriceAlert WHERE PriceAlertID = ?').get(mine).Status, 'Notified', 'this car is told');
  assert.equal(app.db.prepare('SELECT Status FROM PriceAlert WHERE PriceAlertID = ?').get(theirs).Status, 'Watching', 'the other car is not');
});

test('a car nobody watches shows no card and marks nothing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const car = app.db
    .prepare("SELECT c.* FROM Car c WHERE c.DeletedAt IS NULL AND c.CarID NOT IN (SELECT CarID FROM PriceAlert) ORDER BY c.CarID LIMIT 1")
    .get();
  assert.ok(car, 'the demo stock has an unwatched car');
  const page = await (await admin.request(`/staff/cars/${car.CarID}/edit`)).text();
  assert.ok(!page.includes("Watching this car's price"), 'no card when nobody is watching');
  const before = app.db.prepare("SELECT COUNT(*) AS n FROM PriceAlert WHERE Status = 'Watching'").get().n;
  const response = await admin.request(`/staff/cars/${car.CarID}/notify-watchers`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(response.status, 303, 'the action answers with a redirect');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM PriceAlert WHERE Status = 'Watching'").get().n, before, 'and changes nothing');
});
