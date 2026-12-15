import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 170: the check lives on the server, not only in the page.
 *
 * A page can hide a button; only the route can refuse the request. This walks
 * the app's own route table - every /staff and /admin route it registers, today
 * and after the next feature - and asks the server as the two people who must
 * not get in: a visitor with no account, and a customer with one. A route added
 * without a guard fails here, which is the point: nobody has to remember.
 */

const csrfOf = (html) => (/name="_csrf" value="([^"]+)"/.exec(html) || [])[1];

const staffRoutes = (app, method) =>
  app.instance.routes
    .filter((route) => route.method === method && (route.pattern.startsWith('/staff') || route.pattern.startsWith('/admin')))
    .map((route) => route.pattern.replace(/:[A-Za-z]+/g, '1'));

test('every console page sends a visitor with no account to the login page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const pages = staffRoutes(app, 'GET');
  assert.ok(pages.length > 30, `the console has many pages, not ${pages.length}`);

  const open = [];
  for (const page of pages) {
    const response = await fetch(`${app.base}${page}`, { redirect: 'manual' });
    const location = response.headers.get('location') || '';
    if (response.status !== 303 || !location.startsWith('/login')) {
      open.push(`${page} answered ${response.status} ${location}`);
    }
  }
  assert.deepEqual(open, [], 'no console page answers a visitor who is not signed in');
});

test('every console page refuses a customer', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const open = [];
  for (const page of staffRoutes(app, 'GET')) {
    const response = await customer.request(page);
    if (response.status !== 403) open.push(`${page} answered ${response.status}`);
  }
  assert.deepEqual(open, [], 'a customer is turned away from every console page');
});

test('every action in the console refuses a customer, even with a valid form token', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  // A token of their own: the refusal has to come from the guard, not from a
  // missing CSRF field, or this test would pass on the wrong reason.
  const token = csrfOf(await (await customer.request('/account')).text());
  assert.ok(token, 'the customer has a real form token');

  const actions = staffRoutes(app, 'POST');
  assert.ok(actions.length > 30, `the console has many actions, not ${actions.length}`);

  const open = [];
  for (const action of actions) {
    const response = await customer.request(action, { method: 'POST', body: new URLSearchParams({ _csrf: token }) });
    if (response.status !== 403) open.push(`${action} answered ${response.status}`);
  }
  assert.deepEqual(open, [], 'a customer cannot run any console action');
});

test('the pages a customer is meant to have still work', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  for (const page of ['/account', '/cars', '/']) {
    const response = await customer.request(page);
    assert.equal(response.status, 200, `${page} is still open to a customer`);
  }
});
