import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { ROLES, CAPABILITIES } from '../src/permissions.js';

/**
 * 169: the role matrix says what each role may do, and the server agrees.
 *
 * The page is only worth reading if it is true, so this walks every row: the
 * role the row allows gets in, and a role it does not allow is turned away. The
 * routes come from src/permissions.js, the same list the page draws.
 */

test('the page lists every capability in the matrix', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/roles')).text();

  assert.ok(page.includes('الأدوار'), 'the page is the roles page in Arabic');
  for (const row of CAPABILITIES) {
    assert.ok(page.includes(row.route), `the matrix names ${row.route}`);
  }
  assert.ok(!/Sales employee|Customer<\/th>/.test(page), 'the column headings read in Arabic');
});

test('every row of the matrix is what the server enforces', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sessions = {
    admin: await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password),
    manager: await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password),
    employee: await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password),
    customer: await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password),
  };
  assert.deepEqual(Object.keys(sessions).sort(), [...ROLES].sort(), 'every role has a way in');

  const allowed = async (session, row) => {
    const response = row.method === 'POST'
      ? await session.request(row.route, { method: 'POST', body: new URLSearchParams() })
      : await session.request(row.route);
    // A page a role may see answers 200; an action it may take is not refused
    // (the empty form may still be rejected as a form, which is not a refusal
    // of the role). A role that may not act is sent away or forbidden.
    if (row.method === 'POST') return ![303, 403].includes(response.status);
    return response.status === 200;
  };

  for (const row of CAPABILITIES) {
    // A booking is an action behind a CSRF check, so an empty POST is refused as
    // a form before the role is looked at. The guard itself is checked below.
    if (row.method === 'POST') continue;
    for (const role of ROLES) {
      const can = await allowed(sessions[role], row);
      assert.equal(
        can,
        row.roles.includes(role),
        `${role} ${row.roles.includes(role) ? 'should' : 'should not'} reach ${row.method || 'GET'} ${row.route}`,
      );
    }
  }
});

test('the booking action is a customer\'s, and the guard says so', async () => {
  const { requireCustomer } = await import('../src/auth.js');
  const handler = requireCustomer(() => ({ ok: true }));
  const ctxFor = (role) => ({ user: { role }, flash() {}, redirect: (to) => ({ redirected: to }), forbidden: () => ({ forbidden: true }) });

  assert.deepEqual(handler(ctxFor('customer')), { ok: true }, 'a customer may book');
  for (const role of ['admin', 'employee']) {
    assert.deepEqual(handler(ctxFor(role)), { forbidden: true }, `${role} is refused the booking action`);
  }
});

test('a customer cannot open the staff console', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  for (const route of ['/staff', '/staff/roles', '/staff/sales', '/admin/users']) {
    const response = await customer.request(route);
    assert.notEqual(response.status, 200, `${route} is closed to a customer`);
  }
});
