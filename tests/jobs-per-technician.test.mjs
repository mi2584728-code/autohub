import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 214: how many jobs each technician carries, on the reports page.
 *
 * A job with no status row reads as a completed one, the same reading the
 * service totals on that page take.
 */

test('the reports page counts jobs per technician', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const digits = (value) => String(value).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  const value = (cell) => Number(String(cell).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
  const tech = app.db
    .prepare(
      `SELECT t.TechnicianID AS id, t.Name, COUNT(m.MaintenanceID) AS Jobs
       FROM Technician t LEFT JOIN Maintenance m ON m.TechnicianID = t.TechnicianID
       GROUP BY t.TechnicianID, t.Name ORDER BY Jobs DESC LIMIT 1`,
    )
    .get();
  assert.ok(Number(tech.Jobs) > 0, 'the demo has a technician with work on their hands');

  const html = await (await admin.request('/staff/reports')).text();
  assert.match(html, /الأعمال لكل فني/, 'the page has the table');
  const row = new RegExp(`<tr><td>${tech.Name}</td>.*?</tr>`).exec(html);
  assert.ok(row, `the table has a row for ${tech.Name}`);
  const cells = [...row[0].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]);
  assert.equal(value(cells[2]), Number(tech.Jobs), 'the job count is right');
  assert.equal(value(cells[3]) + value(cells[4]), Number(tech.Jobs), 'open plus completed adds up to the count');
});

test('a technician with no jobs still shows, at zero', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const idle = app.db
    .prepare(
      `SELECT t.TechnicianID AS id, t.Name, b.Name AS BranchName FROM Technician t JOIN Branch b ON b.BranchID = t.BranchID
       WHERE NOT EXISTS (SELECT 1 FROM Maintenance m WHERE m.TechnicianID = t.TechnicianID) LIMIT 1`,
    )
    .get();
  assert.ok(idle, 'the demo leaves one technician without jobs');
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  const row = new RegExp(`<tr><td>${idle.Name}</td>.*?<td class="num">٠<\/td><td class="num">٠<\/td><td class="num">٠<\/td>`).exec(html);
  assert.ok(row, 'the idle technician is listed with zeros, never a negative count');
});

test('a sales employee sees only their own branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const branchId = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount a JOIN Employee e ON e.EmployeeID = a.EmployeeID WHERE a.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const other = app.db.prepare('SELECT Name FROM Technician WHERE BranchID <> ? LIMIT 1').get(branchId);
  const mine = app.db.prepare('SELECT Name FROM Technician WHERE BranchID = ? LIMIT 1').get(branchId);
  const otherBranch = app.db.prepare('SELECT Name FROM Branch WHERE BranchID <> ? LIMIT 1').get(branchId);
  const html = await (await staff.request('/staff/reports')).text();
  assert.ok(html.includes(mine.Name), 'their own branch technician is listed');
  assert.ok(!html.includes(otherBranch.Name), "another branch's name is not on their page");
});
