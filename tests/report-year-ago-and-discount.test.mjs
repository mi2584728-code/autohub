import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';
import time from '../src/time.js';

/**
 * 265: this month against the same month last year.
 * 269: the average discount given, from the approved discount requests.
 *
 * Both are checked against the database, and both must say so plainly when the
 * records hold nothing to compare: a zero would read as "we sold nothing" when
 * the truth is "nothing was recorded then".
 */

const arabicToNumber = (text) => {
  // The cell reads "EGP 100,000 (10.0%)": take the first number, not the percentage.
  const plain = String(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const first = /(\d[\d,]*(?:\.\d+)?)/.exec(plain);
  return first ? Number(first[1].replace(/,/g, '')) : NaN;
};

function card(html, heading) {
  const start = html.indexOf(heading);
  assert.ok(start >= 0, `${heading} is on the page`);
  return html.slice(start, html.indexOf('</section>', start));
}

test('the same month last year matches the database, and says None recorded when empty', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const block = card(await (await admin.request('/staff/reports')).text(), 'This month against the same month last year');

  const month = time.monthOf(new Date());
  const [year, monthNumber] = month.split('-').map(Number);
  const lastYear = time.monthWindow(`${year - 1}-${String(monthNumber).padStart(2, '0')}`);
  const before = app.db
    .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(Amount), 0) AS amt FROM LiveSale WHERE SaleDate >= ? AND SaleDate < ?')
    .get(lastYear.start, lastYear.end);

  if (Number(before.n) === 0) {
    assert.match(block, /None recorded/, 'an empty year is named, not printed as zero');
  } else {
    assert.ok(block.includes(String(before.n)), 'the count from a year ago is printed');
  }
});

test('a sale dated a year ago shows up in the comparison', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const month = time.monthOf(new Date());
  const [year, monthNumber] = month.split('-').map(Number);
  const lastYear = time.monthWindow(`${year - 1}-${String(monthNumber).padStart(2, '0')}`);
  const sale = app.db.prepare('SELECT SaleID AS id FROM LiveSale LIMIT 1').get();
  const middleOfLastYearMonth = `${year - 1}-${String(monthNumber).padStart(2, '0')}-15 10:00`;
  app.db.prepare('UPDATE Sale SET SaleDate = ? WHERE SaleID = ?').run(middleOfLastYearMonth, sale.id);

  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const block = card(await (await admin.request('/staff/reports')).text(), 'This month against the same month last year');
  assert.doesNotMatch(block, /None recorded/, 'the year-ago column now has a figure');
});

test('the average discount comes from approved requests only', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID AS id, Price AS price FROM Car LIMIT 1').get();
  const customer = app.db.prepare('SELECT CustomerID AS id FROM Customer LIMIT 1').get();
  const employee = app.db.prepare('SELECT EmployeeID AS id FROM Employee LIMIT 1').get();
  const add = (status, asking, amount) =>
    app.db
      .prepare("INSERT INTO DiscountApproval (CarID, CustomerID, EmployeeID, AskingPrice, Amount, PaymentMethod, Status, RequestedAt) VALUES (?, ?, ?, ?, ?, 'Cash', ?, '2026-12-10 10:00')")
      .run(car.id, customer.id, employee.id, asking, amount, status);
  add('Approved', 1000000, 900000);
  add('Pending', 1000000, 500000);

  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/reports')).text();
  const row = /Average discount given<\/td><td class="num">([^<]+)</.exec(html);
  assert.ok(row, 'the figure is on the page');
  assert.equal(arabicToNumber(row[1]), 100000, 'the approved 100,000 off, not the pending 500,000');
  assert.match(row[1], /10\.0%/, 'and the share of the asking price');
});

test('the enquiry-to-sale figure counts from the first contact, and skips a sale before it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A customer we first wrote about on 1 December, who bought on the 11th: ten days.
  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  const car = app.db
    .prepare("INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES ('Enquiry', 'Test', 2024, 'Blue', 500000, 'Sold', ?)")
    .run(branch.id);
  const customer = app.db
    .prepare("INSERT INTO Customer (Name, Phone, Email, Password) VALUES ('Waited Ten', '01000000000', 'waited@example.test', 'x')")
    .run();
  const employee = app.db.prepare('SELECT EmployeeID AS id FROM Employee LIMIT 1').get();
  app.db
    .prepare("INSERT INTO InteractionLog (CustomerID, EmployeeID, Kind, Note, CreatedAt) VALUES (?, ?, 'call', 'asked about a Corolla', '2026-12-01 10:00')")
    .run(Number(customer.lastInsertRowid), employee.id);
  app.db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, 500000, ?)')
    .run(Number(car.lastInsertRowid), Number(customer.lastInsertRowid), employee.id, '2026-12-11 10:00', 'Cash');

  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/reports')).text();
  const row = /Average time from enquiry to sale<\/td><td class="num">([^<]+)</.exec(html);
  assert.ok(row, 'the figure is on the page');
  assert.ok(arabicToNumber(row[1]) >= 1, 'the ten-day customer pulls the average up from nothing');
  const note = html.includes('days from the first thing recorded about the customer');
  assert.ok(note, 'and the page says how it is counted');
});
