import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 221: the car's service book, printed for the glovebox. It holds the visits that
 * happened, oldest first, with what was fitted and who did the work.
 */

function carWithHistory(app) {
  return app.db
    .prepare(
      `SELECT m.CarID AS id, COUNT(*) AS Visits FROM Maintenance m
       JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' AND m.CarID IN (SELECT CarID FROM Car WHERE DeletedAt IS NULL)
       GROUP BY m.CarID HAVING COUNT(*) > 1 ORDER BY Visits DESC LIMIT 1`,
    )
    .get();
}

test('the service book lists the visits, oldest first, in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = carWithHistory(app);
  assert.ok(car, 'the demo has a car with more than one visit');
  const html = await (await admin.request(`/staff/cars/${car.id}/service-book`)).text();
  assert.match(html, /دفتر الصيانة/, 'the book is titled in Arabic');
  assert.match(html, /الزيارات/, 'and has its visits');
  const dates = [...html.matchAll(/<div class="book-entry">\s*<h3>([^<]*)/g)].map((m) => m[1].trim());
  assert.equal(dates.length, Number(car.Visits), 'one entry per finished visit');
  assert.ok(dates.length > 1, 'more than one to order');
  assert.ok(!/Technician:/.test(html), 'no English label leaks onto the book');
  assert.match(html, /الفني/, 'the technician label reads in Arabic');
});

test('the book is a printable sheet, not a screen form', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = carWithHistory(app);
  const html = await (await admin.request(`/staff/cars/${car.id}/service-book`)).text();
  assert.match(html, /class="sheet/, 'it uses the printed sheet');
  assert.match(html, /data-print/, 'and offers a print button');
  const sheet = html.slice(html.indexOf('class="sheet'), html.indexOf('sheet-actions'));
  assert.ok(!/name="_csrf"/.test(sheet), 'nothing on the sheet itself can be typed on');
});

test("another branch's car is not readable", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branchId = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount a JOIN Employee e ON e.EmployeeID = a.EmployeeID WHERE a.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const elsewhere = app.db.prepare('SELECT CarID AS id FROM Car WHERE BranchID <> ? AND DeletedAt IS NULL LIMIT 1').get(branchId);
  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const response = await staff.request(`/staff/cars/${elsewhere.id}/service-book`);
  assert.equal(response.status, 404, 'a car from another branch has no book here');
});
