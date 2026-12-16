import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 211: the customer agrees to extra work before it is charged.
 *
 * A workshop that finds more to do asks first. The line is on the job card from
 * the moment it is written, it is shown as waiting, and it stays out of the total
 * until the customer says yes - so the sheet a customer signs never carries a
 * charge they have not agreed to.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

/** The demo customer. */
function demoCustomer(app) {
  return app.db.prepare('SELECT CustomerID AS id FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email);
}

/**
 * An open job on a car the demo customer owns, so their account has something to
 * answer. The seed's open jobs belong to other customers, and a test that reached
 * into one of those would be answering on someone else's behalf - which is the
 * last test in this file.
 */
function openJobForCustomer(app, customerId) {
  const car = app.db.prepare('SELECT CarID AS id FROM LiveSale WHERE CustomerID = ? LIMIT 1').get(customerId);
  assert.ok(car, 'the customer owns a car');
  const when = new Date().toISOString();
  const id = Number(
    app.db
      .prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)')
      .run(car.id, customerId, when, 'Brake check', 0).lastInsertRowid,
  );
  app.db.prepare("INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, 'In Progress', ?)").run(id, when);
  return app.db.prepare('SELECT MaintenanceID AS id, Cost AS cost FROM Maintenance WHERE MaintenanceID = ?').get(id);
}

test('extra work waits for the customer and stays out of the total', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // A job that belongs to the demo customer's account.
  const customer = demoCustomer(app);
  assert.ok(customer, 'the demo customer exists');
  const job = openJobForCustomer(app, customer.id);

  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/adjustments`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), amount: '900', reason: 'Extra: front wheel bearing' }),
  });

  const waiting = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(waiting.Cost), Number(job.cost), 'the total has not moved');

  const card = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(card, /بانتظار موافقة العميل/, 'the card says the charge is waiting');
  assert.ok(card.includes('Extra: front wheel bearing'), 'and names the work');
});

test('the customer approves it, and only then is it charged', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const customer = demoCustomer(app);
  const job = openJobForCustomer(app, customer.id);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/adjustments`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), amount: '900', reason: 'Extra: front wheel bearing' }),
  });
  const row = app.db.prepare('SELECT AdjustmentID AS id FROM JobAdjustment WHERE MaintenanceID = ? AND ApprovedAt IS NULL').get(job.id);

  const buyer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await buyer.request('/account')).text();
  assert.match(account, /شغل إضافي مستني ردك/, 'the account asks the customer');
  assert.ok(account.includes('Extra: front wheel bearing'), 'and names the work');
  assert.ok(account.includes('موافق'), 'with a way to agree');

  await buyer.request(`/account/service-approvals/${row.id}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  const after = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(after.Cost), Number(job.cost) + 900, 'now the total carries it');
});

test('declining takes the line away and charges nothing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const customer = demoCustomer(app);
  const job = openJobForCustomer(app, customer.id);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/adjustments`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), amount: '900', reason: 'Extra: front wheel bearing' }),
  });
  const row = app.db.prepare('SELECT AdjustmentID AS id FROM JobAdjustment WHERE MaintenanceID = ? AND ApprovedAt IS NULL').get(job.id);

  const buyer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await buyer.request('/account')).text();
  await buyer.request(`/account/service-approvals/${row.id}/decline`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  const gone = app.db.prepare('SELECT COUNT(*) AS n FROM JobAdjustment WHERE AdjustmentID = ?').get(row.id).n;
  assert.equal(Number(gone), 0, 'the line is gone');
  const after = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(after.Cost), Number(job.cost), 'and the total never moved');
});

test("one customer cannot answer another customer's approval", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const other = app.db
    .prepare('SELECT CustomerID AS id FROM Customer WHERE Email <> ? ORDER BY CustomerID LIMIT 1')
    .get(ACCOUNTS.customer.email);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.CustomerID = ? AND COALESCE(s.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get(other.id);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/adjustments`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), amount: '900', reason: 'Extra: front wheel bearing' }),
  });
  const row = app.db.prepare('SELECT AdjustmentID AS id FROM JobAdjustment WHERE MaintenanceID = ? AND ApprovedAt IS NULL').get(job.id);

  const buyer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await buyer.request('/account')).text();
  const response = await buyer.request(`/account/service-approvals/${row.id}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  assert.equal(response.status, 404, "another customer's approval is not theirs to answer");
  const still = app.db.prepare('SELECT ApprovedAt FROM JobAdjustment WHERE AdjustmentID = ?').get(row.id);
  assert.equal(still.ApprovedAt, null, 'and it is still waiting');
});
