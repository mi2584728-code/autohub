/**
 * 451: the digest, as a page.
 *
 * A digest is normally an email sent once a day. The demo sends no mail, so this
 * is the page such an email would link to: the price drops found for the
 * customer's saved searches, grouped by the day they were recorded, newest day
 * first. The test checks the grouping against rows it wrote itself, that the day
 * says how many drops it holds, and that a customer with no drops gets the empty
 * state rather than an empty table.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/** The customer's own saved search, or one made for them. */
function searchFor(app, customerId) {
  const found = app.db.prepare('SELECT SearchID FROM SavedSearch WHERE CustomerID = ? ORDER BY SearchID LIMIT 1').get(customerId);
  if (found) return found.SearchID;
  const created = app.db
    .prepare('INSERT INTO SavedSearch (CustomerID, Brand, Model, BodyType, MaxPrice, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(customerId, 'Toyota', null, null, null, 'Active', '2026-12-01 09:00:00');
  return Number(created.lastInsertRowid);
}

function addHit(app, searchId, carId, oldPrice, newPrice, at) {
  app.db
    .prepare('INSERT INTO SavedSearchHit (SearchID, CarID, OldPrice, NewPrice, CreatedAt) VALUES (?, ?, ?, ?, ?)')
    .run(searchId, carId, oldPrice, newPrice, at);
}

test('451: the digest groups the drops by the day they were recorded', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const customer = db.prepare("SELECT CustomerID FROM Customer WHERE Email = 'customer@autohub.eg'").get();
  const searchId = searchFor(app, customer.CustomerID);
  db.prepare('DELETE FROM SavedSearchHit WHERE SearchID = ?').run(searchId);

  const cars = db.prepare('SELECT CarID, Brand, Model, Year FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 2').all();
  addHit(app, searchId, cars[0].CarID, 1000000, 900000, '2026-12-16 09:15:00');
  addHit(app, searchId, cars[1].CarID, 2000000, 1950000, '2026-12-15 11:00:00');
  addHit(app, searchId, cars[1].CarID, 2100000, 2000000, '2026-12-15 12:00:00');

  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  await session.request('/language?lang=en&next=%2Faccount%2Fdigest');
  const html = await (await session.request('/account/digest')).text();

  const days = [...html.matchAll(/<div class="card-head"><h2>([^<]+)<\/h2>\s*<span class="muted small">([^<]+)<\/span>/g)].map((m) => ({
    day: m[1],
    said: m[2],
  }));
  assert.equal(days.length, 2, 'one card per day that had a drop');
  assert.match(days[0].day, /16 Dec 2026/, 'newest day first');
  assert.match(days[1].day, /15 Dec 2026/);
  assert.match(days[0].said, /^1 drop, EGP 100,000 off in total$/, 'the day says how many drops and what they came to');
  assert.match(days[1].said, /^2 drops, EGP 150,000 off in total$/, 'and adds the second day up on its own');

  assert.match(html, new RegExp(`${cars[0].Brand} ${cars[0].Model} ${cars[0].Year}`), 'the car is named');
  assert.match(html, /EGP 1,000,000/, 'with the price it was');
  assert.match(html, /EGP 900,000/, 'and the price it became');
  assert.match(html, /nothing is emailed: this page is the digest/, 'and the page says nothing was sent');
});

test('451: a customer with no drops gets an empty state, not an empty table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const customer = db.prepare("SELECT CustomerID FROM Customer WHERE Email = 'customer@autohub.eg'").get();
  db.prepare(
    'DELETE FROM SavedSearchHit WHERE SearchID IN (SELECT SearchID FROM SavedSearch WHERE CustomerID = ?)',
  ).run(customer.CustomerID);

  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  await session.request('/language?lang=en&next=%2Faccount%2Fdigest');
  const html = await (await session.request('/account/digest')).text();
  assert.match(html, /No digest yet/, 'the empty state is the one the rest of the app uses');
  assert.ok(!/<table class="data">/.test(html), 'and there is no empty table under it');
});

test('451: the account page links to the digest, and the digest reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // One drop, so the page carries its note as well as its heading.
  const db = app.db;
  const customer = db.prepare("SELECT CustomerID FROM Customer WHERE Email = 'customer@autohub.eg'").get();
  const searchId = searchFor(app, customer.CustomerID);
  const car = db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 1').get();
  addHit(app, searchId, car.CarID, 1000000, 900000, '2026-12-16 09:15:00');

  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  await session.request('/language?lang=ar&next=%2Faccount');

  const account = await (await session.request('/account')).text();
  assert.match(account, /href="\/account\/digest"[^>]*>آخر ملخص</, 'the saved searches card links to it in Arabic');

  const digest = await (await session.request('/account/digest')).text();
  assert.match(digest, /ملخصك/, 'the page heading is Arabic');
  assert.match(digest, /مفيش إيميل بيتبعت/, 'and so is the note about nothing being emailed');
});
