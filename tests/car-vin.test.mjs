import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 94: a VIN field with a format check.
 *
 * A VIN is exactly 17 characters, letters and digits, and never I, O or Q -
 * a reader confuses them with 1 and 0. The field is optional, because most of
 * the demo stock predates it, but when it is given it has to be right before it
 * reaches the database.
 */

async function postCar(session, fields) {
  const form = await session.request('/staff/cars/new');
  const token = /name="_csrf"\s+value="([^"]+)"/.exec(await form.text())[1];
  const body = new URLSearchParams({ _csrf: token, ...fields });
  return session.request('/staff/cars', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  });
}

const car = (overrides = {}) => ({
  brand: 'VIN', model: 'Check', year: '2026', color: 'White', price: '500000', branchId: '1', vin: '', ...overrides,
});

test('a VIN that is not 17 clean characters is refused, and nothing is saved', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const before = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Brand = 'VIN'").get().n;

  for (const bad of ['12345', '1HGBH41JXMN10918O', '1HGBH41JXMN1091866', '1HGBH41JXMN10918I']) {
    const response = await postCar(session, car({ vin: bad }));
    assert.equal(response.status, 200, `a bad VIN (${bad}) should come back as the form, not a redirect`);
    const body = await response.text();
    assert.match(body, /17 characters, letters and digits, without I, O or Q/, `no message for ${bad}`);
  }

  const after = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Brand = 'VIN'").get().n;
  assert.equal(after, before, 'no car should have been saved');
});

test('a good VIN is saved in capitals and shown on the car page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const response = await postCar(session, car({ vin: '1hgbh41jxmn109186' }));
  assert.equal(response.status, 303, `a good VIN should redirect back to the stock list, got ${response.status}`);

  const saved = app.db.prepare("SELECT CarID, VIN FROM Car WHERE Brand = 'VIN'").get();
  assert.ok(saved, 'the car should have been created');
  assert.equal(saved.VIN, '1HGBH41JXMN109186', 'the VIN is stored in capitals');

  const page = await (await session.request(`/cars/${saved.CarID}`)).text();
  assert.match(page, /1HGBH41JXMN109186/, 'the car page should show it');
  assert.match(page, /<dt>VIN<\/dt><dd dir="ltr">/, 'and left-to-right, so it does not mirror');
});

test('a VIN that another car already holds is refused, and names that car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const first = await postCar(session, car({ vin: '2T1BURHE0JC043092', model: 'First' }));
  if (first.status !== 303) {
    const body = await first.clone().text();
    assert.fail(`the first car should be saved, got ${first.status}: ${/class="form-error"[^>]*>([^<]*)/.exec(body)?.[1] || body.slice(0, 300)}`);
  }
  const held = app.db.prepare("SELECT CarID FROM Car WHERE Model = 'First'").get().CarID;

  const second = await postCar(session, car({ vin: '2t1burhe0jc043092', model: 'Second' }));
  assert.equal(second.status, 200, 'the second should come back as the form');
  const body = await second.text();
  assert.match(body, new RegExp(`already on car #${held}`), 'the message should name the car that holds it');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Model = 'Second'").get().n, 0, 'and nothing should be saved');
});

test('editing a car keeps its own VIN', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  await postCar(session, car({ vin: '3VWFE21C04M000001', model: 'Keep' }));
  const kept = app.db.prepare("SELECT CarID FROM Car WHERE Model = 'Keep'").get().CarID;

  // Saving the same car again must not report its own VIN as a duplicate.
  const page = await session.request(`/staff/cars/${kept}/edit`);
  const token = /name="_csrf"\s+value="([^"]+)"/.exec(await page.text())[1];
  const response = await session.request(`/staff/cars/${kept}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: token, brand: 'VIN', model: 'Keep', year: '2026', color: 'Black', price: '510000', branchId: '1', vin: '3VWFE21C04M000001' }),
  });
  assert.equal(response.status, 303, 'saving a car with its own VIN should work');
  assert.equal(app.db.prepare('SELECT VIN FROM Car WHERE CarID = ?').get(kept).VIN, '3VWFE21C04M000001');
});

test('a car without a VIN is still a car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const response = await postCar(session, car({ vin: '', model: 'NoVIN' }));
  assert.equal(response.status, 303);
  const saved = app.db.prepare("SELECT VIN FROM Car WHERE Model = 'NoVIN'").get();
  assert.equal(saved.VIN, null, 'the column stays empty rather than holding an empty string');
});
