import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 228: the parts shelf. A workshop counts what it has before it promises a repair,
 * and a part fitted to a car comes off the shelf.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('every branch has a shelf, and the page shows the counts', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branches = app.db.prepare('SELECT COUNT(*) AS n FROM Branch').get().n;
  const shelves = app.db.prepare('SELECT COUNT(DISTINCT BranchID) AS n FROM Part').get().n;
  assert.equal(Number(shelves), Number(branches), 'a shelf in every branch');
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/parts')).text();
  assert.match(html, /مخزون قطع الغيار/, 'the page is there');
  assert.match(html, /قطع على الرف/, 'and totals the shelf');
});

test('a count is corrected by hand, and only with a whole number', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const part = app.db.prepare('SELECT PartID AS id, Stock FROM Part ORDER BY PartID LIMIT 1').get();
  const page = await (await admin.request('/staff/parts')).text();
  await admin.request(`/staff/parts/${part.id}/stock`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), stock: '12' }),
  });
  assert.equal(app.db.prepare('SELECT Stock FROM Part WHERE PartID = ?').get(part.id).Stock, 12, 'the count is saved');

  const after = await (await admin.request('/staff/parts')).text();
  await admin.request(`/staff/parts/${part.id}/stock`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(after), stock: '-3' }),
  });
  assert.equal(app.db.prepare('SELECT Stock FROM Part WHERE PartID = ?').get(part.id).Stock, 12, 'a negative count is refused');
});

test('fitting a part takes it off the shelf', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, c.BranchID AS branchId FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID WHERE s.Status = 'In Progress' LIMIT 1`,
    )
    .get();
  const part = app.db.prepare('SELECT PartID AS id, Name, Stock FROM Part WHERE BranchID = ? AND Stock > 2 ORDER BY PartID LIMIT 1').get(job.branchId);
  const card = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(card), description: part.Name, quantity: '2', unitPrice: '500' }),
  });
  const left = app.db.prepare('SELECT Stock FROM Part WHERE PartID = ?').get(part.id).Stock;
  assert.equal(Number(left), Number(part.Stock) - 2, 'two came off the shelf');
});

test('a part the shelf does not know is not counted as stock', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'In Progress' LIMIT 1`,
    )
    .get();
  const before = app.db.prepare('SELECT COALESCE(SUM(Stock), 0) AS n FROM Part').get().n;
  const card = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(card), description: 'قطعة مش موجودة على الرف', quantity: '1', unitPrice: '100' }),
  });
  const after = app.db.prepare('SELECT COALESCE(SUM(Stock), 0) AS n FROM Part').get().n;
  assert.equal(Number(after), Number(before), 'the shelf is untouched by a part it never held');
});

test('the count never goes below zero', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, c.BranchID AS branchId FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID WHERE s.Status = 'In Progress' LIMIT 1`,
    )
    .get();
  const part = app.db.prepare('SELECT PartID AS id, Name FROM Part WHERE BranchID = ? ORDER BY PartID LIMIT 1').get(job.branchId);
  app.db.prepare('UPDATE Part SET Stock = 1 WHERE PartID = ?').run(part.id);
  const card = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(card), description: part.Name, quantity: '5', unitPrice: '100' }),
  });
  assert.equal(app.db.prepare('SELECT Stock FROM Part WHERE PartID = ?').get(part.id).Stock, 0, 'five fitted from a shelf holding one leaves zero, not minus four');
});
