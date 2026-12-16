import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, apiToken, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 313: the API and the pages read a car's status the same way.
 *
 * The status is stored once, so the two surfaces cannot disagree about the word
 * - but they can disagree about what it means: the catalogue hides a sold car,
 * the API lists it, and neither will take a booking for one. This holds both
 * sides to the same rule for every status the schema allows.
 */

const STATUSES = ['Available', 'Reserved', 'Sold', 'In Maintenance'];

test('a car carries the same status in the API and on its page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const shop = await useEnglish(client(app.base));

  for (const status of STATUSES) {
    const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? AND DeletedAt IS NULL LIMIT 1').get(status);
    if (!car) continue;
    const api = await (await fetch(`${app.base}/api/cars/${car.CarID}`)).json();
    assert.equal(api.car.status, status, `the API calls car ${car.CarID} ${status}`);
    const page = await (await shop.request(`/cars/${car.CarID}`)).text();
    assert.ok(page.includes(status), `the page calls car ${car.CarID} ${status} too`);
  }
});

test('both surfaces hide a sold car from the catalogue and refuse its booking', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sold = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Sold' AND DeletedAt IS NULL LIMIT 1").get();
  assert.ok(sold, 'the demo has a sold car');

  const shop = await useEnglish(client(app.base));
  const catalogue = await (await shop.request('/cars')).text();
  assert.ok(!catalogue.includes(`/cars/${sold.CarID}"`), 'the catalogue does not offer it');

  const api = await (await fetch(`${app.base}/api/cars?limit=100`)).json();
  const listed = (api.cars || []).some((car) => car.id === sold.CarID);
  assert.ok(listed, 'the API still lists it, as its docs say');

  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const booking = await fetch(`${app.base}/api/test-drives`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${customer}` },
    body: JSON.stringify({ carId: sold.CarID, date: '2027-01-04T10:00' }),
  });
  assert.equal(booking.status, 409, 'and neither will book it');
});
