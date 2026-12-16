import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 222: finding a car by the number on its plate. A plate is read out loud and
 * typed with the spaces wherever the reader puts them, so the search compares the
 * plate with its spaces removed on both sides.
 */

function aCar(app) {
  return app.db.prepare('SELECT CarID, Plate FROM Car WHERE Plate IS NOT NULL AND DeletedAt IS NULL LIMIT 1').get();
}

async function search(admin, query) {
  return (await admin.request(`/staff/cars?q=${encodeURIComponent(query)}`)).text();
}

test('every car in the demo has a plate', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const missing = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE Plate IS NULL').get().n;
  assert.equal(Number(missing), 0, 'no car is left without a plate');
});

test('a car is found by its plate, with or without the spaces', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = aCar(app);
  for (const query of [car.Plate, car.Plate.replace(/\s+/g, ''), car.Plate.split(/\s+/).pop()]) {
    const html = await search(admin, query);
    assert.ok(html.includes(`/staff/cars/${car.CarID}/edit`), `found by ${JSON.stringify(query)}`);
  }
});

test('a plate that is not in stock finds nothing, rather than everything', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await search(admin, 'ز ز ز 9999');
  const rows = [...html.matchAll(/href="\/staff\/cars\/(\d+)\/edit"/g)];
  assert.equal(rows.length, 0, 'no car matches a plate nobody has');
});

test('the search box says a plate is welcome', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/cars')).text();
  assert.match(html, /ابحث بالماركة أو الموديل أو رقم اللوحة/, 'the box invites a plate in Arabic');
});
