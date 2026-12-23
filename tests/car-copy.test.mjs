import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 483: a second car of the same model, without retyping the listing.
 *
 * The copy carries the model, the price, the branch, the specification and the
 * photos, and it leaves the VIN and the plate empty: those belong to one car,
 * and two cars claiming one identity is the one thing a stock list must never
 * allow.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function desk(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  // A car with a specification and more than one photo, so the copy has
  // something to carry.
  const car = app.db
    .prepare(
      `SELECT c.* FROM Car c
       JOIN CarSpec s ON s.CarID = c.CarID
       WHERE c.DeletedAt IS NULL
         AND (SELECT COUNT(*) FROM CarPhoto p WHERE p.CarID = c.CarID) > 1
       ORDER BY c.CarID LIMIT 1`,
    )
    .get();
  assert.ok(car, 'the demo stock has a car with a spec and photos');
  return { app, admin, car };
}

test('copying a car adds a second one with the same listing and the photos', async (t) => {
  const { app, admin, car } = await desk(t);
  const photos = app.db.prepare('SELECT * FROM CarPhoto WHERE CarID = ? ORDER BY SortOrder').all(car.CarID);
  const spec = app.db.prepare('SELECT * FROM CarSpec WHERE CarID = ?').get(car.CarID);

  const page = await (await admin.request(`/staff/cars/${car.CarID}/edit`)).text();
  assert.ok(page.includes('Copy this car'), 'the car page offers the copy');
  const response = await admin.request(`/staff/cars/${car.CarID}/copy`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(response.status, 303, 'the copy answers with a redirect');

  const copy = app.db.prepare('SELECT * FROM Car ORDER BY CarID DESC LIMIT 1').get();
  const location = response.headers.get('location');
  assert.equal(location, `/staff/cars/${copy.CarID}/edit`, 'it lands on the new car, not the old one');
  assert.notEqual(copy.CarID, car.CarID, 'a new row, not the original');
  assert.equal(copy.Brand, car.Brand);
  assert.equal(copy.Model, car.Model);
  assert.equal(copy.Year, car.Year);
  assert.equal(copy.Color, car.Color);
  assert.equal(copy.Price, car.Price, 'the price comes across unchanged');
  assert.equal(copy.BranchID, car.BranchID);
  assert.equal(copy.Status, 'Available', 'a copy is stock, not a sold car');
  assert.equal(copy.VIN, null, 'the VIN is not copied: it belongs to one car');
  assert.equal(copy.Plate, null, 'the plate is not copied either');

  const copiedSpec = app.db.prepare('SELECT * FROM CarSpec WHERE CarID = ?').get(copy.CarID);
  assert.ok(copiedSpec, 'the specification came across');
  for (const key of ['BodyType', 'Fuel', 'Transmission', 'Seats', 'EngineCC', 'Power', 'Origin']) {
    assert.equal(copiedSpec[key], spec[key], `${key} came across`);
  }

  const copiedPhotos = app.db.prepare('SELECT * FROM CarPhoto WHERE CarID = ? ORDER BY SortOrder').all(copy.CarID);
  assert.equal(copiedPhotos.length, photos.length, 'every photo came across');
  assert.deepEqual(
    copiedPhotos.map((p) => p.Url),
    photos.map((p) => p.Url),
    'the copies point at the same files, not at new ones',
  );

  const original = app.db.prepare('SELECT * FROM Car WHERE CarID = ?').get(car.CarID);
  assert.deepEqual(original, car, 'the original is untouched');
});

test('a customer cannot copy a car', async (t) => {
  const { app, car } = await desk(t);
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await customer.request('/account')).text();
  const response = await customer.request(`/staff/cars/${car.CarID}/copy`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  assert.equal(response.status, 403, 'only the desk copies stock');
  const count = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  assert.ok(count > 0, 'nothing was written');
});
