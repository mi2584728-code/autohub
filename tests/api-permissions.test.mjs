import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, apiToken, root, ACCOUNTS } from './helpers.mjs';

/**
 * 312: the permission rule the doc states for each endpoint is the rule the app
 * keeps.
 *
 * The "Who" column of docs/api.md says who may call each path. This walks it
 * with no token, with a customer's token and with a sales employee's token, and
 * checks the answer matches: anyone means anyone, staff means staff, admin means
 * admin. Only refusals are exercised, so nothing in the database moves.
 */

function documented() {
  const text = fs.readFileSync(`${root}/docs/api.md`, 'utf8');
  const start = text.indexOf('## Endpoints');
  const block = text.slice(start, text.indexOf('## Examples', start));
  return [...block.matchAll(/\| `([A-Z]+)` \| `([^`]+)` \| ([^|]+) \|/g)].map((m) => ({
    method: m[1],
    path: m[2],
    who: m[3].trim().toLowerCase(),
  }));
}

const call = (base, path, token, method = 'GET') =>
  fetch(`${base}${path}`, { method, headers: token ? { authorization: `Bearer ${token}` } : {} });

test('every documented endpoint refuses the callers the doc does not name', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? AND DeletedAt IS NULL LIMIT 1').get('Available');
  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const sales = await apiToken(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const rows = documented().filter((row) => row.method === 'GET');
  assert.ok(rows.length >= 8, `the doc lists the read endpoints (found ${rows.length})`);

  for (const row of rows) {
    const path = row.path.replace(':id', String(car.CarID));
    const open = row.who === 'anyone';

    const anonymous = await call(app.base, path, null);
    assert.equal(anonymous.status, open ? 200 : 401, `${path} without a token is ${open ? 'open' : 'refused'}`);

    if (open) continue;

    const asCustomer = await call(app.base, path, customer);
    assert.equal(asCustomer.status, 403, `${path} refuses a customer`);

    const asSales = await call(app.base, path, sales);
    assert.equal(asSales.status, row.who === 'admin' ? 403 : 200, `${path} for a sales employee`);
  }
});

test('a customer cannot write a car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await apiToken(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await fetch(`${app.base}/api/cars`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${customer}` },
    body: JSON.stringify({ brand: 'Nope', model: 'Nope', year: 2024, color: 'Black', price: 1, branchId: 1 }),
  });
  assert.equal(response.status, 403, 'a customer cannot create a car');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Brand = 'Nope'").get().n, 0, 'and nothing was written');
});
