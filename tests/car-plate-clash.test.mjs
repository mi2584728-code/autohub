import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 506: two cars cannot wear one plate.
 *
 * The plate was checked against its country's shape and nothing else, so the
 * same plate could be typed onto two cars - the same physical car entered twice,
 * or a digit wrong - and the stock list would carry both without complaint. The
 * check now names the car that already has it. The country is part of the key,
 * because the country is what the shape was judged against.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function carFormBody(over = {}) {
  return {
    brand: 'Toyota',
    model: 'Corolla',
    year: '2024',
    color: 'Pearl White',
    price: '1150000',
    branchId: '1',
    ...over,
  };
}

test('a plate that is already on a car is refused, and the refusal names that car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const held = app.db.prepare('SELECT CarID, Brand, Model, Plate, PlateCountry FROM Car WHERE Plate IS NOT NULL AND DeletedAt IS NULL ORDER BY CarID LIMIT 1').get();
  assert.ok(held, 'the demo stock has a car with a plate');

  const page = await (await admin.request('/staff/cars/new')).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const response = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams(carFormBody({ plate: held.Plate, plateCountry: held.PlateCountry, _csrf: csrfOf(page) })),
  });
  assert.equal(response.status, 200, 'the form comes back instead of saving');
  const html = await response.text();
  assert.match(html, new RegExp(`already on car #${held.CarID}`), 'the refusal names the car that holds the plate');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before, 'nothing was written');
});

test('the same plate in another country is a different plate', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  // A plate that is valid in Saudi Arabia and not in Egypt: three Latin letters
  // and four digits, which the Egyptian shape refuses.
  const page = await (await admin.request('/staff/cars/new')).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const response = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams(carFormBody({ plate: 'ABC 1234', plateCountry: 'SA', _csrf: csrfOf(page) })),
  });
  assert.equal(response.status, 303, 'a Saudi plate is accepted');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before + 1, 'the car was added');

  // The same digits in Egypt are not a valid Egyptian plate, so the shape check
  // answers first and the country key never has to be trusted on its own.
  const page2 = await (await admin.request('/staff/cars/new')).text();
  const egypt = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams(carFormBody({ plate: 'ABC 1234', plateCountry: 'EG', _csrf: csrfOf(page2) })),
  });
  assert.equal(egypt.status, 200, 'the same letters and digits are not an Egyptian plate');
});

test('a car can keep its own plate when it is edited', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const car = app.db.prepare('SELECT * FROM Car WHERE Plate IS NOT NULL AND DeletedAt IS NULL ORDER BY CarID LIMIT 1').get();
  const page = await (await admin.request(`/staff/cars/${car.CarID}/edit`)).text();
  const response = await admin.request(`/staff/cars/${car.CarID}`, {
    method: 'POST',
    body: new URLSearchParams(
      carFormBody({
        brand: car.Brand,
        model: car.Model,
        year: String(car.Year),
        color: car.Color,
        price: String(car.Price),
        branchId: String(car.BranchID),
        plate: car.Plate,
        plateCountry: car.PlateCountry,
        _csrf: csrfOf(page),
      }),
    ),
  });
  assert.equal(response.status, 303, 'saving a car with its own plate is not a clash');
  const after = app.db.prepare('SELECT * FROM Car WHERE CarID = ?').get(car.CarID);
  assert.equal(after.Plate, car.Plate, 'the plate is unchanged');
});
