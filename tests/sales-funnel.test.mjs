import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 163: the sales funnel count.
 *
 * A manager reads three numbers as one story: how many people asked, how many
 * drove, how many bought. The first version counted a row of each table and
 * divided one by the other, which printed "157% of enquiries" on the demo data -
 * a booking is not a subset of a request. Each step now counts customers, and
 * the two later steps are subsets of the first, so no step can be bigger than
 * the one above it. A buyer who never drove is named under the card rather than
 * hidden inside a rate.
 */

const funnelOf = (html) => {
  const start = html.indexOf('class="funnel"');
  assert.ok(start > -1, 'the dashboard shows the funnel');
  return html.slice(start, html.indexOf('</section>', start));
};
const AR = '٠١٢٣٤٥٦٧٨٩';
const fromArabic = (text) => Number([...text].map((d) => AR.indexOf(d)).join(''));
const counts = (html) => [...funnelOf(html).matchAll(/funnel-count">([٠-٩]+)</g)].map((m) => fromArabic(m[1]));

const askedCustomers = (db, where = '', bind = []) =>
  db
    .prepare(
      `SELECT COUNT(*) AS n FROM (
         SELECT r.CustomerID FROM PurchaseRequest r JOIN Car c ON c.CarID = r.CarID WHERE 1 = 1${where}
         UNION SELECT t.CustomerID FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE 1 = 1${where}
         UNION SELECT s.CustomerID FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE 1 = 1${where})`,
    )
    .get(...bind, ...bind, ...bind).n;
const reachedCustomers = (db, table, alias, where = '', bind = []) =>
  db
    .prepare(
      `SELECT COUNT(DISTINCT ${alias}.CustomerID) AS n FROM ${table} ${alias} JOIN Car c ON c.CarID = ${alias}.CarID WHERE 1 = 1${where}`,
    )
    .get(...bind).n;

test('the funnel counts customers, and no step is bigger than the one above it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const expected = [
    askedCustomers(app.db),
    reachedCustomers(app.db, 'TestDrive', 't'),
    reachedCustomers(app.db, 'LiveSale', 's'),
  ];
  assert.ok(expected[0] > 0 && expected[1] > 0 && expected[2] > 0, 'the demo data has all three steps');

  const html = await (await admin.request('/staff')).text();
  assert.deepEqual(counts(html), expected, 'each step shows the number of customers who reached it');
  assert.ok(expected[1] <= expected[0], 'a test drive is part of having asked');
  assert.ok(expected[2] <= expected[0], 'a sale is part of having asked');
  assert.ok(html.includes('مسار البيع'), 'the card is the sales funnel in Arabic');
});

test('both rates are a share of the people who asked, and never pass 100%', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const asked = askedCustomers(app.db);
  const drives = reachedCustomers(app.db, 'TestDrive', 't');
  const sales = reachedCustomers(app.db, 'LiveSale', 's');
  const ar = (text) => String(text).replace(/[0-9]/g, (d) => AR[Number(d)]);
  const pct = (part, whole) => (whole ? ar(`${Math.round((part / whole) * 100)}%`) : '—');

  const html = await (await admin.request('/staff')).text();
  const funnel = funnelOf(html);
  assert.ok(funnel.includes(`${pct(drives, asked)} من اللي سألوا`), 'drives are a share of the people who asked');
  assert.ok(funnel.includes(`${pct(sales, asked)} من اللي سألوا`), 'sales are a share of the people who asked');
  assert.ok(!/من (الاستفسارات|تجارب القيادة)/.test(funnel), 'the old one-table denominators are gone');

  const shown = [...funnel.matchAll(/<em>([٠-٩]+)%/g)].map((m) => fromArabic(m[1]));
  assert.equal(shown.length, 2, 'the card shows two rates');
  assert.ok(shown.every((n) => n <= 100), `no rate passes 100% (got ${shown.join(', ')})`);
});

test('a buyer who never drove a car is said out loud', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const skipped = app.db
    .prepare(
      `SELECT COUNT(*) AS n FROM (
         SELECT s.CustomerID FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE 1 = 1
         EXCEPT
         SELECT t.CustomerID FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE 1 = 1)`,
    )
    .get().n;

  const funnel = funnelOf(await (await admin.request('/staff')).text());
  if (skipped > 0) {
    assert.ok(
      funnel.includes(`${skipped} bought without a test drive.`),
      `the card names the ${skipped} buyers who never drove`,
    );
  } else {
    assert.ok(!funnel.includes('bought without a test drive'), 'nobody skipped the drive, so nothing is claimed');
  }
});

test('an employee sees only their own branch in the funnel', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const mine = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;

  const html = await (await sales.request('/staff')).text();
  const where = ' AND c.BranchID = ?';
  const expected = [
    askedCustomers(app.db, where, [mine]),
    reachedCustomers(app.db, 'TestDrive', 't', where, [mine]),
    reachedCustomers(app.db, 'LiveSale', 's', where, [mine]),
  ];
  assert.deepEqual(counts(html), expected, 'the funnel counts only the employee branch');
  const all = reachedCustomers(app.db, 'LiveSale', 's');
  assert.ok(expected[2] < all, 'the branch has fewer sales than the network, so the scope is doing work');
});
