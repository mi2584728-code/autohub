import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 187: a read-only manager view for reports.
 *
 * The manager is the person who reads the money: the reports, the activity and
 * the stock are open, and every write is refused by the server. The account
 * admin pages stay admin's, because a manager is not there to hire or fire.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  return { app, manager };
}

test('the manager reads the money pages', async (t) => {
  const { manager } = await ready(t);
  for (const path of ['/staff', '/staff/reports', '/staff/activity', '/staff/inventory', '/staff/test-drives']) {
    const response = await manager.request(path);
    assert.equal(response.status, 200, `${path} is open to the manager`);
  }
  const reports = await (await manager.request('/staff/reports')).text();
  assert.ok(reports.includes('ديسمبر'), 'the revenue report renders its months');
  const console_ = await (await manager.request('/staff')).text();
  assert.ok(console_.includes('مدير فرع'), 'the console says which role this is');
  assert.ok(
    console_.includes('وتعدّل العربيات وصورها في فرعك'),
    'and says what a manager may change: the cars and their photos, in their branch',
  );
  /* 507 (the owner's call, 23 Dec): a manager records a sale and approves a
     discount, so the banner names both instead of calling the whole console
     read-only. */
  assert.ok(console_.includes('وتسجّل بيعة وتوافق على خصم'), 'and names the sale and the approval');
  assert.ok(!console_.includes('جولة للقراءة بس'), 'without calling a manager a tour');
});

test('every write is refused, and nothing is written', async (t) => {
  const { app, manager } = await ready(t);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n;
  const page = await (await manager.request('/staff/shift-note')).text();
  const response = await manager.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), note: 'محاولة من مدير الفرع' }),
  });
  assert.equal(response.status, 303, 'the write is refused');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n, before, 'and nothing is written');

  /* A second write on a different page, to prove the guard is not per route. */
  const cars = await (await manager.request('/staff/cars/new')).text();
  const created = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const add = await manager.request('/staff/cars', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(cars), brand: 'تويوتا', model: 'كورولا', year: '2024', color: 'أبيض', price: '900000', branchId: '1' }),
  });
  assert.equal(add.status, 303, 'adding a car is refused too');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, created, 'and no car was added');
});

test('the staff administration pages stay with the admin', async (t) => {
  const { manager } = await ready(t);
  const users = await manager.request('/admin/users');
  assert.equal(users.status, 403, 'a manager cannot open the staff list');

  const other = (await manager.request('/staff/profile/2'));
  assert.equal(other.status, 403, 'and cannot open a colleague\'s profile, which carries a salary');
  const own = await manager.request('/staff/profile');
  assert.equal(own.status, 200, 'but sees their own');
});
