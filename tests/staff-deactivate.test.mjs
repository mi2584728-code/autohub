import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 181: a staff account is switched off, not deleted.
 *
 * A salesperson who leaves has their name on every sale they wrote, so deleting
 * the account is usually the wrong move. Switching it off keeps the records and
 * shuts the door: the right password is refused with a message that says so, the
 * list shows the account as switched off, and an admin can switch it back on.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  // The app inside one test file keeps one database, so each case starts with
  // every staff login switched back on.
  app.db.prepare('UPDATE StaffAccount SET DeactivatedAt = NULL').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const id = app.db
    .prepare('SELECT EmployeeID FROM StaffAccount WHERE Email = ?')
    .get(ACCOUNTS.sales.email).EmployeeID;
  return { app, admin, sales, id };
}

async function signIn(app, email, password) {
  const guest = client(app.base);
  const page = await (await guest.request('/login')).text();
  const response = await guest.request('/login', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), email, password }),
  });
  return { guest, status: response.status, page: await response.text() };
}

test('switching an account off refuses the right password and says why', async (t) => {
  const { app, admin, id } = await ready(t);
  const list = await (await admin.request('/admin/users')).text();
  const response = await admin.request(`/admin/users/${id}/deactivate`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(list) }),
  });
  assert.equal(response.status, 303, 'the switch is a post that sends the admin back');
  assert.ok(app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(id).DeactivatedAt, 'the moment is on file');

  const { guest, page } = await signIn(app, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  assert.ok(page.includes('الحساب ده متوقف'), 'the page says the account is switched off, in Arabic');
  assert.ok(!page.includes('has been switched off'), 'and not in English');
  assert.equal((await guest.request('/staff')).status, 303, 'no session was opened');

  const after = await (await admin.request('/admin/users')).text();
  assert.ok(after.includes('موقوف'), 'the list marks the account as switched off');
});

test('a wrong password on a switched-off account still says only that it is wrong', async (t) => {
  const { app, admin, id } = await ready(t);
  const list = await (await admin.request('/admin/users')).text();
  await admin.request(`/admin/users/${id}/deactivate`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(list) }),
  });
  const { page } = await signIn(app, ACCOUNTS.sales.email, 'not-the-password');
  assert.ok(!page.includes('الحساب ده متوقف'), 'nothing is said about the account to someone who does not know the password');
});

test('an admin switches it back on and the salesperson signs in again', async (t) => {
  const { app, admin, id } = await ready(t);
  let list = await (await admin.request('/admin/users')).text();
  await admin.request(`/admin/users/${id}/deactivate`, { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(list) }) });
  list = await (await admin.request('/admin/users')).text();
  await admin.request(`/admin/users/${id}/deactivate`, { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(list) }) });

  assert.equal(app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(id).DeactivatedAt, null, 'the switch is off again');
  const { guest, page } = await signIn(app, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  assert.ok(!page.includes('الحساب ده متوقف'), 'the message is gone');
  assert.equal((await guest.request('/staff')).status, 200, 'and the console opens');
});

test('an admin cannot switch off their own account', async (t) => {
  const { app, admin } = await ready(t);
  const own = app.db.prepare('SELECT EmployeeID FROM StaffAccount WHERE Email = ?').get(ACCOUNTS.admin.email).EmployeeID;
  const list = await (await admin.request('/admin/users')).text();
  await admin.request(`/admin/users/${own}/deactivate`, { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(list) }) });
  assert.equal(app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(own).DeactivatedAt, null, 'refused');
});

test('the phone numbers in the staff list keep their own direction', async (t) => {
  const { admin } = await ready(t);
  const page = await (await admin.request('/admin/users')).text();
  assert.ok(page.includes('class="num-ltr" dir="ltr"'), 'each number is isolated from the Arabic around it');
  assert.ok(page.includes('users-table'), 'the list carries the class its phone rules hang on');
  assert.ok(page.includes('class="muted small email-line" title="'), 'and an email that does not fit ends in an ellipsis rather than mid-word');
});

test('the page says what happens to a switched-off account and its sales', async (t) => {
  const { app, admin, id } = await ready(t);
  let list = await (await admin.request('/admin/users')).text();
  assert.ok(list.includes('إيقاف الحساب بيخلي مبيعاته'), 'the staff list explains it, in Arabic');
  await admin.request(`/admin/users/${id}/deactivate`, { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(list) }) });

  const profile = await (await admin.request(`/staff/profile/${id}`)).text();
  assert.ok(profile.includes('كل اللي اتباع عليه فضل في السجلات'), 'and the profile of a switched-off account says the same');
  assert.ok(!profile.includes('Everything it sold stays on the records'), 'with no English left in it');
});
