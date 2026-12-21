import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * 220: the reminder list for the next month. It is a call list, so it holds cars
 * that are sold (there is somebody to ring), whose interval runs out inside the
 * window, and nothing else.
 */

test('the demo has a car due in the next month, with its owner on the row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reminders')).text();
  assert.match(html, /تذكيرات الصيانة/, 'the page is there');
  const rows = [...html.matchAll(/<tr>\s*<td><a href="\/staff\/cars\/(\d+)\/edit">[\s\S]*?<\/tr>/g)];
  assert.ok(rows.length > 0, 'at least one car is due');
  for (const row of rows) {
    assert.match(row[0], /\+\d/, 'every row has a phone number to ring');
    assert.ok(!/ج\.م/.test(row[0]), 'and no money: this is a call list, not an invoice');
  }
});

test('a car whose interval has run out says it is due now', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // Push one sold car's last visit well past its interval.
  const car = app.db
    .prepare(
      `SELECT c.CarID FROM Car c JOIN LiveSale s ON s.CarID = c.CarID
       WHERE EXISTS (SELECT 1 FROM Maintenance m WHERE m.CarID = c.CarID) LIMIT 1`,
    )
    .get();
  const longAgo = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE CarID = ?').run(longAgo, car.CarID);
  app.db
    .prepare(
      `UPDATE ServiceStatus SET Status = 'Completed' WHERE MaintenanceID IN (SELECT MaintenanceID FROM Maintenance WHERE CarID = ?)`,
    )
    .run(car.CarID);
  const html = await (await admin.request('/staff/reminders')).text();
  assert.match(html, /مستحقة دلوقتي/, 'the overdue car is marked');
});

test('a car serviced yesterday is not on the list', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = await (await admin.request('/staff/reminders')).text();
  const rowsBefore = [...before.matchAll(/<td><a href="\/staff\/cars\/(\d+)\/edit">/g)].map((m) => m[1]);
  assert.ok(rowsBefore.length > 0);
  const carId = rowsBefore[0];
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE CarID = ?').run(new Date().toISOString().slice(0, 10), Number(carId));
  const after = await (await admin.request('/staff/reminders')).text();
  const rowsAfter = [...after.matchAll(/<td><a href="\/staff\/cars\/(\d+)\/edit">/g)].map((m) => m[1]);
  assert.ok(!rowsAfter.includes(carId), 'a car just serviced drops off the list');
});

test("a sales employee sees only their own branch", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branchId = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount a JOIN Employee e ON e.EmployeeID = a.EmployeeID WHERE a.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const html = await (await staff.request('/staff/reminders')).text();
  const body = html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>'));
  const others = app.db
    .prepare('SELECT Name FROM Branch WHERE BranchID <> ?')
    .all(branchId)
    .map((row) => row.Name);
  for (const name of others) {
    assert.ok(!body.includes(name), `another branch (${name}) is not on their list`);
  }
});

test('the stock number stays in one piece on a phone', async (t) => {
  // On a phone every row of this table becomes a card, and the car column is
  // narrow: "AH-0012" has a hyphen in it, a hyphen is a legal place to break a
  // line, and the number came out as "AH-" with "0012" under it. The number is a
  // bdi with a class that refuses to break, so it reads as one piece in both
  // languages.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reminders')).text();
  const body = html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>'));
  assert.match(body, /<bdi class="stock">AH-\d{4}<\/bdi>/, 'the stock number is one unbreakable piece');
  assert.doesNotMatch(body, />AH-\d{4}<\/span>/, 'and not a bare code that can break at its hyphen');

  const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
  assert.match(css, /\.stock \{ white-space: nowrap; \}/, 'the class that keeps it whole');
});
