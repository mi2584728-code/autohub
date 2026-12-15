import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 158: a daily takings figure.
 *
 * What a branch wants at closing time: how much came in today, in how many
 * sales, how it was paid, and which branch took it. It counts the local day,
 * and it reads LiveSale, so a sale voided an hour later is not in the number.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

const today = () => {
  const at = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

test('the reports page shows what came in today, by method and by branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  // The seed sells two cars today: 4,450,000 by card and 690,000 in cash.
  const taken = app.db
    .prepare("SELECT COUNT(*) AS n, SUM(Amount) AS total FROM LiveSale WHERE substr(SaleDate, 1, 10) = ?")
    .get(today());
  assert.equal(taken.n, 2, 'the demo data has two sales today');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/reports')).text();

  assert.ok(page.includes('إجمالي اليوم'), 'the card reads in Arabic');
  assert.ok(page.includes('ج.م ٥,١٤٠,٠٠٠'), 'and totals both sales');
  assert.ok(page.includes('بطاقة'), 'with the card takings');
  assert.ok(page.includes('نقدًا'), 'and the cash');
  assert.ok(page.includes('المحصّل'), 'the column says what was collected');
  assert.ok(!page.includes('Every report as a file'), 'and the export card below it is Arabic too');
  assert.ok(!page.includes('EGP'), 'no money left in English');
});

test('a sale voided today comes out of the takings', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const before = await (await admin.request('/staff/reports')).text();
  assert.ok(before.includes('ج.م ٥,١٤٠,٠٠٠'), 'the takings start at both sales');

  const sale = app.db
    .prepare("SELECT * FROM LiveSale WHERE substr(SaleDate, 1, 10) = ? AND Amount = 690000")
    .get(today());
  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());
  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });

  const after = await (await admin.request('/staff/reports')).text();
  assert.ok(after.includes('ج.م ٤,٤٥٠,٠٠٠'), 'only the card sale is left in the takings');
  assert.ok(!after.includes('ج.م ٥,١٤٠,٠٠٠'), 'the voided cash sale is gone from the total');
});

test('a salesperson sees their own branch takings only', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const page = await (await sales.request('/staff/reports')).text();
  assert.ok(page.includes('إجمالي اليوم'), 'the card is there');
  assert.ok(!page.includes('ج.م ٥,١٤٠,٠٠٠'), 'but not the other branches’ money');
});
