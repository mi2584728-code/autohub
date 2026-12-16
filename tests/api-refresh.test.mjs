import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, apiToken, ACCOUNTS } from './helpers.mjs';

/**
 * 330: a client that is still working does not have to ask for the password
 * again, and the token it swaps in does not leave two live copies behind.
 */

test('a valid token can be swapped for a fresh one, and the old one dies', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const first = await apiToken(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const refreshed = await fetch(`${app.base}/api/token/refresh`, {
    method: 'POST',
    headers: { authorization: `Bearer ${first}` },
  });
  assert.equal(refreshed.status, 200);
  const body = await refreshed.json();
  assert.ok(body.token && body.token !== first, 'a new token comes back');
  assert.equal(body.role, 'admin', 'with the same role');
  assert.ok(body.expiresIn > 0, 'and its lifetime');

  const old = await fetch(`${app.base}/api/sales`, { headers: { authorization: `Bearer ${first}` } });
  assert.equal(old.status, 401, 'the old token stops working');

  const fresh = await fetch(`${app.base}/api/sales`, { headers: { authorization: `Bearer ${body.token}` } });
  assert.equal(fresh.status, 200, 'the new one works');
});

test('refreshing needs a token', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const none = await fetch(`${app.base}/api/token/refresh`, { method: 'POST' });
  assert.equal(none.status, 401);
  const madeUp = await fetch(`${app.base}/api/token/refresh`, {
    method: 'POST',
    headers: { authorization: 'Bearer 0000000000000000000000000000000000000000' },
  });
  assert.equal(madeUp.status, 401);
});
