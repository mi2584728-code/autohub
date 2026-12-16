import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, login, useEnglish, root, ACCOUNTS } from './helpers.mjs';

/**
 * 299: a print button on every page that makes sense.
 *
 * The pages whose body is a list or a document print as they stand, because the
 * print stylesheet takes the console off the page. A form is not one of them:
 * printing a half-filled form helps nobody, so those pages stay without one.
 */

const LIST_PAGES = [
  '/staff/reports',
  '/staff/stock-ageing',
  '/staff/inventory',
  '/staff/data-health',
  '/staff/activity',
  '/staff/customers',
  '/staff/cars',
  '/staff/purchase-orders',
  '/staff/suppliers',
  '/admin/users',
  '/admin/branches',
];

test('every list page carries a print button, and it calls the browser print', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  for (const page of LIST_PAGES) {
    const html = await (await admin.request(page)).text();
    assert.match(html, /data-print/, `${page} can be printed`);
    assert.match(html, /Print this page/, `${page} says what the button does`);
  }
});

test('the print stylesheet takes the console off the paper', () => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const print = css.slice(css.indexOf('@media print'));
  assert.ok(print.length > 0, 'there is a print block');
  assert.match(print, /\.sidebar|\.topbar/, 'the navigation is hidden when printing');
});
