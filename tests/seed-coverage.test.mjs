import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 63: the demo data covers every status, so no screen is empty.
 *
 * Two halves. The first walks the states the app itself offers in its filters
 * and buttons and asks the seeded database whether each one exists - a filter
 * that can only ever return nothing is a promise the demo cannot keep. The
 * second opens the staff and admin screens a visitor would click and fails if
 * one of them greets them with an empty-state line.
 */

// The lists the screens offer, taken from the code that renders them:
// src/routes/engage.js (the filters), src/routes/operations.js (orders),
// src/routes/staff.js (cars and workshop jobs), src/routes/commerce.js
// (deposit decisions).
const COVERED = [
  ['Car', 'Status', ['Available', 'Reserved', 'Sold', 'In Maintenance']],
  ['TestDrive', 'Status', ['Pending', 'Confirmed', 'Completed', 'Cancelled']],
  ['ServiceStatus', 'Status', ['Scheduled', 'In Progress', 'Completed', 'Cancelled']],
  ['PurchaseOrder', 'Status', ['Ordered', 'Received', 'Cancelled']],
  ['PurchaseRequest', 'Status', ['Pending', 'Cancelled']],
  ['Payment', 'Status', ['Awaiting review', 'Confirmed', 'Rejected']],
  ['StockAlert', 'Status', ['Waiting', 'Notified', 'Closed']],
  ['PriceAlert', 'Status', ['Watching', 'Notified', 'Cancelled']],
  ['ImportRequest', 'Status', ['New', 'Quoted', 'Ordered', 'Closed']],
  ['TradeIn', 'Status', ['Estimated', 'Inspected', 'Accepted', 'Declined']],
  ['FinanceApplication', 'Status', ['Submitted', 'In review', 'Approved', 'Declined']],
  ['ChatThread', 'Status', ['Waiting for staff', 'Answered', 'Closed']],
  ['SavedSearch', 'Status', ['Active']],
];

test('every status the screens offer exists in the seeded data', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  for (const [table, column, values] of COVERED) {
    const rows = app.db.prepare(`SELECT ${column} AS v, COUNT(*) AS n FROM ${table} GROUP BY ${column}`).all();
    const seen = new Map(rows.map((row) => [row.v, row.n]));
    for (const value of values) {
      assert.ok(seen.get(value) > 0, `${table}.${column} has no "${value}" row, so that filter is always empty`);
    }
  }
});

test('no staff or admin screen is empty on a fresh install', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff');

  const pages = [
    '/staff', '/staff/cars', '/staff/test-drives', '/staff/sales', '/staff/maintenance',
    '/staff/inventory', '/staff/reports', '/staff/stock-ageing', '/staff/payments',
    '/staff/activity', '/staff/owner', '/staff/roles', '/staff/requests', '/staff/purchase-orders',
    '/staff/suppliers', '/staff/customers', '/staff/calendar', '/staff/cancellations',
    '/staff/compliance', '/staff/messages', '/staff/templates', '/staff/integrations',
    '/staff/analytics', '/admin/demo', '/admin/users', '/admin/activity',
    '/admin/branches', '/admin/settings',
    // /admin/backups is the one screen left out on purpose: a fresh install has
    // no backup file yet, that is simply true, and the page offers the button
    // that makes one. Asserted separately below so it cannot rot into a dead end.
  ];
  const empty = /(No [a-z]+ (?:yet|match|found|here|recorded)|Nothing (?:yet|here)|Every model has more than two cars)/i;
  for (const page of pages) {
    const response = await admin.request(page);
    assert.equal(response.status, 200, `${page} answered ${response.status}`);
    const html = await response.text();
    assert.ok(!empty.test(html), `${page} greets the visitor with an empty screen`);
  }
});

test('the model kept short is a real car, not just a number in a panel', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const car = app.db.prepare("SELECT CarID FROM Car WHERE Brand = 'VinFast' LIMIT 1").get();
  assert.ok(car, 'the short model must exist');
  const units = app.db
    .prepare("SELECT COUNT(*) AS n FROM Car WHERE Brand = 'VinFast' AND Model = 'VF 8' AND Status = 'Available'")
    .get().n;
  assert.equal(units, 2, 'the panel promises two cars or fewer, so seed exactly two');

  const response = await browser.request(`/cars/${car.CarID}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /VinFast/, 'the car page must name the car');
  assert.match(html, /VF 8/);
});

test('the backups screen is empty but not a dead end', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fadmin%2Fbackups');

  const html = await (await admin.request('/admin/backups')).text();
  assert.match(html, /No backup yet/, 'the page must say why the list is empty');
  assert.match(html, /<form[^>]*action="\/admin\/backups"/, 'and it must offer the button that fills it');
});

test('every word the seed prints is a word the page can translate', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { translateText } = await import('../src/i18n.js');
  // The demo is what the owner looks at first, so a seeded phrase that comes back
  // unchanged is an English line in the middle of an Arabic page - the same defect
  // as the bay names, the negative amount and the bay option. This walks every
  // seeded string a page actually prints.
  const strings = new Set();
  for (const row of app.db.prepare('SELECT Description FROM JobPart').all()) strings.add(row.Description);
  for (const row of app.db.prepare('SELECT Reason FROM JobAdjustment').all()) strings.add(row.Reason);
  for (const row of app.db.prepare('SELECT Description FROM Maintenance').all()) strings.add(row.Description);
  for (const row of app.db.prepare('SELECT Name FROM ServiceBay').all()) strings.add(row.Name);
  const untranslated = [...strings].filter((value) => /[A-Za-z]/.test(value) && translateText(value) === value);
  assert.deepEqual(untranslated, [], 'every seeded phrase has an entry in the dictionary');
});
