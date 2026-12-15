import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 147: a refund path with a reason.
 *
 * Cancelling a sale takes the row off the books, puts the car back on the
 * market, and keeps the reason, the note and the amount for the manager - and
 * only an admin can do it, so a mistaken click cannot rewrite a salesperson's
 * numbers.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

const anySale = (app) => app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();

test('an admin cancels a sale with a reason, and the car comes back on the market', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = anySale(app);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await (await admin.request('/staff/cancellations')).text();
  assert.ok(page.includes('أسباب إلغاء المبيعات'), 'the page reads in Arabic');
  assert.ok(page.includes('إلغاء بيع'), 'and says what it is for');
  assert.ok(!/ - EGP [\d,]+/.test(page), 'the sale list does not print EGP in an Arabic page');

  const csrf = csrfOf(page);
  const done = await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: 'The bank said no.' }),
  });
  assert.equal(done.status, 303, 'the cancellation goes through');

  // 155: the sale stays on the books, marked voided, and out of the live view.
  const voided = app.db.prepare('SELECT * FROM Sale WHERE SaleID = ?').get(sale.SaleID);
  assert.ok(voided, 'the sale row is still there');
  assert.ok(voided.VoidedAt, 'marked as voided');
  assert.equal(voided.VoidReason, 'التمويل لم يُوافق', 'with the reason on the sale itself');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale WHERE SaleID = ?').get(sale.SaleID).n, 0, 'and out of the live figures');
  const kept = app.db.prepare('SELECT * FROM SaleCancellation WHERE CarID = ? ORDER BY CancellationID DESC').get(sale.CarID);
  assert.ok(kept, 'the cancellation is recorded');
  assert.equal(kept.Reason, 'التمويل لم يُوافق', 'with the reason');
  assert.equal(kept.Note, 'The bank said no.', 'and the note');
  assert.equal(Number(kept.Amount), Number(sale.Amount), 'and the money that has to go back');
  assert.notEqual(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(sale.CarID).Status, 'Sold', 'the car is not sold any more');
});

test('a sales employee cannot cancel a sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = anySale(app);
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const csrf = csrfOf(await (await sales.request('/staff/cancellations')).text());

  await sales.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE SaleID = ?').get(sale.SaleID).n, 1, 'the sale is still there');
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM SaleCancellation WHERE CarID = ?').get(sale.CarID).n,
    0,
    'and nothing was recorded',
  );
});

test('a cancellation without a reason is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = anySale(app);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());

  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: '', note: '' }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE SaleID = ?').get(sale.SaleID).n, 1, 'the sale is untouched');
});
