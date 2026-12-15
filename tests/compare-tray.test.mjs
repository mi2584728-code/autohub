import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * Idea 100: a compare tray that holds three cars.
 *
 * The compare table existed but the only way in was a link that passed ?add=,
 * which the page never read - so "Compare this car" bounced back with "choose at
 * least two cars". The tray keeps up to three cars in the session, follows the
 * reader through the site, and the table opens from it.
 */

function cars(app, howMany = 4) {
  const rows = app.db
    .prepare("SELECT CarID, Brand, Model FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT ?")
    .all(howMany);
  assert.ok(rows.length >= howMany, 'the demo should hold enough cars');
  return rows;
}

function csrfFrom(html) {
  const found = /name="_csrf"\s+value="([^"]+)"/.exec(html);
  assert.ok(found, 'the page carries a CSRF token');
  return found[1];
}

async function addCar(session, carId) {
  const page = await (await session.request(`/cars/${carId}`)).text();
  const token = csrfFrom(page);
  return session.request(`/compare/add/${carId}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: token, next: `/cars/${carId}` }),
  });
}

test('three cars go into the tray, and a fourth is refused rather than dropped', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const list = cars(app, 4);
  const visitor = await useEnglish(client(app.base));

  for (const car of list.slice(0, 3)) {
    const response = await addCar(visitor, car.CarID);
    assert.equal(response.status, 303, 'adding a car redirects back to it');
  }

  const catalogue = await (await visitor.request('/cars')).text();
  assert.match(catalogue, /Comparing 3 of 3/, 'the bar counts what is in the tray');
  for (const car of list.slice(0, 3)) {
    assert.match(catalogue, new RegExp(`${car.Brand} ${car.Model}`), 'each car is named in the bar');
  }

  await addCar(visitor, list[3].CarID);
  const after = await (await visitor.request('/cars')).text();
  assert.match(after, /The compare tray holds 3 cars\. Remove one before adding another\./, 'the fourth is refused with a reason');
  assert.match(after, /Comparing 3 of 3/, 'and the tray still holds the first three');
  assert.doesNotMatch(after, new RegExp(`${list[3].Brand} ${list[3].Model}`), 'the fourth car is not in the bar');
});

test('the compare table opens from the tray, with no ids in the address', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const list = cars(app, 3);
  const visitor = await useEnglish(client(app.base));
  for (const car of list) await addCar(visitor, car.CarID);

  const page = await visitor.request('/compare-cars');
  assert.equal(page.status, 200, 'the table is a page, not a redirect');
  const html = await page.text();
  assert.match(html, /Compare cars/, 'it is the compare table');
  for (const car of list) {
    assert.match(html, new RegExp(`/cars/${car.CarID}`), 'every tray car has a column');
  }
});

test('an ids link fills the tray, and removing one empties its slot', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const list = cars(app, 3);
  const visitor = await useEnglish(client(app.base));

  const linked = await visitor.request(`/compare-cars?ids=${list[0].CarID},${list[1].CarID}`);
  assert.equal(linked.status, 200, 'the old link still works');
  const html = await (await visitor.request('/cars')).text();
  assert.match(html, /Comparing 2 of 3/, 'and it fills the tray, so the bar matches the table');

  const token = csrfFrom(html);
  await visitor.request(`/compare/remove/${list[0].CarID}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: token }),
  });
  const after = await (await visitor.request('/cars')).text();
  assert.match(after, /Comparing 1 of 3/, 'the removed car leaves the tray');
});

test('the tray bar speaks the page language', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const list = cars(app, 2);
  const visitor = client(app.base);
  for (const car of list) await addCar(visitor, car.CarID);

  const arabic = await (await visitor.request('/cars')).text();
  assert.match(arabic, /بمقارنة ٢ من ٣/, 'the count is Arabic');
  assert.doesNotMatch(arabic, /Comparing 2 of 3/, 'with no English left behind');
  assert.match(arabic, /قارن بينهم/, 'and so is the button');
});

test('the compare page itself speaks Arabic, not just the tray', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const list = cars(app, 2);
  const visitor = client(app.base);
  const page = await (await visitor.request(`/compare-cars?ids=${list[0].CarID},${list[1].CarID}`)).text();
  for (const english of ['Compare cars', 'Side by side, the facts that decide it.', 'Back to all cars', 'Estimated monthly, 5 years']) {
    assert.ok(!page.includes(english), `no English left: ${english}`);
  }
  assert.match(page, /قارن بين السيارات/, 'the heading is Arabic');
});
