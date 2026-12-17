import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 197: a test account per role, seeded with data.
 *
 * A demo login is only worth handing over if the screen behind it has
 * something on it. This signs in as each account, opens the page its training
 * note says to start at, and fails if that page is an empty state. It also
 * proves the two limits that make the accounts worth having: a manager cannot
 * write and the tour login cannot write.
 */

const ACCOUNT_FOR = {
  admin: ACCOUNTS.admin,
  manager: ACCOUNTS.manager,
  employee: ACCOUNTS.sales,
  customer: ACCOUNTS.customer,
  demo: { email: 'demo@autohub.eg', password: 'Demo@123' },
};

/** Rows in the first table on the page: a page with data has at least one. */
function firstTableRows(html) {
  const start = html.indexOf('<tbody>');
  if (start < 0) return 0;
  const end = html.indexOf('</tbody>', start);
  return (html.slice(start, end).match(/<tr>/g) || []).length;
}

test('every role has an account that signs in', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  for (const [role, account] of Object.entries(ACCOUNT_FOR)) {
    const session = await login(app.base, account.email, account.password);
    const home = role === 'customer' ? '/account' : '/staff';
    const response = await session.request(home);
    assert.equal(response.status, 200, `the ${role} login signs in and opens ${home}`);
  }
});

test('each login lands on a page with data on it, not an empty state', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const dashboard = await (await admin.request('/staff')).text();
  assert.ok(firstTableRows(dashboard) > 0, 'the admin dashboard has a table with rows on it');
  assert.ok(dashboard.includes('لوحة التحكم'), 'and it reads in Arabic');

  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const reports = await (await manager.request('/staff/reports')).text();
  assert.ok(reports.includes('التقارير'), 'the manager opens the reports');
  const salesReport = await (await manager.request('/staff/reports?report=sales')).text();
  assert.ok(firstTableRows(salesReport) > 0, 'and a report has rows in it');

  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const cars = await (await sales.request('/staff/cars')).text();
  assert.ok(firstTableRows(cars) > 0, 'the salesperson has cars at their branch');

  const demo = await login(app.base, ACCOUNT_FOR.demo.email, ACCOUNT_FOR.demo.password);
  const tour = await (await demo.request('/staff')).text();
  assert.ok(firstTableRows(tour) > 0, 'the tour login sees the same full dashboard');

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await customer.request('/account')).text();
  for (const thing of ['سياراتي', 'تجارب القيادة', 'طلبات الشراء', 'أبحاث محفوظة']) {
    assert.ok(account.includes(thing), `the customer account shows ${thing}`);
  }
  assert.ok(account.includes('AH-REQ-'), 'with a request of its own in progress');
});

test('the customer login owns the alerts, the chat and the trade-in the account page shows', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email);
  for (const table of ['StockAlert', 'PriceAlert', 'SavedSearch', 'TradeIn', 'FinanceApplication', 'ChatThread', 'PurchaseRequest']) {
    const n = app.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE CustomerID = ?`).get(customer.CustomerID).n;
    assert.ok(n > 0, `the customer login has a row in ${table}`);
  }
});

test('the tour login is refused when it writes, and a manager outside the cars', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? LIMIT 1').get('Available');

  /* The tour login changes nothing at all. */
  const demo = await login(app.base, ACCOUNT_FOR.demo.email, ACCOUNT_FOR.demo.password);
  const page = await (await demo.request(`/staff/cars/${car.CarID}/edit`)).text();
  const csrf = /name="_csrf" value="([^"]+)"/.exec(page);
  const before = app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price;
  const response = await demo.request(`/staff/cars/${car.CarID}`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf ? csrf[1] : '', price: '1' }),
  });
  const after = app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(car.CarID).Price;
  assert.equal(after, before, 'the tour login changed nothing');
  assert.ok([302, 303, 403].includes(response.status), 'and its write is turned away');

  /* A manager edits the cars, and nothing else: a sale is refused and no row is
     written. The car side is walked in tests/manager-edits-cars.test.mjs. */
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const sales = await (await manager.request('/staff/sales/new')).text();
  const token = (/name="_csrf" value="([^"]+)"/.exec(sales) || [])[1];
  const salesBefore = app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n;
  const refused = await manager.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token || '', carId: String(car.CarID), customerId: '1', amount: '1' }),
  });
  assert.ok([302, 303, 403].includes(refused.status), 'the manager\'s sale is turned away');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n, salesBefore, 'and no sale is written');
});
