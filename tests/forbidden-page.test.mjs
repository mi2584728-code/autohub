import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 148: the page a visitor gets when they open something that is not theirs.
 *
 * It used to be a page of English prose on an Arabic site, and it never told a
 * customer where their own things are. Both are fixed here: every line is a
 * whole sentence with no value inside it, so the dictionary holds it, and a
 * customer gets a link to their account.
 */

test('a customer who opens a staff page is told so, in Arabic, and sent to their account', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const page = await customer.request('/staff/cars');
  assert.equal(page.status, 403, 'a customer cannot open the staff console');
  const html = await page.text();
  assert.ok(html.includes('الصفحة دي للموظفين'), 'the heading is Arabic');
  assert.ok(html.includes('الجزء ده من اللوحة محتاج حساب موظف مبيعات.'), 'and says which account it needs');
  assert.ok(html.includes('دي صفحة موظفين، وحسابك حساب عميل.'), 'it names the customer’s own case');
  assert.ok(html.includes('href="/account"'), 'and links to their account page');
  assert.ok(html.includes('انت داخل بحساب'), 'with who they are signed in as');
  assert.ok(!html.includes('This page is for staff'), 'no English heading left');
  assert.ok(!html.includes('part of the staff console'), 'no English explanation left');
  assert.ok(!html.includes('Demo account for this page'), 'no English demo card left');
});

test('a sales employee who opens an admin page is offered the administrator account', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);

  const page = await sales.request('/admin/users');
  assert.equal(page.status, 403);
  const html = await page.text();
  assert.ok(html.includes('الصفحة دي لمدير النظام'), 'the heading names the administrator');
  assert.ok(html.includes('كمّل كمدير النظام'), 'and the button offers that account');
  assert.ok(html.includes('ادخل كمدير النظام وكمّل'), 'with the one-click sign-in');
  assert.ok(html.includes('admin@autohub.eg'), 'and the demo address');
  assert.ok(!html.includes('This page is for'), 'no English left');
  assert.ok(!html.includes('Continue as'), 'no English button left');
});
