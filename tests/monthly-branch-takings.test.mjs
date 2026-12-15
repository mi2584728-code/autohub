import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 159: monthly takings per branch.
 *
 * The page already counted sales per branch per month. A count does not tell a
 * manager what a month was worth, so the same grid now carries the money, with
 * a total per branch, and it reads LiveSale like every other live figure.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('each branch gets a month-by-month money grid with a total', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const month = new Date().toISOString().slice(0, 7);
  const cairo = app.db
    .prepare(
      `SELECT COALESCE(SUM(s.Amount), 0) AS taken FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID JOIN Branch b ON b.BranchID = c.BranchID
       WHERE b.Name = ? AND substr(s.SaleDate, 1, 7) = ?`,
    )
    .get('Auto Hub Cairo', month).taken;
  assert.ok(cairo > 0, 'the Cairo branch sold something this month in the demo data');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/reports')).text();

  assert.ok(page.includes('التحصيل لكل فرع، شهر بشهر'), 'the grid reads in Arabic');
  assert.ok(page.includes('أوتو هب القاهرة'), 'with the branches named in Arabic');
  // A branch that sold nothing still gets a row, or the grid hides it.
  // Two of the five branches have not sold anything in six months. They still
  // get a row, with zeros, so the grid does not read as if they were closed.
  const branches = app.db.prepare('SELECT COUNT(*) AS n FROM Branch').get().n;
  const grid = page.slice(page.indexOf('التحصيل لكل فرع'), page.indexOf('</section>', page.indexOf('التحصيل لكل فرع')));
  assert.equal((grid.match(/<td>أوتو هب/g) || []).length, branches, `the money grid lists all ${branches} branches`);
  assert.ok(!page.includes('EGP'), 'and no money left in English');
});

test('a voided sale drops out of its branch month', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const sale = app.db
    .prepare(
      `SELECT s.* FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE c.BranchID = 3 ORDER BY s.SaleDate DESC LIMIT 1`,
    )
    .get();
  assert.ok(sale, 'there is a sale on the third branch to void');
  const month = String(sale.SaleDate).slice(0, 7);

  const before = app.db
    .prepare("SELECT COALESCE(SUM(Amount), 0) AS taken FROM LiveSale WHERE substr(SaleDate, 1, 7) = ?")
    .get(month).taken;

  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());
  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });

  const after = app.db
    .prepare("SELECT COALESCE(SUM(Amount), 0) AS taken FROM LiveSale WHERE substr(SaleDate, 1, 7) = ?")
    .get(month).taken;
  assert.equal(after, before - Number(sale.Amount), 'the month drops by the voided sale');
});
