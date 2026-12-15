import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 163: the sales funnel count.
 *
 * A manager reads three numbers as one story: how many people asked, how many
 * drove, how many bought. The dashboard card carries the three counts and the
 * two rates between them, out of PurchaseRequest, TestDrive and LiveSale, so a
 * weak step shows up instead of hiding in separate cards.
 */

const funnelOf = (html) => {
  const start = html.indexOf('class="funnel"');
  assert.ok(start > -1, 'the dashboard shows the funnel');
  return html.slice(start, html.indexOf('</ol>', start));
};
const AR = '٠١٢٣٤٥٦٧٨٩';
const fromArabic = (text) => Number([...text].map((d) => AR.indexOf(d)).join(''));
const counts = (html) => [...funnelOf(html).matchAll(/funnel-count">([٠-٩]+)</g)].map((m) => fromArabic(m[1]));

test('the funnel counts enquiries, drives and sales from the live tables', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const countIn = (sql) => app.db.prepare(sql).get().n;
  const expected = [
    countIn('SELECT COUNT(*) AS n FROM PurchaseRequest'),
    countIn('SELECT COUNT(*) AS n FROM TestDrive'),
    countIn('SELECT COUNT(*) AS n FROM LiveSale'),
  ];
  assert.ok(expected[0] > 0 && expected[1] > 0 && expected[2] > 0, 'the demo data has all three steps');

  const html = await (await admin.request('/staff')).text();
  assert.deepEqual(counts(html), expected, 'each step shows its own count');
  assert.ok(html.includes('مسار البيع'), 'the card is the sales funnel in Arabic');
});

test('the two rates between the steps follow the counts', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const countIn = (sql) => app.db.prepare(sql).get().n;
  const enquiries = countIn('SELECT COUNT(*) AS n FROM PurchaseRequest');
  const drives = countIn('SELECT COUNT(*) AS n FROM TestDrive');
  const sales = countIn('SELECT COUNT(*) AS n FROM LiveSale');
  // The page writes the percentage in Arabic digits.
  const ar = (text) => String(text).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
  const pct = (part, whole) => (whole ? ar(`${Math.round((part / whole) * 100)}%`) : '—');

  const html = await (await admin.request('/staff')).text();
  const funnel = funnelOf(html);
  assert.ok(funnel.includes(`${pct(drives, enquiries)} من الاستفسارات`), 'drives are measured against enquiries');
  assert.ok(funnel.includes(`${pct(sales, drives)} من تجارب القيادة`), 'sales are measured against drives');
});

test('an employee sees only their own branch in the funnel', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const mine = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;

  const html = await (await sales.request('/staff')).text();
  const shown = counts(html);

  const countIn = (sql) => app.db.prepare(sql).get(mine).n;
  const expected = [
    countIn('SELECT COUNT(*) AS n FROM PurchaseRequest r JOIN Car c ON c.CarID = r.CarID WHERE c.BranchID = ?'),
    countIn('SELECT COUNT(*) AS n FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE c.BranchID = ?'),
    countIn('SELECT COUNT(*) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE c.BranchID = ?'),
  ];
  assert.deepEqual(shown, expected, 'the funnel counts only the employee branch');
  const all = app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale').get().n;
  assert.ok(expected[2] < all, 'the branch has fewer sales than the network, so the scope is doing work');
});
