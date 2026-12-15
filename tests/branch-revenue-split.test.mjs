import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 168: the revenue split per branch.
 *
 * The owner's dashboard shows each branch's sales, its revenue and its share of
 * the money, so a branch that sells a lot of cheap cars does not look the same
 * as one that sells a few expensive ones. The numbers are the live sales only:
 * a voided sale is out of the split.
 */

const cellNumbers = (html, heading) => {
  const at = html.indexOf(heading);
  assert.ok(at > -1, `${heading} is on the page`);
  const end = html.indexOf('</table>', at);
  const body = html.slice(html.indexOf('<tbody>', at), end);
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) => row[1]);
};

test('each branch carries its own sales, revenue and share', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/reports')).text();

  const rows = cellNumbers(page, 'المبيعات حسب الفرع');
  const expected = app.db
    .prepare(
      `SELECT b.Name, COUNT(s.SaleID) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID JOIN Branch b ON b.BranchID = c.BranchID
       GROUP BY b.BranchID, b.Name ORDER BY Revenue DESC`,
    )
    .all();
  assert.ok(expected.length >= 3, 'the demo data sold cars in several branches');
  assert.ok(rows.length >= expected.length, 'every branch with sales has a row');

  // The page reads in Arabic, so the branch names are translated and cannot be
  // matched; the numbers can. A branch with sales must have a row carrying its
  // sale count, its revenue and a share.
  for (const branch of expected) {
    const revenue = Math.round(Number(branch.Revenue));
    const row = rows.find((text) => {
      const numbers = [...text.matchAll(/([0-9][0-9,]*)/g)].map((m) => Number(m[1].replace(/,/g, '')));
      return numbers.includes(Number(branch.Sales)) && numbers.includes(revenue);
    });
    assert.ok(row, `${branch.Name} shows its ${branch.Sales} sales and its revenue`);
    assert.match(row, /%/, `${branch.Name} shows its share of the money`);
  }
});

test('the shares add up to the whole, and a voided sale is out of it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const sale = app.db.prepare('SELECT * FROM LiveSale ORDER BY Amount DESC LIMIT 1').get();
  app.db.prepare('UPDATE Sale SET VoidedAt = ?, VoidReason = ? WHERE SaleID = ?').run('2026-12-15 09:00:00', 'اختبار', sale.SaleID);

  const page = await (await admin.request('/staff/reports')).text();
  const rows = cellNumbers(page, 'المبيعات حسب الفرع');
  const shares = rows.map((row) => {
    const match = /([\d.]+)%/.exec(row.replace(/<[^>]+>/g, ' '));
    return match ? Number(match[1]) : 0;
  });
  const total = shares.reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(total - 100) <= 2, `the shares come to about 100%, not ${total}`);

  const revenue = app.db.prepare('SELECT COALESCE(SUM(Amount), 0) AS n FROM LiveSale').get().n;
  const shown = rows.reduce((sum, row) => {
    const numbers = [...row.matchAll(/([0-9][0-9,]*)/g)].map((m) => Number(m[1].replace(/,/g, '')));
    return sum + Math.max(...numbers.filter((n) => n > 1000), 0);
  }, 0);
  assert.ok(shown <= Math.round(revenue) * 1.05, 'no voided money is counted');
});
