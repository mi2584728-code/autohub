import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import exportPolicy from '../src/exports.js';

/**
 * 188: exporting is a permission of its own.
 *
 * Reading a report and taking it out as a file are different acts. The owner
 * decides which roles may export, from one setting, and the answer is read at
 * request time: a manager reads the reports and cannot take the file until the
 * setting says so, and the read-only tour never can.
 */

const EXPORTS = ['/staff/export/sales.csv', '/staff/export/sales.xlsx', '/staff/inventory/export.csv', '/staff/cars/export.csv'];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  return {
    app,
    admin: await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password),
    manager: await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password),
  };
}

test('the default lets staff export and not the manager', () => {
  assert.deepEqual(exportPolicy.DEFAULT_ROLES, ['admin', 'employee']);
});

test('a manager reads the reports and is refused the files', async (t) => {
  const { app, admin, manager } = await ready(t);
  assert.equal((await manager.request('/staff/reports')).status, 200, 'the report page is open');
  for (const path of EXPORTS) {
    const response = await manager.request(path);
    assert.equal(response.status, 403, `${path} is refused to the manager`);
  }
  const page = await (await manager.request('/staff/reports')).text();
  assert.ok(!page.includes('/staff/export/'), 'and the report page offers no export buttons');
  assert.ok(!page.includes('/staff/inventory/export.csv'), 'nor the inventory file');

  /* The admin still takes files. */
  const asAdmin = await admin.request('/staff/export/sales.csv');
  assert.equal(asAdmin.status, 200, 'the admin exports');
  assert.match(asAdmin.headers.get('content-type') || '', /csv|text/, 'and gets a file back');
});

test('the owner can open exports to the manager from the setting', async (t) => {
  const { app, manager } = await ready(t);
  assert.equal((await manager.request('/staff/export/sales.csv')).status, 403, 'closed by default');
  app.db
    .prepare("UPDATE Setting SET Value = 'admin,employee,manager' WHERE Key = 'reports.exportRoles'")
    .run();
  assert.equal((await manager.request('/staff/export/sales.csv')).status, 200, 'open once the setting says so');
  const page = await (await manager.request('/staff/reports')).text();
  assert.ok(page.includes('/staff/export/'), 'and the buttons come back');
});

test('the read-only tour never exports, whatever the setting says', async (t) => {
  const { app } = await ready(t);
  app.db.prepare("UPDATE Setting SET Value = 'admin,employee,manager' WHERE Key = 'reports.exportRoles'").run();
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  assert.equal((await sales.request('/staff/export/sales.csv')).status, 200, 'an ordinary employee exports');
  assert.equal(exportPolicy.mayExport(app.db, { role: 'admin', demo: true }), false, 'the demo tour never may');
  assert.equal(exportPolicy.mayExport(app.db, { role: 'manager', readOnly: true }), true, 'a manager may, once the setting lists the role');
});
