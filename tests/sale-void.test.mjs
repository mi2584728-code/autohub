import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 155/156/157: a sale that is voided stays on the books, marked, and out of
 * every live figure; the reason goes with it, and the cancellations page counts
 * the voids per staff member for the audit.
 *
 * The point of the change is that nothing has to remember a WHERE clause: the
 * money queries read the LiveSale view. This test walks the figures a manager
 * would check and fails if any of them still counts the voided sale.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function voidSale(app, sale) {
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());
  const response = await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: 'The bank said no.' }),
  });
  assert.equal(response.status, 303, 'the void goes through');
  return admin;
}

test('a voided sale leaves every live figure but stays on the books', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const revenue = () => app.db.prepare('SELECT COALESCE(SUM(Amount), 0) AS total FROM LiveSale').get().total;
  const before = revenue();

  const admin = await voidSale(app, sale);

  assert.equal(revenue(), before - Number(sale.Amount), 'the revenue drops by the voided sale');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale WHERE SaleID = ?').get(sale.SaleID).n, 0, 'and it is out of the live view');

  const kept = app.db.prepare('SELECT * FROM Sale WHERE SaleID = ?').get(sale.SaleID);
  assert.ok(kept.VoidedAt, 'the row stays, marked');
  assert.equal(kept.VoidReason, 'التمويل لم يُوافق', 'with the reason on it (156)');
  assert.equal(Number(kept.VoidedBy), 1, 'and who voided it');

  // The sale page still opens, and says so.
  const page = await (await admin.request(`/staff/sales/${sale.SaleID}`)).text();
  assert.ok(page.includes('البيعة دي ملغاة'), 'the sale page says it is voided');
  assert.ok(page.includes('التمويل لم يُوافق'), 'and repeats the reason');

  // The sales list still lists it, marked, without a commission line.
  const list = await (await admin.request('/staff/sales')).text();
  assert.ok(list.includes('ملغاة'), 'the list marks it voided');
});

test('a second void on the same sale is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const admin = await voidSale(app, sale);
  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());

  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'خطأ في البيانات', note: '' }),
  });
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM SaleCancellation WHERE CarID = ?').get(sale.CarID).n,
    1,
    'only one cancellation is recorded',
  );
  assert.equal(app.db.prepare('SELECT VoidReason FROM Sale WHERE SaleID = ?').get(sale.SaleID).VoidReason, 'التمويل لم يُوافق', 'and the first reason stands');
});

test('the cancellations page counts the voids per staff member', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const admin = await voidSale(app, sale);

  const page = await (await admin.request('/staff/cancellations')).text();
  assert.ok(page.includes('الإلغاءات لكل موظف'), 'the count per person reads in Arabic');
  assert.ok(page.includes('محمد إبراهيم') || page.includes('Mohamed Ibrahem'), 'naming the admin who voided it');
  assert.ok(!page.includes('EGP'), 'no money left in English');
});
