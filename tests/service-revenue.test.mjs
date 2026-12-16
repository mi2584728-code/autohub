import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 216: the service revenue figure on the reports page, and the lines it is made
 * of. The lines have to add up to the figure, or the figure is a guess.
 */

// A discount reads in parentheses, the way accounting writes it.
const value = (cell) => {
  const negative = /^\s*\(/.test(String(cell).replace(/<[^>]*>/g, '').trim());
  const number = Number(
    String(cell)
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/ج\.م|EGP/g, '')
      .replace(/[^\d.-]/g, ''),
  );
  return negative ? -number : number;
};

function revenueRows(html) {
  const at = html.indexOf('إيراد الصيانة');
  assert.ok(at >= 0, 'the reports page has the service revenue card');
  const segment = html.slice(at, at + 3000);
  const rows = [...segment.matchAll(/<tr><td>(.*?)<\/td><td class="num">(.*?)<\/td><\/tr>/g)];
  return new Map(
    rows.map((row) => [
      row[1].replace(/<[^>]*>/g, '').trim(),
      value(row[2].replace(/<[^>]*>/g, '')),
    ]),
  );
}

test('the service revenue figure equals the lines it is made of', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const rows = revenueRows(await (await admin.request('/staff/reports')).text());
  const revenue = rows.get('الإيراد');
  assert.ok(revenue > 0, 'the demo has completed service work');
  assert.equal(
    Math.round((rows.get('العمالة') + rows.get('القطع') + rows.get('تسويات معتمدة') + rows.get('أعمال مرحّلة')) * 100) / 100,
    revenue,
    'labour, parts and both kinds of adjustment add up to the revenue',
  );
});

test('a job the customer has not signed off does not count as revenue', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = revenueRows(await (await admin.request('/staff/reports')).text()).get('الإيراد');
  // An adjustment waiting on the customer (no ApprovedAt) must not move the figure.
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  app.db
    .prepare('INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason, ApprovedAt) VALUES (?, ?, ?, NULL)')
    .run(job.id, 5000, 'Waiting on the customer');
  const after = revenueRows(await (await admin.request('/staff/reports')).text()).get('الإيراد');
  assert.equal(after, before, 'an unapproved charge is not revenue yet');
});

test('a sales employee sees only their own branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branchId = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount a JOIN Employee e ON e.EmployeeID = a.EmployeeID WHERE a.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const mine = app.db
    .prepare(
      `SELECT COALESCE(SUM(m.Cost), 0) AS Cost FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed' AND c.BranchID = ?`,
    )
    .get(branchId).Cost;
  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const rows = revenueRows(await (await staff.request('/staff/reports')).text());
  assert.equal(rows.get('الإيراد'), Number(mine), "their page counts their branch's completed work only");
});
