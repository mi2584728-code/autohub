import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * Idea 110: a sort by newest arrival for a returning visitor.
 *
 * Someone who comes back to the showroom wants the cars that arrived while they
 * were away, not the whole catalogue again. The session remembers when the
 * catalogue was last opened, and the sort asks for everything newer than that.
 */

function addCar(app, brand, arrival) {
  const branch = app.db.prepare('SELECT BranchID FROM Branch LIMIT 1').get();
  const info = app.db
    .prepare(
      `INSERT INTO Car (Brand, Model, Year, Color, Price, BranchID, Status, ArrivalDate)
       VALUES (?, 'Test', 2025, 'White', 500000, ?, 'Available', ?)`,
    )
    .run(brand, branch.BranchID, arrival);
  return Number(info.lastInsertRowid);
}

test('a returning visitor sees only what arrived since their last visit', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));

  // First visit: the catalogue is opened, and the session notes when.
  await session.request('/cars');
  // Then a car arrives, stamped after that visit.
  const future = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())} ${pad(future.getHours())}:${pad(future.getMinutes())}`;
  const freshId = addCar(app, 'FreshBrand', stamp);

  const page = await (await session.request('/cars?sort=since-visit')).text();
  assert.match(page, new RegExp(`/cars/${freshId}`), 'the new arrival is listed');
  assert.match(page, /FreshBrand/, 'with its brand');
  // Everything already in stock arrived before the visit, so it is not "new".
  const old = app.db.prepare("SELECT CarID FROM Car WHERE Brand = 'Toyota' LIMIT 1").get();
  if (old) assert.doesNotMatch(page, new RegExp(`href="/cars/${old.CarID}"`), 'and the older stock is not');
});

test('a first visit has nothing to compare with, so it still shows the stock', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const page = await (await session.request('/cars?sort=since-visit')).text();
  assert.match(page, /car-grid/, 'the catalogue still renders');
  assert.match(page, /[0-9,]+ cars? in stock/, 'with the whole stock counted');
});

test('a visit with nothing new says so, instead of blaming the filters', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  await session.request('/cars');
  // Everything in stock arrived before that visit, so nothing is new.
  app.db.prepare("UPDATE Car SET ArrivalDate = '2020-01-01'").run();
  const page = await (await session.request('/cars?sort=since-visit')).text();
  assert.match(page, /Nothing new since your last visit/, 'the message is about the visit, not the filters');
  assert.match(page, /See everything in stock/, 'and offers the whole showroom');
  assert.ok(!page.includes('No cars match these filters'), 'not the filter message');
});

test('the option is offered, in the page language', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const english = await useEnglish(client(app.base));
  const page = await (await english.request('/cars')).text();
  assert.match(page, /<option value="since-visit">New since your last visit<\/option>/, 'the English option is there');

  const arabic = await (await client(app.base).request('/cars')).text();
  assert.match(arabic, /الجديد من آخر زيارة/, 'and the Arabic one');
  assert.ok(!arabic.includes('New since your last visit'), 'with no English left behind');
});
