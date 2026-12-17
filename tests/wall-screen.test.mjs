import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 446: the console on a wall screen.
 *
 * A screen on the workshop wall, read from across the room: the branch's counts
 * in large type on a dark ground, refreshing itself every minute with a meta
 * refresh so a device with no script still stays current. It carries no money,
 * and nothing on it can be changed.
 */

test('the wall shows the branch counts the database holds', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const response = await admin.request('/staff/wall');
  assert.equal(response.status, 200, 'the wall opens for staff');
  const html = await response.text();

  const available = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available'").get().n;
  assert.ok(html.includes('Cars available'), 'the first count is named');
  assert.ok(
    new RegExp(`Cars available</p><p class="wall-value">${available.toLocaleString('en-US')}<`).test(html),
    `the count is the database's: ${available}`,
  );
  assert.match(html, /<meta http-equiv="refresh" content="60">/, 'it refreshes itself every minute');
  assert.match(html, /data-theme="dark"/, 'on a dark ground, for a lit room');
  assert.doesNotMatch(html, /EGP|ج\.م/, 'and carries no money');
});

test('it is the branch in the session, not every branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  await sales.request('/language?lang=en&next=%2F');
  const html = await (await sales.request('/staff/wall')).text();
  const branch = app.db
    .prepare('SELECT e.BranchID, b.Name FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID JOIN Branch b ON b.BranchID = e.BranchID WHERE sa.Email = ?')
    .get(ACCOUNTS.sales.email);
  assert.ok(html.includes(branch.Name), 'the wall is titled with the branch');
  const available = app.db
    .prepare("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available' AND BranchID = ?")
    .get(branch.BranchID).n;
  const all = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available'").get().n;
  assert.notEqual(available, all, 'the branch has fewer cars than the company');
  assert.ok(html.includes(`>${available.toLocaleString('en-US')}<`), 'and the count is the branch one');
});

test('a customer cannot open the wall', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await customer.request('/staff/wall');
  assert.ok([303, 403].includes(response.status), `a customer is turned away (${response.status})`);
});

test('the page is in Arabic for an Arabic session', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/wall')).text();
  assert.ok(html.includes('عربيات متاحة'), 'the counts are named in Arabic');
  assert.ok(html.includes('بتتحدث كل دقيقة'), 'and the footer line too');
});
