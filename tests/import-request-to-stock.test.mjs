import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 515: an import request the shop ordered becomes a car.
 *
 * A customer asks the shop to import a model, the desk quotes it, the shop
 * orders it - and when it lands the stock list has to hear about it. The ordered
 * request carries a link to the ordinary add-car form with the make, model and
 * year filled in, the same shape as the accepted trade-in (514).
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function importRequest(app, status) {
  const row = app.db
    .prepare(
      `INSERT INTO ImportRequest (CustomerID, Name, Phone, Brand, Model, ModelYear, Budget, Notes, Status, CreatedAt)
       VALUES (NULL, 'Import Buyer', '01000000003', 'Peugeot', '3008', 2025, 1800000, 'Automatic, grey', ?, '2026-12-20 11:00:00')`,
    )
    .run(status);
  return Number(row.lastInsertRowid);
}

test('an ordered import offers the add-car form, filled in from the request', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const ordered = importRequest(app, 'Ordered');
  const quoted = importRequest(app, 'Quoted');

  const list = await (await admin.request('/staff/requests?tab=imports')).text();
  assert.ok(list.includes(`/staff/cars/new?fromImport=${ordered}`), 'the ordered request offers the form');
  assert.ok(!list.includes(`/staff/cars/new?fromImport=${quoted}`), 'a quoted one does not');

  const form = await (await admin.request(`/staff/cars/new?fromImport=${ordered}`)).text();
  assert.match(form, /value="Peugeot"/, 'the make is filled in');
  assert.match(form, /value="3008"/, 'the model too');
  assert.match(form, /value="2025"/, 'and the year the customer asked for');

  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const created = await admin.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(form),
      brand: 'Peugeot',
      model: '3008',
      year: '2025',
      color: 'Grey',
      price: '1750000',
      branchId: '1',
    }),
  });
  assert.equal(created.status, 303, 'the car is created through the ordinary form');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before + 1, 'and it is in the stock list');
});

test('a request with no year still fills the form it knows', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const row = app.db
    .prepare(
      `INSERT INTO ImportRequest (CustomerID, Name, Phone, Brand, Model, ModelYear, Budget, Notes, Status, CreatedAt)
       VALUES (NULL, 'Import Buyer', '01000000004', 'Seat', 'Leon', NULL, NULL, NULL, 'Ordered', '2026-12-20 11:00:00')`,
    )
    .run();
  const form = await (await admin.request(`/staff/cars/new?fromImport=${Number(row.lastInsertRowid)}`)).text();
  assert.match(form, /value="Seat"/, 'the make is filled in');
  assert.match(form, /name="year"[^>]*value=""/, 'and the year is left for the desk');
});
