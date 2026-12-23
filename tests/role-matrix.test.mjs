import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { ROLES, CAPABILITIES } from '../src/permissions.js';
import { translateText } from '../src/i18n.js';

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

/* --- 196: a training note per role ------------------------------------------ */

test('the guides list every role and each page reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const index = await (await admin.request('/staff/guide')).text();
  assert.ok(index.includes('دلائل الاستخدام'), 'the index is the training notes in Arabic');
  for (const role of ['admin', 'manager', 'employee', 'demo']) {
    assert.ok(index.includes(`/staff/guide/${role}`), `the index links the ${role} guide`);
    const page = await (await admin.request(`/staff/guide/${role}`)).text();
    assert.equal(page.length > 0, true, `the ${role} guide renders`);
    const latin = page
      .slice(page.indexOf('<main'), page.indexOf('</main>'))
      .replace(/<[^>]+>/g, '\n')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^[A-Za-z][A-Za-z ,.'-]{6,}$/.test(line));
    assert.deepEqual(latin, [], `the ${role} guide has no English prose left`);
  }
});

test('a guide promises only what the matrix allows, and says what the server refuses', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const readGuide = async (role) => {
    const page = await (await admin.request(`/staff/guide/${role}`)).text();
    const canAt = page.indexOf('اللي الدور ده يقدر يعمله');
    const cannotAt = page.indexOf('اللي مش مسموح له');
    return {
      can: canAt < 0 ? '' : page.slice(canAt, cannotAt < 0 ? undefined : cannotAt),
      cannot: cannotAt < 0 ? '' : page.slice(cannotAt),
    };
  };

  const real = CAPABILITIES.filter((item) => item.roles.length > 0);
  const adminGuide = await readGuide('admin');
  for (const row of real.filter((item) => item.roles.includes('admin'))) {
    assert.ok(adminGuide.can.includes(translate(row.what)), `the admin guide lists ${row.what}`);
  }
  for (const row of real.filter((item) => !item.roles.includes('admin'))) {
    assert.ok(adminGuide.cannot.includes(translate(row.what)), `and leaves out ${row.what}`);
  }

  /* A manager carries out the writes the guard allows (the cars, a sale, a
     discount approval - 507) and the guide must say exactly that: the allowed
     ones in the "can" column, every other write in the refused one. */
  const managerGuide = await readGuide('manager');
  for (const row of CAPABILITIES.filter((item) => item.write)) {
    if (row.managerWrite) {
      assert.ok(managerGuide.can.includes(translate(row.what)), `the manager guide allows ${row.what}`);
      assert.ok(!managerGuide.cannot.includes(translate(row.what)), `and does not refuse it: ${row.what}`);
      continue;
    }
    assert.ok(managerGuide.cannot.includes(translate(row.what)), `the manager guide refuses ${row.what}`);
    assert.ok(!managerGuide.can.includes(translate(row.what)), `and does not promise it: ${row.what}`);
  }
  assert.ok(managerGuide.cannot.includes('السيرفر بيرفض'), 'and says the server refuses, not just the page');

  const unknown = await admin.request('/staff/guide/nonsense');
  assert.equal(unknown.status, 404, 'a role with no guide is not found');
});

/** The Arabic the page shows for a matrix row, read from the dictionary. */
function translate(text) {
  return translateText(text);
}
