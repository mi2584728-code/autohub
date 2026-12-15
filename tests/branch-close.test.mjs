import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, client, ACCOUNTS } from './helpers.mjs';

/**
 * 190: a branch closes instead of being deleted.
 *
 * Deleting is refused while a branch holds cars or staff, and it would take the
 * history with it. Closing keeps every row, stops the branch being offered for
 * new work, and takes it off the public page. Reopening puts it back.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  /* One database per test file, so each test starts from every branch open. */
  app.db.prepare('UPDATE Branch SET ClosedAt = NULL').run();
  const branch = app.db.prepare('SELECT * FROM Branch ORDER BY BranchID LIMIT 1').get();
  return { app, admin, branch };
}

/* The console refuses a POST with no CSRF token, so the helper reads one from
   the branches page first, the way the form does. */
async function close(admin, id) {
  const page = await (await admin.request('/admin/branches')).text();
  return admin.request(`/admin/branches/${id}/close`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
}

test('closing keeps the cars, the staff and the sales', async (t) => {
  const { app, admin, branch } = await ready(t);
  const before = {
    cars: app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE BranchID = ?').get(branch.BranchID).n,
    staff: app.db.prepare('SELECT COUNT(*) AS n FROM Employee WHERE BranchID = ?').get(branch.BranchID).n,
    sales: app.db.prepare('SELECT COUNT(*) AS n FROM Sale s JOIN Car c ON c.CarID = s.CarID WHERE c.BranchID = ?').get(branch.BranchID).n,
  };
  const page = await (await admin.request('/admin/branches')).text();
  await admin.request(`/admin/branches/${branch.BranchID}/close`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.ok(app.db.prepare('SELECT ClosedAt FROM Branch WHERE BranchID = ?').get(branch.BranchID).ClosedAt, 'the branch is marked closed');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE BranchID = ?').get(branch.BranchID).n, before.cars, 'its cars are still there');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Employee WHERE BranchID = ?').get(branch.BranchID).n, before.staff, 'its staff are still there');
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM Sale s JOIN Car c ON c.CarID = s.CarID WHERE c.BranchID = ?').get(branch.BranchID).n,
    before.sales,
    'and its sales',
  );

  const list = await (await admin.request('/admin/branches')).text();
  assert.ok(list.includes('مقفول'), 'the list marks it closed, in Arabic');
  assert.ok(list.includes('افتح تاني'), 'and offers to reopen it');
});

test('a closed branch takes no new work and is off the public page', async (t) => {
  const { app, admin, branch } = await ready(t);
  await close(admin, branch.BranchID);

  /* The branch select on the new-account form, not the console's own picker
     (which keeps closed branches so their history stays reachable). */
  const staffForm = await (await admin.request('/admin/users')).text();
  const select = /<select class="input" name="branchId">([\s\S]*?)<\/select>/.exec(staffForm);
  assert.ok(select, 'the form has a branch select');
  assert.ok(!select[1].includes(`value="${branch.BranchID}"`), 'a closed branch is not offered for a new account');

  const publicBranches = await (await client(app.base).request('/branches')).text();
  assert.ok(!publicBranches.includes(branch.Name), 'the public branch page no longer names it');
  /* And the footer stops linking it, on every page. */
  const home = await (await client(app.base).request('/')).text();
  assert.ok(!home.includes(branch.Name), 'the footer of the home page no longer names it either');

  /* The console still reaches it, marked, so its history can be read. */
  const console_ = await (await admin.request('/staff')).text();
  assert.ok(console_.includes('مقفول'), 'the console keeps the closed branch in its picker, marked');
});

test('reopening puts the branch back to work', async (t) => {
  const { app, admin, branch } = await ready(t);
  await close(admin, branch.BranchID);
  await close(admin, branch.BranchID);
  assert.equal(app.db.prepare('SELECT ClosedAt FROM Branch WHERE BranchID = ?').get(branch.BranchID).ClosedAt, null, 'it is open again');
  const staffForm = await (await admin.request('/admin/users')).text();
  const select = /<select class="input" name="branchId">([\s\S]*?)<\/select>/.exec(staffForm);
  assert.ok(select[1].includes(`value="${branch.BranchID}"`), 'and it is offered for new work');
});
