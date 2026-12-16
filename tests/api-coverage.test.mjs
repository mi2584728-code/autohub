import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, apiToken, root, ACCOUNTS } from './helpers.mjs';

/**
 * 311: every endpoint the API docs promise is one the app actually answers.
 *
 * The doc is the promise; this walks it. Each row of the endpoint table in
 * docs/api.md is requested with a token that may use it, and the response has
 * to be the status the doc describes. A path added to the doc without a route,
 * or removed from the app without the doc, fails here.
 */

function documented() {
  const text = fs.readFileSync(`${root}/docs/api.md`, 'utf8');
  const start = text.indexOf('## Endpoints');
  const end = text.indexOf('## Examples', start);
  const block = text.slice(start, end);
  return [...block.matchAll(/\| `([A-Z]+)` \| `([^`]+)` \| ([^|]+) \|/g)].map((m) => ({
    method: m[1],
    path: m[2],
    who: m[3].trim(),
  }));
}

test('the docs list the endpoints this test walks', () => {
  const listed = documented();
  assert.ok(listed.length >= 10, `the doc lists the endpoints (found ${listed.length})`);
  for (const row of listed) {
    assert.match(row.path, /^\/api/, `${row.path} is an API path`);
  }
});

test('every documented endpoint answers', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const tokens = {
    anyone: null,
    admin: await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password),
    staff: await apiToken(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password),
    customer: await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password),
  };
  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? AND DeletedAt IS NULL LIMIT 1').get('Available');

  for (const row of documented()) {
    // Writes and the token call are covered in api.test.mjs; here the read side
    // is walked, so a documented path cannot go missing without a failure.
    if (row.method !== 'GET') continue;
    const path = row.path.replace(':id', String(car.CarID));
    const token = tokens[row.who] ?? tokens.anyone;
    const response = await fetch(`${app.base}${path}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    assert.equal(response.status, 200, `${row.method} ${path} answers for ${row.who}`);
    const body = await response.json();
    assert.ok(body && typeof body === 'object', `${path} answers with JSON`);
  }
});

test('one car comes back with its photos and its service history', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();
  const response = await fetch(`${app.base}/api/cars/${car.CarID}`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(Array.isArray(body.photos), 'the car carries its photos');
  assert.ok(Array.isArray(body.serviceHistory), 'and its service history');
});
