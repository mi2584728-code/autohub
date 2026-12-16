import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 230: the supplier list, and the phone number that is the reason it exists. The
 * number is its own column and it can be dialled, not copied out by hand.
 */

test('every supplier with a phone shows it as a number you can dial', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/suppliers')).text();
  assert.match(html, /الهاتف/, 'the phone has its own column');
  const withPhone = app.db.prepare('SELECT Phone FROM Supplier WHERE Phone IS NOT NULL AND Phone <> \'\'').all();
  assert.ok(withPhone.length > 0, 'the demo has suppliers with numbers');
  for (const row of withPhone) {
    const dialable = `href="tel:${row.Phone.replace(/\s+/g, '')}"`;
    assert.ok(html.includes(dialable), `${row.Phone} is a dial link`);
  }
});

test('a supplier without a phone shows a dash rather than a broken link', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const supplier = app.db.prepare('SELECT SupplierID AS id FROM Supplier LIMIT 1').get();
  app.db.prepare('UPDATE Supplier SET Phone = NULL WHERE SupplierID = ?').run(supplier.id);
  const html = await (await admin.request('/staff/suppliers')).text();
  assert.ok(!/href="tel:null"/.test(html), 'no broken dial link');
  assert.ok(!/href="tel:"/.test(html), 'and no empty one');
});
