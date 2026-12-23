import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';
import time from '../src/time.js';

/**
 * 509: the day's briefing on the console home.
 *
 * The desk opens the console in the morning and wants one line per thing that
 * moved, not six totals it has to compare from memory. Every number counts one
 * Cairo day - the server runs UTC, so the day comes from src/time.js - and every
 * row says what it counts.
 */

const AR = '٠١٢٣٤٥٦٧٨٩';
const fromArabic = (text) => Number([...text].map((d) => AR.indexOf(d)).join(''));

const briefingOf = (html) => {
  const start = html.indexOf('class="briefing-list"');
  assert.ok(start > -1, 'the console home shows the briefing');
  return html.slice(start, html.indexOf('</section>', start));
};
const numbers = (html) => [...briefingOf(html).matchAll(/<li><strong>([٠-٩]+)<\/strong>/g)].map((m) => fromArabic(m[1]));

test('the briefing counts the Cairo day, not the UTC one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const today = time.dayWindow(time.today());
  const yesterday = time.dayWindow(time.lastDays(2)[0]);
  const between = (sql, win) => app.db.prepare(sql).get(win.start, win.end).n;
  const sold = (win) => between('SELECT COUNT(*) AS n FROM LiveSale WHERE SaleDate >= ? AND SaleDate < ?', win);
  const expected = [
    sold(today),
    between('SELECT COUNT(*) AS n FROM PurchaseRequest WHERE RequestedAt >= ? AND RequestedAt < ?', today),
    between('SELECT COUNT(*) AS n FROM TestDrive WHERE DriveDate >= ? AND DriveDate < ?', today),
    app.db.prepare('SELECT COUNT(*) AS n FROM Maintenance WHERE substr(ServiceDate, 1, 10) = ?').get(time.today()).n,
    app.db.prepare("SELECT COUNT(*) AS n FROM PurchaseRequest WHERE Status = 'Pending'").get().n +
      app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE Status = 'Pending'").get().n,
  ];
  assert.deepEqual(numbers(await (await admin.request('/staff')).text()), expected, 'each row is its own count');
  assert.ok(sold(yesterday) >= 0, 'yesterday is a real window too');
});

test('a sale written today shows up in today\'s number', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = numbers(await (await admin.request('/staff')).text())[0];

  // A sale on a car that is free, dated inside today's Cairo window.
  const car = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT 1").get();
  const customer = app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const employee = app.db.prepare('SELECT EmployeeID FROM Employee ORDER BY EmployeeID LIMIT 1').get();
  app.db
    .prepare("INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, 100000, 'Cash')")
    .run(car.CarID, customer.CustomerID, employee.EmployeeID, time.dayWindow(time.today()).start);

  const after = numbers(await (await admin.request('/staff')).text())[0];
  assert.equal(after, before + 1, 'the number moved by one');
});

test('every row says what it counts, and the day rule is written down', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const english = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await english.request('/staff')).text();
  const card = briefingOf(html);
  assert.ok(card.includes('Cars sold today'), 'the first row says what it counts');
  assert.match(card, /\d+ sold yesterday/, 'and carries the day before for comparison');
  for (const label of ['Purchase requests today', 'Test drives booked today', "Service jobs on today's sheet", 'Waiting on the desk']) {
    assert.ok(card.includes(label), `${label} is on the card`);
  }
  assert.ok(html.includes('Each number counts one Cairo day, midnight to midnight, for the branch you are in.'), 'the day rule is written under it');
});

test('an employee sees their own branch, not the network', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const branch = app.db
    .prepare('SELECT e.BranchID AS id FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).id;
  const today = time.dayWindow(time.today());
  const scoped = app.db
    .prepare('SELECT COUNT(*) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE s.SaleDate >= ? AND s.SaleDate < ? AND c.BranchID = ?')
    .get(today.start, today.end, branch).n;
  assert.equal(numbers(await (await sales.request('/staff')).text())[0], scoped, 'the sold count is the branch one');
});
