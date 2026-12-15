import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, client, ACCOUNTS } from './helpers.mjs';

/**
 * 186: a demo account that cannot change data.
 *
 * The link to this build goes to strangers, so one login is for looking: every
 * page opens, every form is refused by the server (not hidden and hoped for),
 * and the data is exactly as the next visitor finds it.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function viewer(t) {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  /* The login page's own button, the way a visitor arrives. */
  const page = await (await browser.request('/login')).text();
  await browser.request('/demo-login/viewer', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page) }) });
  return { app, browser };
}

test('the read-only login opens the console and says what it is', async (t) => {
  const { browser } = await viewer(t);
  const home = await (await browser.request('/staff')).text();
  assert.ok(home.includes('جولة للقراءة بس'), 'the console says it is a read-only tour');
  assert.ok(home.includes('لوحة التحكم'), 'and it really is the console');

  /* Every page a manager would open is readable. */
  for (const path of ['/staff/reports', '/staff/inventory', '/staff/test-drives', '/staff/shift-note', '/admin/users']) {
    const response = await browser.request(path);
    assert.equal(response.status, 200, `${path} opens for the read-only tour`);
  }
});

test('a write is refused by the server, and nothing is written', async (t) => {
  const { app, browser } = await viewer(t);
  const notePage = await (await browser.request('/staff/shift-note')).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n;
  const response = await browser.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(notePage), note: 'محاولة تعديل من حساب العرض' }),
  });
  assert.equal(response.status, 303, 'the server sends the reader back');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n, before, 'and writes nothing');

  const home = await (await browser.request('/staff')).text();
  assert.ok(home.includes('دي نسخة العرض للقراءة بس'), 'with an Arabic line saying why');
});

test('the refusal covers a form on another page too, not just one route', async (t) => {
  const { app, browser } = await viewer(t);
  const usersPage = await (await browser.request('/admin/users')).text();
  const target = app.db.prepare("SELECT EmployeeID FROM Employee WHERE Name = ?").get('كريم عادل').EmployeeID;
  const before = app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(target).DeactivatedAt;
  const response = await browser.request(`/admin/users/${target}/deactivate`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(usersPage) }),
  });
  assert.equal(response.status, 303, 'the switch-off is refused');
  assert.equal(
    app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(target).DeactivatedAt,
    before,
    'and the account is untouched',
  );
});

test('an ordinary admin account still writes', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/shift-note')).text();
  const response = await admin.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), note: 'ملاحظة من المدير' }),
  });
  assert.equal(response.status, 303);
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM ShiftNote WHERE Note = 'ملاحظة من المدير'").get().n, 1, 'the note was saved');
});
