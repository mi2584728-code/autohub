import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * Idea 96: a mileage field that refuses letters.
 *
 * Mileage is a number of kilometres, and the trade-in form is where a visitor
 * types it by hand. The field must refuse "12,000 km" and "about 80k" with a
 * message rather than storing a number it guessed, and it must accept a plain
 * figure.
 */

const body = (fields) =>
  new URLSearchParams({
    name: 'Mileage Test', phone: '01000000000', brand: 'Toyota', model: 'Corolla',
    modelYear: '2020', condition: 'Good', ...fields,
  });

async function postTradeIn(session, fields) {
  const page = await session.request('/trade-in');
  const token = /name="_csrf"\s+value="([^"]+)"/.exec(await page.text())[1];
  return session.request('/trade-in', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: token, ...Object.fromEntries(body(fields)) }),
  });
}

test('letters in the mileage are refused, and nothing is saved', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const before = app.db.prepare("SELECT COUNT(*) AS n FROM TradeIn WHERE Name = 'Mileage Test'").get().n;

  for (const bad of ['12,000 km', 'about 80k', 'eighty thousand']) {
    const response = await postTradeIn(session, { mileage: bad });
    assert.equal(response.status, 200, `"${bad}" should come back as the form`);
    const html = await response.text();
    assert.match(html, /Mileage must be a whole number/, `no message for "${bad}"`);
  }

  // A negative figure is a number, so it gets the range message instead.
  const negative = await postTradeIn(session, { mileage: '-500' });
  assert.equal(negative.status, 200);
  assert.match(await negative.text(), /Mileage must be 0 or more/, 'a negative figure needs the range message');

  const after = app.db.prepare("SELECT COUNT(*) AS n FROM TradeIn WHERE Name = 'Mileage Test'").get().n;
  assert.equal(after, before, 'nothing should have been saved');
});

test('a plain number is accepted and stored', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));

  // A valuation answers with the offer on the same page rather than a redirect,
  // so the proof it worked is the row and the offer, not the status.
  const response = await postTradeIn(session, { mileage: '84000' });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /EGP/, 'the answer should carry a valuation in pounds');
  const saved = app.db.prepare("SELECT Mileage FROM TradeIn WHERE Name = 'Mileage Test'").get();
  assert.ok(saved, 'the valuation should be stored');
  assert.equal(saved.Mileage, 84000);
});
