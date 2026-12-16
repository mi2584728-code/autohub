import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish, login, ACCOUNTS } from './helpers.mjs';

/**
 * 293: the browser tab says where the person is.
 *
 * Two tabs open on the same site should never read the same, and no page
 * should land in the tab bar as a bare brand name. The staff console carries
 * its own section, so a sales employee's catalogue and a shopper's catalogue
 * are different tabs.
 */

const title = (html) => (/<title>([\s\S]*?)<\/title>/.exec(html) || [, ''])[1].trim();

test('every page names itself in the tab, and no two pages share a title', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);

  const routes = [
    '/',
    '/cars',
    '/branches',
    '/login',
    '/register',
    '/staff/cars',
    '/staff/customers',
    '/staff/parts',
    '/staff/activity',
    '/staff/reports',
    '/staff/inventory',
    '/staff/stock-ageing',
    '/admin/users',
    '/admin/branches',
    '/admin/activity',
  ];

  const seen = new Map();
  for (const route of routes) {
    const html = await (await admin.request(route)).text();
    const name = title(html);
    assert.ok(name, `${route} has a title`);
    assert.ok(name.endsWith('&middot; Auto Hub'), `${route} ends with the site name, got "${name}"`);
    const page = name.replace(/\s*&middot;\s*Auto Hub$/, '');
    assert.ok(page.length > 0, `${route} names the page, not just the site`);
    assert.ok(
      !seen.has(page),
      `${route} and ${seen.get(page)} would both open a tab called "${page}"`,
    );
    seen.set(page, route);
  }
});

test('the console says it is the console, and the shop does not', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);

  const staff = title(await (await admin.request('/staff/cars')).text());
  const shop = title(await (await client(app.base).request('/cars')).text());
  assert.match(staff, /Staff console/, 'the console page says so');
  assert.ok(!shop.includes('Staff console'), 'the public page does not');
  assert.notEqual(staff, shop, 'the two are different tabs');
});
