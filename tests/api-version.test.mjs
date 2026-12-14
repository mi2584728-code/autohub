import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { startApp, apiToken, ACCOUNTS, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { API_VERSION } = require('../src/api-version');

/**
 * Idea 68: every answer says which version of the API produced it.
 *
 * The point is that a client can pin a version and compare before it trusts a
 * shape. So the field has to be on every reply - the list, one record, a
 * created record, and each way of failing - and the value has to come from one
 * place, or two endpoints will eventually disagree.
 */

test('every kind of answer carries the API version', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const auth = { authorization: `Bearer ${admin}` };
  const json = { 'content-type': 'application/json' };

  const cars = await (await fetch(`${app.base}/api/cars?limit=1`)).json();
  const carId = cars.cars[0].id;

  const cases = [
    ['the index', '/api', {}, 200],
    ['a list', '/api/cars?limit=1', {}, 200],
    ['one record', `/api/cars/${carId}`, {}, 200],
    ['branches', '/api/branches', {}, 200],
    ['a missing record', '/api/cars/99999999', {}, 404],
    ['a refused write', '/api/cars', { method: 'POST', headers: { ...json, ...auth }, body: '{}' }, 400],
    ['a missing token', '/api/sales', {}, 401],
    ['the wrong role', '/api/sales', { headers: { authorization: `Bearer ${customer}` } }, 403],
  ];

  for (const [name, pathname, options, expected] of cases) {
    const response = await fetch(`${app.base}${pathname}`, options);
    assert.equal(response.status, expected, `${name} answered ${response.status}`);
    const body = await response.json();
    assert.equal(body.apiVersion, API_VERSION, `${name} carries no apiVersion`);
  }
});

test('a created record carries the version too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branches = await (await fetch(`${app.base}/api/branches`)).json();

  const response = await fetch(`${app.base}/api/cars`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${admin}` },
    body: JSON.stringify({ brand: 'Version', model: 'Check', year: 2026, colour: 'Grey', price: 400000, branchId: branches.branches[0].id }),
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.apiVersion, API_VERSION);
  assert.ok(body.car.id, 'the record still comes back');
});

test('the version is written in one file only', async () => {
  const source = fs.readFileSync(nodePath.join(root, 'src', 'routes', 'api.js'), 'utf8');
  assert.doesNotMatch(source, /['"]1\.0['"]/, 'the version literal is back in a route');
  assert.match(source, /require\('\.\.\/api-version'\)/, 'the route must read the version from its own module');
  assert.match(API_VERSION, /^\d+\.\d+$/, `unexpected version shape: ${API_VERSION}`);
});
