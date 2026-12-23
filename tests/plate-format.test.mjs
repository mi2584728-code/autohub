import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { checkPlate, formatPlate } from '../src/plate.js';

/**
 * 223: a plate, checked against the shape its country uses. The check normalises
 * before it judges, so the same plate typed with or without spaces, or with
 * Arabic-Indic digits, is accepted and stored one way.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('the Egyptian shape is three letters and four digits, however it is typed', () => {
  for (const typed of ['أ ب ج 1234', 'أبج1234', 'أ ب ج ١٢٣٤', ' أ ب ج 1234 ']) {
    const result = checkPlate(typed, 'EG');
    assert.equal(result.ok, true, `${typed} is accepted`);
    assert.equal(result.plate, 'أ ب ج 1234', `${typed} is stored one way`);
  }
});

test('a plate that does not fit is refused with a sentence a person can act on', () => {
  for (const bad of ['أ ب ج 123', 'AB 1234', 'أ ب ج 12345', '1234 أ ب ج']) {
    const result = checkPlate(bad, 'EG');
    assert.equal(result.ok, false, `${bad} is refused`);
    assert.match(result.reason, /three Arabic letters and four digits/, 'the reason says the shape');
  }
});

test('a country nobody described is not checked at all', () => {
  const result = checkPlate('XYZ 99', 'ZZ');
  assert.equal(result.ok, true, 'an unknown country does not block the desk');
  assert.equal(result.unchecked, true);
});

test('the car form refuses a bad plate and stores a good one the same way', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/cars/new')).text();
  const csrf = csrfOf(page);

  const bad = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, brand: 'Kia', model: 'RioTest223', year: '2025', color: 'White', price: '900000', plate: 'AB 12', branchId: '1' }),
  });
  const badPage = await bad.text();
  assert.match(badPage, /اللوحة المصرية/, 'the form says what an Egyptian plate looks like');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Model = 'RioTest223'").get().n, 0, 'nothing was saved');

  // The form hands back a fresh token, and a reused one is refused.
  const good = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(badPage), brand: 'Kia', model: 'RioTest223', year: '2025', color: 'White', price: '900000', plate: 'غظض9876', branchId: '1' }),
  });
  assert.ok([302, 303, 200].includes(good.status));
  const saved = app.db.prepare("SELECT Plate FROM Car WHERE Model = 'RioTest223' ORDER BY CarID DESC LIMIT 1").get();
  // A plate no seeded car wears: since 506 a plate that is already on a car is
  // refused, and the point of this test is the shape, not the clash.
  assert.equal(saved.Plate, 'غ ظ ض 9876', 'stored in one shape, whatever was typed');
});

test('the same number is judged by the country it belongs to', () => {
  // A Latin-letter plate is not an Egyptian one, and it is a Saudi one.
  assert.equal(checkPlate('ABC 1234', 'EG').ok, false, 'Egypt wants Arabic letters');
  const saudi = checkPlate('ABC 1234', 'SA');
  assert.equal(saudi.ok, true, 'Saudi Arabia accepts the Latin half of the plate');
  assert.equal(saudi.plate, 'ABC 1234', 'and keeps the letters together as a word');
  assert.equal(checkPlate('أ ب ج ١٢٣٤', 'SA').plate, 'أ ب ج 1234', 'the Arabic half too, digits normalised');
  assert.match(checkPlate('ABC 12345', 'SA').reason, /three letters and four digits/, 'the reason names the shape');
});

test('the car form offers both countries and stores the one that was picked', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/cars/new')).text();
  assert.match(page, /name="plateCountry"/, 'the form asks which country the plate is from');
  assert.match(page, /<option value="SA"/, 'and offers Saudi Arabia beside Egypt');

  const posted = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), brand: 'Toyota', model: 'LandCruiser223', year: '2025', color: 'White', price: '4000000', plate: 'abc1234', plateCountry: 'SA', branchId: '1' }),
  });
  assert.ok([302, 303, 200].includes(posted.status));
  const saved = app.db.prepare("SELECT Plate, PlateCountry FROM Car WHERE Model = 'LandCruiser223' ORDER BY CarID DESC LIMIT 1").get();
  assert.equal(saved.Plate, 'ABC 1234', 'the Latin plate is stored one way');
  assert.equal(saved.PlateCountry, 'SA', 'and the country it was checked against is kept');

  // A Saudi number is refused when the form says Egypt, so the pick is doing the work.
  const edit = await (await admin.request(`/staff/cars/${app.db.prepare("SELECT CarID FROM Car WHERE Model = 'LandCruiser223'").get().CarID}/edit`)).text();
  const refused = await admin.request('/staff/cars/' + app.db.prepare("SELECT CarID FROM Car WHERE Model = 'LandCruiser223'").get().CarID, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(edit), brand: 'Toyota', model: 'LandCruiser223', year: '2025', color: 'White', price: '4000000', plate: 'ABC 1234', plateCountry: 'EG', branchId: '1' }),
  });
  assert.match(await refused.text(), /اللوحة المصرية/, 'Egypt refuses the Latin plate');
});

test('a car can be found by the plate that was just saved', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const plate = app.db.prepare('SELECT CarID, Plate FROM Car WHERE Plate IS NOT NULL LIMIT 1').get();
  const html = await (await admin.request(`/staff/cars?q=${encodeURIComponent(plate.Plate.replace(/\s+/g, ''))}`)).text();
  assert.ok(html.includes(`/staff/cars/${plate.CarID}/edit`), 'the search finds it without the spaces');
  assert.equal(formatPlate(plate.Plate), plate.Plate, 'and what is stored is already in the stored shape');
});
