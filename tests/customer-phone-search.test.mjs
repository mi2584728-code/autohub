import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 151: a search by customer phone.
 *
 * A customer calls from a number the salesperson half remembers, and the list
 * had no way in. The box takes the number in whatever shape it arrives -
 * spaced, with a country code, or as bare digits - and finds the one file.
 */

test('a number typed in any shape finds the customer', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = app.db.prepare('SELECT * FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const digits = String(customer.Phone).replace(/[^0-9]/g, '');
  assert.ok(digits.length >= 10, 'the seeded number has digits to search for');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const shapes = [customer.Phone, digits, `+${digits}`, digits.slice(-8), digits.replace(/^20/, '0')];

  for (const shape of shapes) {
    const page = await (await admin.request(`/staff/customers?phone=${encodeURIComponent(shape)}`)).text();
    assert.ok(page.includes(customer.Name), `"${shape}" finds ${customer.Name}`);
  }
});

test('the search says how many matched, and an unknown number says so', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const total = app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n;
  const customer = app.db.prepare('SELECT * FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const digits = String(customer.Phone).replace(/[^0-9]/g, '');
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await (await admin.request(`/staff/customers?phone=${digits.slice(-8)}`)).text();
  assert.match(page, /عدد العملاء المطابقين: ١ من [٠-٩]+/, 'the count reads in Arabic, in Arabic digits');
  assert.ok(page.includes('العملاء المطابقون'), 'and the heading says these are the matches');
  assert.ok(page.includes('اعرض الكل'), 'with a way back to everyone');
  assert.ok(!page.includes('EGP'), 'no money is left in English');

  const missing = await (await admin.request('/staff/customers?phone=99999999')).text();
  assert.ok(missing.includes('مفيش عميل بالرقم ده.'), 'an unknown number says there is no such customer');
});

test('the plain list still shows everyone', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const names = app.db.prepare('SELECT Name FROM Customer').all().map((row) => row.Name);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/customers')).text();
  for (const name of names) assert.ok(page.includes(name), `${name} is on the unfiltered list`);
  assert.ok(page.includes('ابحث برقم التليفون'), 'the search box reads in Arabic');
  assert.ok(!page.includes('اعرض الكل'), 'and there is nothing to clear when nothing is typed');
});
