import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import time from '../src/time.js';

/**
 * 237: the year-to-date figure on the reports page.
 *
 * It must agree with the month rows above it and with the sales table, and a
 * sale from last year must stay out of it. The test counts in Cairo months the
 * same way the page does, because the stored time is UTC.
 */

const arabicToNumber = (text) =>
  Number(String(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d-]/g, ''));

function yearCard(html) {
  const start = html.indexOf('السنة دي لحد');
  assert.ok(start >= 0, 'the year-to-date card is on the page');
  return html.slice(start, html.indexOf('</section>', start));
}

test('the year so far matches the sales table for the same window', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  const card = yearCard(html);
  const figures = [...card.matchAll(/<td class="num">([^<]+)<\/td>/g)].map((m) => m[1]);
  const shownSales = arabicToNumber(figures[0]);
  const shownRevenue = arabicToNumber(figures[1]);

  const month = time.monthOf(new Date());
  const expected = app.db
    .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(Amount), 0) AS amt FROM LiveSale WHERE SaleDate >= ? AND SaleDate < ?')
    .get(time.monthWindow(`${month.slice(0, 4)}-01`).start, time.monthWindow(month).end);
  assert.equal(shownSales, expected.n, 'every sale this year is counted');
  assert.equal(shownRevenue, expected.amt, 'and the money matches');
});

test('a sale from last year is not in this year', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = arabicToNumber([...yearCard(await (await admin.request('/staff/reports')).text()).matchAll(/<td class="num">([^<]+)<\/td>/g)][0][1]);

  const year = Number(time.monthOf(new Date()).slice(0, 4));
  const sale = app.db.prepare('SELECT SaleID AS id FROM LiveSale ORDER BY SaleID LIMIT 1').get();
  app.db.prepare('UPDATE Sale SET SaleDate = ? WHERE SaleID = ?').run(`${year - 1}-12-31 10:00`, sale.id);

  const after = arabicToNumber([...yearCard(await (await admin.request('/staff/reports')).text()).matchAll(/<td class="num">([^<]+)<\/td>/g)][0][1]);
  assert.equal(after, before - 1, 'the moved sale leaves this year');
});
