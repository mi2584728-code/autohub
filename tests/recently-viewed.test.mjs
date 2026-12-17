import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client } from './helpers.mjs';

/**
 * 466: the strip at the foot of a car page.
 *
 * The trail lives in the session, so it is the visitor's own: two visitors do
 * not see each other's cars, the current car is never in its own strip, and the
 * first car anyone opens has no strip at all.
 */

const carIds = (app, n) =>
  app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT ?").all(n).map((r) => r.CarID);

test('the second car you open shows the first, and not itself', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const [first, second] = carIds(app, 2);
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  const one = await (await browser.request(`/cars/${first}`)).text();
  assert.doesNotMatch(one, /id="recently-viewed"/, 'the first car has nothing behind it');

  const two = await (await browser.request(`/cars/${second}`)).text();
  assert.match(two, /id="recently-viewed"/, 'the second car shows the trail');
  assert.match(two, new RegExp(`href="/cars/${first}"`), 'and the first car is in it');
  const strip = two.slice(two.indexOf('id="recently-viewed"'));
  assert.doesNotMatch(strip.slice(0, strip.indexOf('</section>')), new RegExp(`href="/cars/${second}"`), 'the car you are on is not in its own strip');
});

test('another visitor does not see your trail', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const [first, second] = carIds(app, 2);

  const mine = client(app.base);
  await mine.request('/language?lang=en&next=%2F');
  await mine.request(`/cars/${first}`);

  const theirs = client(app.base);
  await theirs.request('/language?lang=en&next=%2F');
  const page = await (await theirs.request(`/cars/${second}`)).text();
  assert.doesNotMatch(page, /id="recently-viewed"/, 'a fresh session starts with an empty trail');
});

test('a car that has since sold drops out of the strip', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const [first, second] = carIds(app, 2);
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');
  await browser.request(`/cars/${first}`);
  app.db.prepare("UPDATE Car SET Status = 'Sold' WHERE CarID = ?").run(first);
  const page = await (await browser.request(`/cars/${second}`)).text();
  assert.doesNotMatch(page, /id="recently-viewed"/, 'a sold car is not offered again');
});
