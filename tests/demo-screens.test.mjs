import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, client, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 309: no screen is empty when the demo data is loaded.
 *
 * A reviewer opens the console, clicks through the menu, and should never land
 * on a card that says nothing is here. This walks every page in the menu as an
 * admin and as a sales employee and fails on an empty state or a table with no
 * rows in it.
 */

const PAGES = [
  '/staff',
  '/staff/activity',
  '/staff/stock-ageing',
  '/staff/data-health',
  '/staff/roles',
  '/staff/guide',
  '/staff/cars',
  /* Not here on purpose: the deleted-cars page is empty by design until
     something is deleted, and the demo never deletes a car. */
  '/staff/test-drives',
  '/staff/sales',
  '/staff/maintenance',
  '/staff/inventory',
  '/staff/suppliers',
  '/staff/purchase-orders',
  '/staff/compliance',
  '/staff/cancellations',
  '/staff/customers',
  '/staff/calendar',
  '/staff/reports',
  '/staff/analytics',
  '/staff/requests',
  '/staff/payments',
  '/staff/owner',
  '/admin/users',
  '/admin/branches',
  '/admin/activity',
  '/admin/exports',
];

const emptyStates = (html) => (html.match(/<div class="empty">/g) || []).length;
const dataRows = (html) => (html.match(/<tr>/g) || []).length;

for (const who of ['admin', 'sales']) {
  test(`every menu page has something on it for the ${who}`, async (t) => {
    const app = await startApp();
    t.after(() => app.close());
    const session = await login(app.base, ACCOUNTS[who].email, ACCOUNTS[who].password);
    await useEnglish(session);
    for (const page of PAGES) {
      const response = await session.request(page);
      if (response.status === 403) continue;
      assert.equal(response.status, 200, `${who} opens ${page}`);
      const html = await response.text();
      assert.equal(emptyStates(html), 0, `${page} shows no empty state for the ${who}`);
      assert.ok(dataRows(html) > 0 || /class="card/.test(html), `${page} is not a blank page`);
    }
  });
}
