import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 111: a bulk edit for price and branch.
 *
 * The desk changes a model's price across several cars, or moves a delivery to
 * one showroom, and doing it one form at a time is how a price ends up changed on
 * two cars out of three. Every price change keeps its own history row, and the
 * batch leaves one audit line.
 */

function csrfFrom(html) {
  const found = /name="_csrf"\s+value="([^"]+)"/.exec(html);
  assert.ok(found, 'the page carries a CSRF token');
  return found[1];
}

async function staffPage(app) {
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await session.request('/staff/cars')).text();
  return { session, token: csrfFrom(html), html };
}

function post(session, body) {
  return session.request('/staff/cars/bulk', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
}

test('the list offers a bulk form and a tick box on every car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { html } = await staffPage(app);
  assert.match(html, /id="bulk-form"/, 'the bulk form is on the list');
  assert.match(html, /name="priceMode"/, 'with a price choice');
  assert.match(html, /name="branchId"/, 'and a branch choice');
  assert.match(html, /data-bulk-pick/, 'and a tick box per car');
});

test('setting a price on three cars writes three history rows', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, token } = await staffPage(app);
  const cars = app.db.prepare('SELECT CarID, Price FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 3').all();

  const body = [['_csrf', token], ['priceMode', 'set'], ['priceValue', '777000'], ['branchId', '']];
  for (const car of cars) body.push(['ids', String(car.CarID)]);
  const response = await post(session, body);
  assert.equal(response.status, 303, 'the batch is accepted');

  for (const car of cars) {
    const now = app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID);
    assert.equal(Number(now.Price), 777000, 'the car has the new price');
    const history = app.db
      .prepare('SELECT OldPrice, NewPrice, Reason FROM CarPriceHistory WHERE CarID = ? ORDER BY PriceHistoryID DESC LIMIT 1')
      .get(car.CarID);
    assert.ok(history, 'and a history row');
    assert.equal(Number(history.NewPrice), 777000);
    assert.match(history.Reason, /Bulk edit/, 'which says where it came from');
  }
});

test('a percentage change is worked out per car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, token } = await staffPage(app);
  const car = app.db.prepare('SELECT CarID, Price FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 1').get();
  const before = Number(car.Price);

  await post(session, [['_csrf', token], ['priceMode', 'percent'], ['priceValue', '-10'], ['branchId', ''], ['ids', String(car.CarID)]]);
  const after = Number(app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price);
  assert.equal(after, Math.round(before * 0.9), 'ten percent off this car');
});

test('a branch move takes only the ticked cars', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, token } = await staffPage(app);
  const target = app.db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID DESC LIMIT 1').get().BranchID;
  const cars = app.db.prepare('SELECT CarID, BranchID FROM Car WHERE DeletedAt IS NULL AND BranchID != ? LIMIT 2').all(target);
  assert.ok(cars.length === 2, 'the demo has cars elsewhere');
  const untouched = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL AND CarID NOT IN (?, ?) LIMIT 1').get(cars[0].CarID, cars[1].CarID);

  const body = [['_csrf', token], ['priceMode', 'none'], ['priceValue', ''], ['branchId', String(target)]];
  for (const car of cars) body.push(['ids', String(car.CarID)]);
  await post(session, body);

  for (const car of cars) {
    assert.equal(Number(app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(car.CarID).BranchID), target, 'the ticked car moved');
  }
  assert.notEqual(Number(app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(untouched.CarID).BranchID), target, 'the rest stayed');
});

test('nothing ticked, and nothing chosen, both say so and change nothing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, token } = await staffPage(app);
  const car = app.db.prepare('SELECT CarID, Price FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();

  await post(session, [['_csrf', token], ['priceMode', 'set'], ['priceValue', '1'], ['branchId', '']]);
  const page = await (await session.request('/staff/cars')).text();
  assert.match(page, /Pick at least one car first/, 'an empty selection is refused');

  await post(session, [['_csrf', token], ['priceMode', 'none'], ['priceValue', ''], ['branchId', ''], ['ids', String(car.CarID)]]);
  const page2 = await (await session.request('/staff/cars')).text();
  assert.match(page2, /Choose a price change or a branch/, 'and so is an empty instruction');
  assert.equal(Number(app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price), Number(car.Price), 'the price never moved');
});

test('the bulk form is Arabic on the Arabic console', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await session.request('/staff/cars')).text();
  for (const arabic of ['تعديل جماعي', 'سيب الأسعار زي ما هي', 'سيب الفروع زي ما هي', 'طبّق على العربيات المعلّمة']) {
    assert.ok(html.includes(arabic), `the Arabic label is there: ${arabic}`);
  }
  for (const english of ['Bulk edit', 'Leave prices alone', 'Leave branches alone', 'Apply to the ticked cars']) {
    assert.ok(!html.includes(english), `no English left behind: ${english}`);
  }
  // The amount takes a price or a negative percentage, so it is not flipped by RTL.
  assert.match(html, /name="priceValue"[^>]*dir="ltr"|dir="ltr"[^>]*name="priceValue"/, 'the amount field stays left to right');
});
