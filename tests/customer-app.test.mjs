/**
 * 442: a customer-facing page that is a client of the public API.
 *
 * The catalogue pages are drawn on the server, so they prove nothing about
 * whether the API is enough on its own. /app is a shell: the server sends the
 * markup and the script, and every car arrives from GET /api/cars in the browser.
 *
 * The test checks exactly that separation - the shell carries no car, the two
 * endpoints it calls answer with the fields it reads - rather than trusting the
 * page to look right.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, root } from './helpers.mjs';
import fs from 'node:fs';

test('442: the app page is a shell, with no car drawn on the server', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const first = app.db.prepare("SELECT Brand, Model FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT 1").get();
  assert.ok(first, 'the demo has a car for sale');

  const response = await fetch(`${app.base}/app`);
  assert.equal(response.status, 200, 'the page is public, like the catalogue');
  const html = await response.text();

  assert.match(html, /id="app-cars"/, 'the shell has somewhere to put the cars');
  assert.match(html, /\/api\/cars\?/, 'and it calls the cars endpoint');
  assert.match(html, /\/api\/branches/, 'and the branches endpoint');
  assert.ok(!html.includes(`${first.Brand} ${first.Model}`), 'no car was sent inside the page');
});

test('442: the endpoints the page calls answer with the fields it reads', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const cars = await (await fetch(`${app.base}/api/cars?status=Available&limit=12&offset=0`)).json();
  assert.ok(Array.isArray(cars.cars) && cars.cars.length > 0, 'the cars endpoint returns a list');
  assert.ok(typeof cars.total === 'number', 'with a total, which is what "showing 12 of N" reads');
  for (const field of ['id', 'brand', 'model', 'year', 'colour', 'price', 'branch']) {
    assert.ok(field in cars.cars[0], `a car carries ${field}, which the card prints`);
  }

  const branches = await (await fetch(`${app.base}/api/branches`)).json();
  assert.ok(Array.isArray(branches.branches) && branches.branches.length > 0);
  assert.ok('id' in branches.branches[0] && 'name' in branches.branches[0], 'a branch has an id and a name');

  // The filter sends the id, because that is what the API filters on.
  const html = await (await fetch(`${app.base}/app`)).text();
  assert.match(html, /option\.value = branch\.id;/, 'the branch picker sends the id');
});

test('442: the same cars come back whatever the page asks for', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branch = app.db.prepare('SELECT BranchID AS id, Name AS name FROM Branch ORDER BY BranchID LIMIT 1').get();
  const data = await (await fetch(`${app.base}/api/cars?status=Available&branch=${branch.id}&limit=100`)).json();
  const fromDb = app.db
    .prepare("SELECT COUNT(*) AS n FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL AND BranchID = ?")
    .get(branch.id).n;
  assert.equal(data.total, fromDb, 'the API counts the same cars the database holds for that branch');
  assert.ok(data.cars.every((car) => car.branch === branch.name), 'and every car is from the branch asked for');
});
