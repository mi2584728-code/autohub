import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 514: an accepted trade-in becomes a car.
 *
 * A customer offers their car, the desk values it, the shop accepts it - and the
 * stock list never heard about it. The accepted valuation now carries a link to
 * the ordinary add-car form with the make, model, year and mileage filled in, so
 * the desk adds the colour and the asking price and the same checks run.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function valuation(app, status) {
  const row = app.db
    .prepare(
      `INSERT INTO TradeIn (CustomerID, Name, Phone, Brand, Model, ModelYear, Mileage, Condition, OfferLow, OfferHigh, Status, CreatedAt)
       VALUES (NULL, 'Trade Seller', '01000000002', 'Fiat', 'Tipo', 2019, 88000, 'Good', 420000, 470000, ?, '2026-12-21 10:00:00')`,
    )
    .run(status);
  return Number(row.lastInsertRowid);
}

test('an accepted valuation offers the add-car form, and it comes filled in', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const accepted = valuation(app, 'Accepted');
  const estimated = valuation(app, 'Estimated');

  const list = await (await admin.request('/staff/requests?tab=tradeins')).text();
  assert.ok(list.includes(`/staff/cars/new?fromTradeIn=${accepted}`), 'the accepted valuation offers the form');
  assert.ok(!list.includes(`/staff/cars/new?fromTradeIn=${estimated}`), 'a valuation nobody accepted does not');

  const form = await (await admin.request(`/staff/cars/new?fromTradeIn=${accepted}`)).text();
  assert.match(form, /value="Fiat"/, 'the make is filled in');
  assert.match(form, /value="Tipo"/, 'the model too');
  assert.match(form, /value="2019"/, 'and the year');
  assert.match(form, /value="88000"/, 'and the mileage the owner reported');

  // The ordinary form still does the creating, and still checks what it always did.
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const created = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(form),
      brand: 'Fiat',
      model: 'Tipo',
      year: '2019',
      color: 'Grey',
      price: '560000',
      branchId: '1',
      mileage: '88000',
    }),
  });
  assert.equal(created.status, 303, 'the car is created');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before + 1, 'and it is in the stock list');
  const car = app.db.prepare("SELECT * FROM Car WHERE Brand = 'Fiat' AND Model = 'Tipo' ORDER BY CarID DESC LIMIT 1").get();
  assert.equal(car.Mileage, 88000, 'the mileage came across');
  assert.equal(car.Price, 560000, 'and the asking price is the one the desk typed');
});

test('a missing valuation falls back to an empty form', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const form = await (await admin.request('/staff/cars/new?fromTradeIn=999999')).text();
  assert.ok(form.includes('name="brand"'), 'the form still renders');
  assert.match(form, /name="brand"[^>]*value=""/, 'with an empty make');
});
