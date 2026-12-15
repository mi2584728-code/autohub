import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 166: the console remembers which branch the admin is looking at.
 *
 * The choice lives in the session, so it survives the next page, and every page
 * that scopes itself through scopeBranch follows it. An employee's branch is not
 * a choice, so they see no switcher and cannot set one.
 */

const countIn = (db, sql, ...params) => db.prepare(sql).get(...params).n;

test('an admin picks a branch and the console keeps it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const branch = app.db.prepare('SELECT BranchID, Name FROM Branch ORDER BY BranchID LIMIT 1').get();
  const dashboard = await (await admin.request('/staff')).text();
  assert.ok(dashboard.includes('data-branch-pick'), 'the console offers the switcher');
  assert.ok(dashboard.includes('كل الفروع') || dashboard.includes('All branches'), 'with every branch as the default');

  const allSales = countIn(app.db, 'SELECT COUNT(*) AS n FROM LiveSale');
  const branchSales = countIn(app.db, 'SELECT COUNT(*) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE c.BranchID = ?', branch.BranchID);
  assert.ok(branchSales < allSales, 'the first branch is not the whole network, so the scope can be seen');

  await admin.request(`/staff/branch?branch=${branch.BranchID}&next=%2Fstaff`, { method: 'GET' });
  const scoped = await (await admin.request('/staff')).text();
  assert.match(scoped, new RegExp(`<option value="${branch.BranchID}" selected>`), 'the picker still shows the chosen branch on the next page');
});

test('the choice reaches the pages that count money', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const branch = app.db.prepare('SELECT BranchID, Name FROM Branch ORDER BY BranchID LIMIT 1').get();
  const others = app.db.prepare('SELECT Name FROM Branch WHERE BranchID <> ?').all(branch.BranchID);
  await admin.request(`/staff/branch?branch=${branch.BranchID}&next=%2Fstaff%2Fsales`, { method: 'GET' });

  const salesPage = await (await admin.request('/staff/sales')).text();
  const mine = countIn(
    app.db,
    `SELECT COUNT(*) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE c.BranchID = ?`,
    branch.BranchID,
  );
  const all = countIn(app.db, 'SELECT COUNT(*) AS n FROM LiveSale');
  const rows = (salesPage.match(/\/staff\/sales\/\d+"/g) || []).length;
  assert.ok(rows <= mine, `the sales list shows at most the branch's ${mine} sales, not the network's ${all}`);
  for (const other of others) {
    assert.ok(!salesPage.includes(other.Name), `a sale from ${other.Name} is not in a single-branch view`);
  }
});

test('choosing every branch again puts the whole network back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID LIMIT 1').get();

  await admin.request(`/staff/branch?branch=${branch.BranchID}&next=%2Fstaff`, { method: 'GET' });
  await admin.request('/staff/branch?branch=&next=%2Fstaff', { method: 'GET' });
  const page = await (await admin.request('/staff')).text();
  assert.match(page, /<option value="" selected>/, 'every branch is selected again');
});

test('a sales employee has no switcher and cannot set one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID DESC LIMIT 1').get();

  const page = await (await sales.request('/staff')).text();
  assert.ok(!page.includes('/staff/branch'), 'no switcher for an employee');

  const response = await sales.request(`/staff/branch?branch=${branch.BranchID}&next=%2Fstaff`, { method: 'GET' });
  assert.equal(response.status, 403, 'and the route refuses them');
});

test('the scoped dashboard says so in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID LIMIT 1').get();

  await admin.request(`/staff/branch?branch=${branch.BranchID}&next=%2Fstaff`, { method: 'GET' });
  const page = await (await admin.request('/staff')).text();
  assert.ok(page.includes('فرعك في نظرة واحدة'), 'the subtitle reads in Arabic once a branch is chosen');
  assert.ok(!page.includes('Your branch at a glance'), 'and no English subtitle is left');
});

test('a branch id that does not exist falls back to every branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  await admin.request('/staff/branch?branch=99999&next=%2Fstaff', { method: 'GET' });
  const page = await (await admin.request('/staff')).text();
  assert.match(page, /<option value="" selected>/, 'an unknown branch shows everything rather than nothing');
});
