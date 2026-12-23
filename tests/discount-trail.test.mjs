import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 508: the trail is on the page where the decision is taken.
 *
 * 507 let a manager approve a discount, and the control that makes that safe is
 * the record of who said yes. A control nobody can see is not a control, so the
 * queue card carries the decided deals too, with the name of the person who
 * decided and the day, and a manager sees the same card the owner sees.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function setSetting(app, key, value) {
  app.db
    .prepare(
      `INSERT INTO Setting (Key, Value, UpdatedAt) VALUES (?, ?, '2026-12-23 09:00:00')
       ON CONFLICT (Key) DO UPDATE SET Value = excluded.Value`,
    )
    .run(key, String(value));
}

async function proposeFor(t, who, { over = true } = {}) {
  const app = await startApp();
  t.after(() => app.close());
  setSetting(app, 'discount.approvalLimit', '25000');
  setSetting(app, 'discount.overLimit', 'approval');
  const account = who === 'manager' ? ACCOUNTS.manager : ACCOUNTS.sales;
  const staff = await login(app.base, account.email, account.password);
  const me = app.db
    .prepare('SELECT e.EmployeeID AS EmployeeID, e.BranchID AS BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(account.email);
  const car = app.db
    .prepare("SELECT * FROM Car WHERE Status = 'Available' AND BranchID = ? AND CarID NOT IN (SELECT CarID FROM DiscountApproval) ORDER BY CarID LIMIT 1")
    .get(me.BranchID);
  const customer = app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const form = await (await staff.request('/staff/sales/new')).text();
  await staff.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(form),
      carId: String(car.CarID),
      customerId: String(customer.CustomerID),
      amount: String(Number(car.Price) - (over ? 60000 : 1000)),
      paymentMethod: 'Cash',
    }),
  });
  return { app, staff, me, car };
}

test('a decided discount shows who decided it, and a manager sees the card too', async (t) => {
  const { app, car } = await proposeFor(t, 'sales');
  const approval = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(car.CarID);
  assert.ok(approval, 'the deal is waiting');

  const manager = await useEnglish(await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password));
  const queue = await (await manager.request('/staff/sales')).text();
  assert.ok(queue.includes('Discounts waiting for you'), 'a manager sees the queue now that they can answer it');

  await manager.request(`/staff/approvals/${approval.ApprovalID}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(queue), decision: 'approve' }),
  });

  const after = await (await manager.request('/staff/sales')).text();
  assert.ok(after.includes('Discounts already decided'), 'the card carries the decided deals');
  const decidedBy = app.db
    .prepare('SELECT Name FROM Employee WHERE EmployeeID = (SELECT DecidedBy FROM DiscountApproval WHERE ApprovalID = ?)')
    .get(approval.ApprovalID).Name;
  assert.ok(after.includes(decidedBy), `the decider is named on the page: ${decidedBy}`);
  assert.ok(after.includes('Approved'), 'and the decision reads as approved');

  // The same decision is in the activity log, so the page and the log agree.
  const line = app.db
    .prepare("SELECT * FROM ActivityLog WHERE Action LIKE 'Discount%' AND Details LIKE ? ORDER BY LogID DESC LIMIT 1")
    .get(`%${approval.ApprovalID}%`);
  assert.ok(line, 'the log has the line');
});

test('a rejected discount is on the page with the person who refused it', async (t) => {
  const { app, car } = await proposeFor(t, 'sales');
  const approval = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(car.CarID);
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const queue = await (await admin.request('/staff/sales')).text();
  await admin.request(`/staff/approvals/${approval.ApprovalID}/reject`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(queue), decision: 'reject' }),
  });

  const after = await (await admin.request('/staff/sales')).text();
  assert.ok(after.includes('Rejected'), 'the refusal is on the page');
  const owner = app.db.prepare('SELECT Name FROM Employee WHERE EmployeeID = (SELECT DecidedBy FROM DiscountApproval WHERE ApprovalID = ?)').get(approval.ApprovalID).Name;
  assert.ok(after.includes(owner), 'with the name of the person who refused it');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ?').get(car.CarID).n, 0, 'and nothing was sold');
});

test('a salesperson does not see the approval card at all', async (t) => {
  const { app, staff } = await proposeFor(t, 'sales');
  const page = await useEnglish(staff);
  const salesPage = await (await page.request('/staff/sales')).text();
  assert.ok(!salesPage.includes('Discounts waiting for you'), 'the queue belongs to the people who decide');
  assert.ok(!salesPage.includes('Discounts already decided'), 'and so does the trail');
  assert.ok(app.db.prepare('SELECT COUNT(*) AS n FROM DiscountApproval').get().n > 0, 'while the deal itself is waiting');
});
