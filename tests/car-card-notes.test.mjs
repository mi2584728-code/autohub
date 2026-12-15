import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client, useEnglish } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { translateText } = require('../src/i18n.js');

/**
 * Two notes a car card can carry (ideas 129 and 130).
 *
 * The card is where a buyer decides whether to open a car at all, and two facts
 * change that decision: whether it has been through the workshop, and whether it
 * came from another branch (which explains its mileage and its price against the
 * branch it is sitting in).
 */

/** The one card for a car, cut out of the catalogue page. */
function cardFor(html, carId) {
  const cards = html.split('<article class="car-card">').slice(1);
  return cards.find((card) => card.includes(`href="/cars/${carId}"`)) || '';
}

/** The catalogue, narrowed by a model name so the car is on the first page. */
async function catalogueOf(session, app, car) {
  const response = await session.request(`/cars?q=${encodeURIComponent(car.Model)}`);
  assert.equal(response.status, 200);
  return response.text();
}

test('a car with service history says so on its card', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare("SELECT CarID, Model FROM Car WHERE DeletedAt IS NULL AND Status = 'Available' ORDER BY CarID DESC LIMIT 1")
    .get();
  // The seed keeps its visits on cars that have already been sold, so record one
  // here: the card has to say it for a car that is still on the shelf.
  const customer = app.db.prepare('SELECT CustomerID FROM Customer LIMIT 1').get();
  app.db
    .prepare("INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, '2026-12-01', 'Oil change', 1500)")
    .run(car.CarID, customer.CustomerID);

  const html = await catalogueOf(client(app.base), app, car);
  const card = cardFor(html, car.CarID);
  assert.ok(card, 'the car is on the page');
  assert.match(card, /سجل الصيانة/, 'the card says the car has a service history');
});

test('a car that came from another branch says where it came from', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare(
      `SELECT c.CarID, c.Model FROM Car c
       WHERE c.DeletedAt IS NULL AND c.Status = 'Available'
       AND EXISTS (SELECT 1 FROM CarTransfer t WHERE t.CarID = c.CarID) LIMIT 1`,
    )
    .get();
  assert.ok(car, 'the seed records a transfer');
  const from = app.db
    .prepare('SELECT b.Name FROM CarTransfer t JOIN Branch b ON b.BranchID = t.FromBranchID WHERE t.CarID = ? ORDER BY t.At DESC LIMIT 1')
    .get(car.CarID).Name;
  const html = await catalogueOf(client(app.base), app, car);
  const card = cardFor(html, car.CarID);
  assert.match(card, /من/, 'the note reads in Arabic');
  assert.ok(card.includes(translateText(from)), `the note names the branch it came from (${from})`);
});

test('a car with neither says neither', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare(
      `SELECT c.CarID, c.Model FROM Car c
       WHERE c.DeletedAt IS NULL AND c.Status = 'Available'
       AND NOT EXISTS (SELECT 1 FROM Maintenance m WHERE m.CarID = c.CarID)
       AND NOT EXISTS (SELECT 1 FROM CarTransfer t WHERE t.CarID = c.CarID) LIMIT 1`,
    )
    .get();
  const html = await catalogueOf(client(app.base), app, car);
  const card = cardFor(html, car.CarID);
  assert.ok(card, 'the car is on the page');
  assert.doesNotMatch(card, /car-card-note/, 'and carries no note chip at all');
});

test('the English card says it in English', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare("SELECT CarID, Model FROM Car WHERE DeletedAt IS NULL AND Status = 'Available' ORDER BY CarID DESC LIMIT 1")
    .get();
  const customer = app.db.prepare('SELECT CustomerID FROM Customer LIMIT 1').get();
  app.db
    .prepare("INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, '2026-12-01', 'Oil change', 1500)")
    .run(car.CarID, customer.CustomerID);
  const session = await useEnglish(client(app.base));
  const card = cardFor(await catalogueOf(session, app, car), car.CarID);
  assert.match(card, /class="car-card-note"/, 'the note is a card chip');
  assert.match(card, /Service history/, 'and it is written in the page\'s language');
});
