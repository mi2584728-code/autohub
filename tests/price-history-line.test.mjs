import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client } from './helpers.mjs';

/**
 * Idea 91: a price history line on the car page.
 *
 * The showroom changes prices, and the customer standing on the car page is the
 * one who cares: "it was 1,250,000, it is 1,199,000 now" is the whole point.
 * The page already carried the rows; these tests hold the behaviour, because a
 * block that only renders when a car happens to have history is easy to break
 * and never notice.
 */

test('a car whose price changed shows the old price and the new one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const car = app.db.prepare('SELECT CarID, Price FROM Car WHERE Status = ? LIMIT 1').get('Available');
  app.db.prepare('INSERT INTO CarPriceHistory (CarID, OldPrice, NewPrice, Reason, ChangedBy, ChangedAt) VALUES (?, ?, ?, ?, ?, ?)')
    .run(car.CarID, Number(car.Price) + 50000, Number(car.Price), 'Test drop', 1, '2026-12-10 10:00');

  const browser = client(app.base);
  await browser.request('/language?lang=en&next=/cars');
  const body = await (await browser.request(`/cars/${car.CarID}`)).text();

  assert.match(body, /price-was/, 'the old price should be marked up as the old one');
  assert.match(body, /Price history/, 'and labelled');
  assert.match(body, /Test drop|price-now/, 'with the new price next to it');
});

test('a car that never changed price says nothing about price history', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE CarID NOT IN (SELECT CarID FROM CarPriceHistory) LIMIT 1').get();

  const browser = client(app.base);
  await browser.request('/language?lang=en&next=/cars');
  const body = await (await browser.request(`/cars/${car.CarID}`)).text();
  assert.doesNotMatch(body, /Price history/, 'a car with no history should not carry the label');
  assert.doesNotMatch(body, /price-was/, 'and no old price');
});
