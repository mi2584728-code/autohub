import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startApp, client, login, ACCOUNTS, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { CAR_STATUSES, PUBLIC_STATUSES } = require('../src/statuses.js');

/**
 * Ideas 66 and 70: the car statuses are written once, and the API and the pages
 * agree about them.
 *
 * Before this, the list lived in three files and the API accepted any string at
 * all - a client asking for "available" (lowercase) got an empty list and no
 * hint why. Now the pages offer one list, the API accepts that list, and both
 * are checked against the module that holds it.
 */

test('the page and the API offer the same statuses', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fcars');

  const html = await (await browser.request('/cars')).text();
  const select = /<select[^>]*name="status"[\s\S]*?<\/select>/.exec(html);
  assert.ok(select, 'the catalogue must have a status filter');
  const offered = [...select[0].matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
  // Idea 97: a customer browses stock, so the catalogue offers the public list.
  // The API below is a staff surface and keeps accepting every status.
  assert.deepEqual(offered, [...PUBLIC_STATUSES, 'All'], 'the filter must offer the customer list plus All');
  assert.deepEqual(CAR_STATUSES.filter((status) => !PUBLIC_STATUSES.includes(status)), ['Sold'],
    'Sold is the one status a customer must not browse');

  const api = await (await browser.request('/api')).json();
  const cars = api.endpoints.find((row) => row.path === '/api/cars');
  assert.ok(cars, 'the API must document /api/cars');
  for (const status of CAR_STATUSES) {
    assert.ok(cars.description.includes(status), `the API docs must name ${status}`);
  }
});

test('the API accepts every status and refuses the ones that do not exist', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  for (const status of [...CAR_STATUSES, 'all']) {
    const response = await browser.request(`/api/cars?status=${encodeURIComponent(status)}&limit=5`);
    assert.equal(response.status, 200, `status=${status} answered ${response.status}`);
    const body = await response.json();
    if (status !== 'all') {
      assert.ok(body.cars.length > 0, `status=${status} returned nothing`);
      for (const car of body.cars) assert.equal(car.status, status, 'the filter must be exact');
    }
  }

  for (const wrong of ['available', 'Available ', 'Any', 'deleted']) {
    const response = await browser.request(`/api/cars?status=${encodeURIComponent(wrong)}`);
    assert.equal(response.status, 400, `status=${wrong} should be refused, got ${response.status}`);
    const body = await response.json();
    assert.match(body.message, /Available/, 'the error must name the allowed values');
  }
});

test('no route re-declares the list', async () => {
  const files = fs.readdirSync(`${root}/src/routes`).filter((name) => name.endsWith('.js'));
  for (const name of files) {
    const text = fs.readFileSync(`${root}/src/routes/${name}`, 'utf8');
    assert.doesNotMatch(
      text,
      /\[[^\]]*'Available'[^\]]*'Reserved'[^\]]*'Sold'[^\]]*\]/,
      `${name} still writes the status list out by hand`,
    );
  }
});

test('the staff console and the catalogue agree as well', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  await session.request('/language?lang=en&next=%2Fstaff%2Fcars');

  const html = await (await session.request('/staff/cars')).text();
  const select = /<select[^>]*name="status"[\s\S]*?<\/select>/.exec(html);
  assert.ok(select, 'the console must have a status filter');
  const offered = [...select[0].matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]).filter(Boolean);
  assert.deepEqual(offered, CAR_STATUSES, 'the console filter must offer the shared list');
});
