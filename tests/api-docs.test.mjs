import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, apiToken, ACCOUNTS, root } from './helpers.mjs';

/**
 * Idea 65: every endpoint the docs promise is exercised for real.
 *
 * docs/api.md is the contract a client reads, so this file starts from the
 * table in that file and drives each row against a running app. The first test
 * fails if the docs, the index at GET /api and the coverage below drift apart,
 * so a new endpoint cannot be shipped documented and untested.
 */

const DOC = nodePath.join(root, 'docs', 'api.md');

function documented() {
  const text = fs.readFileSync(DOC, 'utf8');
  const table = text.split('## Endpoints')[1] || '';
  const rows = [...table.matchAll(/^\|\s*`([A-Z]+)`\s*\|\s*`([^`]+)`\s*\|\s*([a-z]+)\s*\|/gm)];
  return rows.map((match) => ({ method: match[1], route: match[2], who: match[3] }));
}

const key = (method, route) => `${method} ${route}`;

test('the docs, the index and the coverage name the same endpoints', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const fromDocs = documented();
  assert.ok(fromDocs.length >= 10, `docs/api.md lists only ${fromDocs.length} endpoints`);

  const index = await (await fetch(`${app.base}/api`)).json();
  const fromIndex = index.endpoints.map((endpoint) => key(endpoint.method, endpoint.path));

  const docKeys = fromDocs.map((row) => key(row.method, row.route)).sort();
  assert.deepEqual(
    fromIndex.slice().sort(),
    docKeys,
    'GET /api and docs/api.md must list the same endpoints',
  );

  // Every documented row must have a real request below it.
  const untested = docKeys.filter((name) => !COVERED[name]);
  assert.deepEqual(untested, [], 'these documented endpoints have no test driving them');
});

/**
 * One real request per documented row, as the role the docs name.
 * Each returns the status it must answer; the runner asserts it, then asserts
 * that no documented path answered 404 or 405 (which would mean the docs name
 * a path the app does not serve).
 */
const COVERED = {
  'GET /api': { who: 'anyone', async run(base) {
    const response = await fetch(`${base}/api`);
    const body = await response.json();
    assert.ok(Array.isArray(body.endpoints));
    return response.status;
  } },

  'POST /api/token': { who: 'anyone', async run(base) {
    const response = await fetch(`${base}/api/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: ACCOUNTS.admin.email, password: ACCOUNTS.admin.password }),
    });
    const body = await response.json();
    assert.match(body.token, /^[a-f0-9]{20,}$/, 'the token must be a long hex string');
    return response.status;
  } },

  'GET /api/cars': { who: 'anyone', async run(base, state) {
    const response = await fetch(`${base}/api/cars?status=Available&limit=3`);
    const body = await response.json();
    assert.equal(body.cars.length, 3);
    assert.ok(body.cars[0].id);
    // The booking test below needs a car that can actually be booked.
    state.carId = body.cars[0].id;
    return response.status;
  } },

  'GET /api/cars/:id': { who: 'anyone', async run(base, state) {
    const response = await fetch(`${base}/api/cars/${state.carId}`);
    const body = await response.json();
    assert.equal(body.car.id, state.carId);
    assert.ok(Array.isArray(body.photos), 'one car comes with its photos');
    assert.ok(Array.isArray(body.serviceHistory), 'and with its service history');
    return response.status;
  } },

  'POST /api/cars': { who: 'admin', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/cars`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens.admin}` },
      body: JSON.stringify({ brand: 'Docs', model: 'Contract', year: 2026, colour: 'White', price: 500000, branchId: state.branchId }),
    });
    const body = await response.json();
    assert.ok(body.car && body.car.id, 'a created car comes back with its id');
    state.createdCarId = body.car.id;
    return response.status;
  } },

  'PUT /api/cars/:id': { who: 'admin', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/cars/${state.createdCarId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens.admin}` },
      body: JSON.stringify({ brand: 'Docs', model: 'Contract', year: 2026, colour: 'Black', price: 510000, branchId: state.branchId }),
    });
    const body = await response.json();
    assert.equal(body.car.colour ?? body.car.color, 'Black');
    return response.status;
  } },

  'DELETE /api/cars/:id': { who: 'admin', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/cars/${state.createdCarId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${tokens.admin}` },
    });
    const after = await fetch(`${base}/api/cars/${state.createdCarId}`);
    assert.equal(after.status, 404, 'a deleted car is gone from the API');
    return response.status;
  } },

  'GET /api/branches': { who: 'anyone', async run(base, state) {
    const response = await fetch(`${base}/api/branches`);
    const body = await response.json();
    assert.ok(body.branches.length >= 2);
    assert.ok('carCount' in body.branches[0] || 'cars' in body.branches[0], 'branches carry their car counts');
    state.branchId = body.branches[0].id;
    return response.status;
  } },

  'GET /api/sales': { who: 'staff', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/sales`, { headers: { authorization: `Bearer ${tokens.staff}` } });
    const body = await response.json();
    assert.ok(Array.isArray(body.sales));
    return response.status;
  } },

  'GET /api/test-drives': { who: 'staff', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/test-drives`, { headers: { authorization: `Bearer ${tokens.staff}` } });
    const body = await response.json();
    assert.ok(Array.isArray(body.testDrives));
    return response.status;
  } },

  'POST /api/test-drives': { who: 'customer', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/test-drives`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens.customer}` },
      body: JSON.stringify({ carId: state.carId, date: '2027-03-04' }),
    });
    const body = await response.json();
    assert.equal(response.status, 201, `booking answered ${response.status}: ${JSON.stringify(body)}`);
    assert.equal(body.testDrive.status, 'Pending');
    return response.status;
  } },

  'GET /api/maintenance': { who: 'staff', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/maintenance`, { headers: { authorization: `Bearer ${tokens.staff}` } });
    const body = await response.json();
    assert.ok(Array.isArray(body.jobs) || Array.isArray(body.maintenance), 'service jobs come back as a list');
    return response.status;
  } },

  'GET /api/reports/summary': { who: 'staff', async run(base, state, tokens) {
    const response = await fetch(`${base}/api/reports/summary`, { headers: { authorization: `Bearer ${tokens.staff}` } });
    const body = await response.json();
    assert.ok(body.summary || body.totals || body.sales !== undefined, 'the summary carries numbers');
    return response.status;
  } },
};

test('every documented endpoint answers as the docs say', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const tokens = {
    admin: await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password),
    staff: await apiToken(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password),
    customer: await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password),
  };

  const state = { carId: 1, branchId: 1, createdCarId: null };
  const rows = documented();

  for (const row of rows) {
    const covered = COVERED[key(row.method, row.route)];
    assert.ok(covered, `${key(row.method, row.route)} is documented but not driven`);
    assert.equal(covered.who, row.who, `${key(row.method, row.route)}: the docs say ${row.who}`);
    const status = await covered.run(app.base, state, tokens);
    assert.ok(status >= 200 && status < 300, `${key(row.method, row.route)} answered ${status}`);
  }
});

test('the docs say what happens when a client asks too often', async () => {
  const text = fs.readFileSync(DOC, 'utf8');
  const section = text.split('## Rate limits')[1];
  assert.ok(section, 'docs/api.md has no Rate limits section');
  assert.match(section, /enforces no rate limit/i, 'the note must say plainly that no limit is enforced');
  assert.match(section, /maximum 100/, 'the note must name the page cap a client will hit');

  // The note has to match the code, or it is a story rather than documentation.
  const source = fs.readFileSync(nodePath.join(root, 'src', 'routes', 'api.js'), 'utf8');
  assert.match(source, /Math\.min\(100,/, 'the page cap in the note no longer matches the code');
  assert.match(source, /12 \* 60 \* 60 \* 1000/, 'the token life in the note no longer matches the code');
});

test('the reference the app serves is the reference in the repo', () => {
  // /docs/api.md is served from public/docs, a copy made by scripts/docs-copy.mjs.
  // A change made only in docs/api.md never reaches a client, so the two must
  // match; this test failed the first time the copies drifted.
  const pairs = [
    ['docs/api.md', 'api.md'],
    ['docs/schema-notes.md', 'schema-notes.md'],
    ['docs/index-review.md', 'index-review.md'],
    ['docs/er-diagram.svg', 'er-diagram.svg'],
    ['docs/er-supporting.svg', 'er-supporting.svg'],
    ['postman/AutoHub.postman_collection.json', 'AutoHub.postman_collection.json'],
  ];
  for (const [from, to] of pairs) {
    const source = fs.readFileSync(nodePath.join(root, from), 'utf8');
    const served = fs.readFileSync(nodePath.join(root, 'public', 'docs', to), 'utf8');
    assert.equal(served, source, `public/docs/${to} is stale: run \`node scripts/docs-copy.mjs\``);
  }
});

test('a path the docs do not list is a clean 404, not a crash', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const response = await fetch(`${app.base}/api/nothing-here`, { headers: { authorization: `Bearer ${admin}` } });
  assert.equal(response.status, 404);
  const type = response.headers.get('content-type') || '';
  if (type.includes('json')) {
    assert.equal((await response.json()).error, 'not_found');
  } else {
    // Outside the API's own routes the site's 404 page answers, which is the
    // documented behaviour for an unknown address.
    // The page states the code in Arabic digits when the site is in Arabic.
    assert.match(await response.text(), /٤٠٤|404/);
  }
});
