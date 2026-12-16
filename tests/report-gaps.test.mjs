import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp } from './helpers.mjs';

const require = createRequire(import.meta.url);
const reports = require('../src/reports');

/**
 * 243 and 244: the two reports that list what is missing rather than what
 * happened - cars with no photo, and cars with no price.
 *
 * Each test adds the gap it is looking for, because the seed has neither.
 */

function addCar(app, { brand, price, status = 'Available' }) {
  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  const info = app.db
    .prepare('INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES (?, \'Test\', 2024, \'Grey\', ?, ?, ?)')
    .run(brand, price, status, branch.id);
  return Number(info.lastInsertRowid);
}

const carsIn = (report) => report.rows.map((row) => row[1]);

test('a car with no photo is listed and one with a photo is not', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const without = addCar(app, { brand: 'Photoless', price: 500000 });
  // An old arrival puts it at the top of a list that only holds the 500 longest waits.
  app.db.prepare('INSERT INTO CarIntake (CarID, ArrivedAt, Cost) VALUES (?, ?, 400000)').run(without, '2020-01-01 09:00');
  const withPhoto = addCar(app, { brand: 'Photograph', price: 500000 });
  app.db
    .prepare("INSERT INTO CarPhoto (CarID, Url, FileName, UploadedAt) VALUES (?, '/uploads/x.jpg', 'x.jpg', '2026-12-01 10:00')")
    .run(withPhoto);

  const listed = carsIn(reports.getReport(app.db, 'nophoto'));
  assert.ok(listed.some((car) => car.includes('Photoless')), 'the car with no photo is on the list');
  assert.ok(!listed.some((car) => car.includes('Photograph')), 'the car with a photo is not');
  assert.ok(without > 0);
});

test('a sold car is not on the missing-photo list', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  addCar(app, { brand: 'Soldphotoless', price: 500000, status: 'Sold' });
  const listed = carsIn(reports.getReport(app.db, 'nophoto'));
  assert.ok(!listed.some((car) => car.includes('Soldphotoless')), 'work to do, not history');
});

test('a car with a zero price is listed and a priced car is not', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  addCar(app, { brand: 'Priceless', price: 0 });
  addCar(app, { brand: 'Pricedfine', price: 900000 });

  const listed = carsIn(reports.getReport(app.db, 'noprice'));
  assert.ok(listed.some((car) => car.includes('Priceless')), 'the unpriced car is on the list');
  assert.ok(!listed.some((car) => car.includes('Pricedfine')), 'and the priced one is not');
});
