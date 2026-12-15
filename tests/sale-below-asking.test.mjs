import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 164: a sale under the asking price says so, with the difference.
 *
 * The car carries the price the shop asked; the sale carries what the customer
 * paid. When the second is lower, the sale page shows the gap in money and as a
 * share, and the sales list marks the row, so a discount is on the record.
 */

test('a sale under the asking price shows the difference in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const sale = app.db
    .prepare(
      `SELECT s.SaleID, s.Amount, c.Price FROM Sale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.VoidedAt IS NULL AND s.Amount < c.Price ORDER BY s.SaleID LIMIT 1`,
    )
    .get();
  const gap = Number(sale.Price) - Number(sale.Amount);
  assert.ok(gap > 0, 'the demo data has a sale that went under the asking price');

  const page = await (await admin.request(`/staff/sales/${sale.SaleID}`)).text();
  assert.ok(page.includes('اتبيع أقل من سعر الطلب'), 'the sale says it went under the price');
  // The page writes its money in Arabic digits.
  const money = (n) => `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })} ج.م`
    .replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  assert.ok(page.includes(`اتبيع أقل من سعر الطلب بـ ${money(gap)}`), 'with the gap itself');
  assert.ok(page.includes(`سعر الطلب ${money(sale.Price)})`), 'and the price it was asked at');
  assert.match(page, /يعني خصم [٠-٩]+% من سعر الطلب/, 'and the share of the price that came off, in Arabic digits');
  assert.ok(!page.includes('below the asking price of EGP'), 'no English sentence is left');
});

test('a sale at the asking price says nothing about a discount', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const sale = app.db
    .prepare(
      `SELECT s.SaleID, c.Price FROM Sale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.VoidedAt IS NULL ORDER BY s.SaleID LIMIT 1`,
    )
    .get();
  app.db.prepare('UPDATE Sale SET Amount = ? WHERE SaleID = ?').run(Number(sale.Price), sale.SaleID);

  const page = await (await admin.request(`/staff/sales/${sale.SaleID}`)).text();
  assert.ok(!page.includes('اتبيع أقل من سعر الطلب'), 'a full-price sale carries no discount note');
});

test('the sales list marks the row that went under the price', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const list = await (await admin.request('/staff/sales')).text();
  assert.ok(list.includes('أقل من سعر الطلب بـ'), 'the amount carries the gap underneath it');
  assert.ok(!list.includes('Below asking price by EGP'), 'and it reads in Arabic');

  /* 503: on a phone the note sits in a column about a hundred pixels wide and
     broke after the comma - ٣٠, then ٠٠٠ then ج.م. The amount is held to its
     unit by a non-breaking space and the thousands by a word joiner, so the
     line can only break between words. */
  const note = /أقل من سعر الطلب بـ[^<]*/.exec(list);
  assert.ok(note, 'the note is on the page');
  assert.match(note[0], /\u00A0[٠-٩]+(,\u2060[٠-٩]{3})+\u00A0ج\.م/, 'the amount cannot be split across lines');
});
