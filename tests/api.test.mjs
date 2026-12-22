import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, apiToken, ACCOUNTS } from './helpers.mjs';

const json = (response) => response.json();

test('the API needs a token, and the token needs the right role', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const anonymous = await fetch(`${app.base}/api/sales`);
  assert.equal(anonymous.status, 401);
  assert.equal((await json(anonymous)).error, 'unauthorized');

  const wrong = await fetch(`${app.base}/api/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: ACCOUNTS.admin.email, password: 'wrong-password' }),
  });
  assert.equal(wrong.status, 401);

  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const forbidden = await fetch(`${app.base}/api/sales`, { headers: { authorization: `Bearer ${customer}` } });
  assert.equal(forbidden.status, 403);

  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const allowed = await fetch(`${app.base}/api/sales`, { headers: { authorization: `Bearer ${admin}` } });
  assert.equal(allowed.status, 200);
});

test('reading cars, branches and reports', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const auth = { headers: { authorization: `Bearer ${admin}` } };

  const index = await json(await fetch(`${app.base}/api`));
  assert.ok(Array.isArray(index.endpoints) && index.endpoints.length >= 10);

  const list = await json(await fetch(`${app.base}/api/cars?status=Available&limit=5`));
  assert.equal(list.count, 5);
  assert.ok(list.total >= 5);
  assert.ok(list.cars.every((car) => car.status === 'Available'));

  const one = await json(await fetch(`${app.base}/api/cars/1`));
  assert.equal(one.car.id, 1);
  assert.ok(Array.isArray(one.photos));
  assert.ok(Array.isArray(one.serviceHistory));

  const missing = await fetch(`${app.base}/api/cars/99999`);
  assert.equal(missing.status, 404);

  const branches = await json(await fetch(`${app.base}/api/branches`));
  assert.equal(branches.count, 5);

  const summary = await json(await fetch(`${app.base}/api/reports/summary`, auth));
  assert.ok(summary.sales > 0);
  assert.ok(summary.revenue > 0);
  assert.equal(summary.byBranch.length, 5);
});

test('a sales employee only sees their own branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await apiToken(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const body = await json(await fetch(`${app.base}/api/sales`, { headers: { authorization: `Bearer ${sales}` } }));
  const branches = new Set(body.sales.map((sale) => sale.branch));
  assert.equal(branches.size, 1, 'only one branch appears');
  assert.ok(body.sales.length > 0);
});

test('creating, updating and deleting a car over the API', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const headers = { authorization: `Bearer ${admin}`, 'content-type': 'application/json' };

  const created = await fetch(`${app.base}/api/cars`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ brand: 'Test', model: 'API Car', year: 2025, colour: 'White', price: 500000, branchId: 1 }),
  });
  assert.equal(created.status, 201);
  const car = (await created.json()).car;
  assert.equal(car.status, 'Available');
  assert.equal(car.branch, 'Auto Hub Alexandria');

  const invalid = await fetch(`${app.base}/api/cars`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ brand: 'Test', model: 'API Car', year: 1800, colour: 'White', price: -5, branchId: 1 }),
  });
  assert.equal(invalid.status, 400);

  const updated = await fetch(`${app.base}/api/cars/${car.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ brand: 'Test', model: 'API Car', year: 2025, colour: 'Red', price: 525000, branchId: 2 }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).car.price, 525000);

  const deleted = await fetch(`${app.base}/api/cars/${car.id}`, { method: 'DELETE', headers });
  assert.equal(deleted.status, 200);
  assert.equal((await fetch(`${app.base}/api/cars/${car.id}`)).status, 404);
});

test('a sold car cannot be deleted or booked', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const sold = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Sold' LIMIT 1").get().CarID;

  const refusedDelete = await fetch(`${app.base}/api/cars/${sold}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${admin}` },
  });
  assert.equal(refusedDelete.status, 409);

  const refusedBooking = await fetch(`${app.base}/api/test-drives`, {
    method: 'POST',
    headers: { authorization: `Bearer ${customer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ carId: sold, date: '2026-12-30 11:00' }),
  });
  assert.equal(refusedBooking.status, 409);
});

test('a customer books a test drive on an available car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const available = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' LIMIT 1").get().CarID;

  const booked = await fetch(`${app.base}/api/test-drives`, {
    method: 'POST',
    headers: { authorization: `Bearer ${customer}`, 'content-type': 'application/json' },
    // A date the seed cannot produce: its test drives are placed relative to
    // today, so a date a few days out collides with one of them on the day the
    // two land together (it did, on 22 December, and the suite went red).
    body: JSON.stringify({ carId: available, date: '2027-06-15 11:00' }),
  });
  assert.equal(booked.status, 201);
  const drive = (await booked.json()).testDrive;
  assert.equal(drive.status, 'Pending');

  const stored = app.db.prepare('SELECT * FROM TestDrive WHERE TestDriveID = ?').get(drive.id);
  assert.equal(stored.CarID, available);
  assert.equal(stored.DriveDate, '2027-06-15 11:00');

  const badDate = await fetch(`${app.base}/api/test-drives`, {
    method: 'POST',
    headers: { authorization: `Bearer ${customer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ carId: available, date: 'next tuesday' }),
  });
  assert.equal(badDate.status, 400);
});
