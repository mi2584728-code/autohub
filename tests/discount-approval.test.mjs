import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 165: a discount past the shop's limit needs a manager.
 *
 * The limit and what happens over it are two settings the owner edits. Under the
 * limit a salesperson sells as usual. Over it, the sale either waits as an
 * approval the manager can say yes to, or is refused outright, depending on the
 * second setting. The manager's yes writes the sale with the numbers the
 * salesperson offered, and a refusal leaves the car on the lot.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  return { app, admin, sales };
}

function setSetting(app, key, value) {
  app.db
    .prepare(
      `INSERT INTO Setting (Key, Value, UpdatedAt) VALUES (?, ?, '2026-12-15 08:00:00')
       ON CONFLICT (Key) DO UPDATE SET Value = excluded.Value`,
    )
    .run(key, String(value));
}

/** A car in the salesperson's branch, available, with a price we can discount from. */
function sellableCar(app) {
  const branch = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  return app.db
    .prepare(
      `SELECT * FROM Car WHERE BranchID = ? AND Status = 'Available'
         AND CarID NOT IN (SELECT CarID FROM DiscountApproval)
       ORDER BY CarID LIMIT 1`,
    )
    .get(branch);
}

async function propose(sales, app, car, amount) {
  const customer = app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const form = await (await sales.request('/staff/sales/new')).text();
  return sales.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(form),
      carId: String(car.CarID),
      customerId: String(customer.CustomerID),
      amount: String(amount),
      paymentMethod: 'Cash',
    }),
  });
}

test('a discount under the limit still sells', async (t) => {
  const { app, sales } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '50000');
  const car = sellableCar(app);
  await propose(sales, app, car, Number(car.Price) - 20000);
  const sale = app.db.prepare('SELECT * FROM Sale WHERE CarID = ? AND VoidedAt IS NULL').get(car.CarID);
  assert.ok(sale, 'the sale was recorded without a manager');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM DiscountApproval WHERE CarID = ?').get(car.CarID).n, 0, 'and nothing was queued');
});

test('a discount over the limit waits for the manager instead of selling', async (t) => {
  const { app, sales, admin } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '25000');
  const car = sellableCar(app);
  const amount = Number(car.Price) - 60000;
  await propose(sales, app, car, amount);

  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ?').get(car.CarID).n, 0, 'no sale was written');
  const approval = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(car.CarID);
  assert.ok(approval, 'the deal waits as an approval');
  assert.equal(approval.Status, 'Pending');
  assert.equal(Number(approval.Amount), amount, 'with the amount that was offered');
  assert.equal(Number(approval.AskingPrice), Number(car.Price), 'and the price it was measured against');
  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(car.CarID).Status, 'Available', 'the car stays on the lot');

  const queue = await (await admin.request('/staff/sales')).text();
  assert.ok(queue.includes('خصومات مستنية موافقتك'), 'the manager sees the queue in Arabic');
  assert.ok(queue.includes('موافق'), 'with a way to say yes');
});

test('the manager approves and the sale is written with the offered numbers', async (t) => {
  const { app, sales, admin } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '25000');
  const car = sellableCar(app);
  const amount = Number(car.Price) - 60000;
  await propose(sales, app, car, amount);
  const approval = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(car.CarID);

  const page = await (await admin.request('/staff/sales')).text();
  await admin.request(`/staff/approvals/${approval.ApprovalID}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), decision: 'approve' }),
  });

  const sale = app.db.prepare('SELECT * FROM Sale WHERE CarID = ? AND VoidedAt IS NULL').get(car.CarID);
  assert.ok(sale, 'the sale exists after the approval');
  assert.equal(Number(sale.Amount), amount, 'at the amount the salesperson offered');
  const after = app.db.prepare('SELECT * FROM DiscountApproval WHERE ApprovalID = ?').get(approval.ApprovalID);
  assert.equal(after.Status, 'Approved');
  assert.equal(Number(after.SaleID), Number(sale.SaleID), 'and the approval points at the sale it became');
});

test('a rejection leaves the car where it is', async (t) => {
  const { app, sales, admin } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '25000');
  const car = sellableCar(app);
  await propose(sales, app, car, Number(car.Price) - 60000);
  const approval = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(car.CarID);

  const page = await (await admin.request('/staff/sales')).text();
  await admin.request(`/staff/approvals/${approval.ApprovalID}/reject`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), decision: 'reject', note: 'الخصم كبير' }),
  });

  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ?').get(car.CarID).n, 0, 'no sale');
  const after = app.db.prepare('SELECT * FROM DiscountApproval WHERE ApprovalID = ?').get(approval.ApprovalID);
  assert.equal(after.Status, 'Rejected');
  assert.equal(after.Note, 'الخصم كبير', 'and the reason is kept');
  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(car.CarID).Status, 'Available');
});

test('with the setting on refuse, an over-limit discount is blocked outright', async (t) => {
  const { app, sales } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '25000');
  setSetting(app, 'discount.overLimit', 'refuse');
  const car = sellableCar(app);
  await propose(sales, app, car, Number(car.Price) - 60000);

  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ?').get(car.CarID).n, 0, 'no sale');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM DiscountApproval WHERE CarID = ?').get(car.CarID).n, 0, 'and nothing was queued');
  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(car.CarID).Status, 'Available');
});

test('an employee cannot approve a discount, and the owner does not need to ask', async (t) => {
  const { app, sales, admin } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '25000');

  // A deal already waiting, written straight in, so this test is about who may
  // say yes rather than about how the queue got there.
  const car = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();
  const customer = app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const employee = app.db.prepare('SELECT EmployeeID FROM StaffAccount WHERE Email = ?').get(ACCOUNTS.sales.email).EmployeeID;
  const inserted = app.db
    .prepare(
      `INSERT INTO DiscountApproval (CarID, CustomerID, EmployeeID, AskingPrice, Amount, PaymentMethod, Status, RequestedAt)
       VALUES (?, ?, ?, ?, ?, 'Cash', 'Pending', '2026-12-15 08:00')`,
    )
    .run(car.CarID, customer.CustomerID, employee, Number(car.Price), Number(car.Price) - 60000);
  const approvalId = Number(inserted.lastInsertRowid);

  const page = await (await sales.request('/staff/sales')).text();
  assert.ok(!page.includes('خصومات مستنية موافقتك'), 'the queue is not the salesperson\'s');
  await sales.request(`/staff/approvals/${approvalId}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), decision: 'approve' }),
  });
  assert.equal(
    app.db.prepare('SELECT Status FROM DiscountApproval WHERE ApprovalID = ?').get(approvalId).Status,
    'Pending',
    'the employee could not approve it',
  );

  // The owner selling the same car himself is not stopped by the limit.
  const adminForm = await (await admin.request('/staff/sales/new')).text();
  await admin.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(adminForm),
      carId: String(car.CarID),
      customerId: String(customer.CustomerID),
      amount: String(Number(car.Price) - 60000),
      paymentMethod: 'Cash',
    }),
  });
  assert.ok(
    app.db.prepare('SELECT * FROM Sale WHERE CarID = ? AND VoidedAt IS NULL').get(car.CarID),
    'the owner sells without asking himself',
  );
});

test('the words name the owner, because the owner is who can approve', async (t) => {
  // The flash used to say "have a manager record the sale themselves". The
  // manager role is read-only on money (cars and their photos are theirs), so
  // a salesperson following that advice asked someone who could not do it, and
  // the queue is only on the owner's page.
  const { app, sales, admin } = await ready(t);
  setSetting(app, 'discount.approvalLimit', '25000');
  setSetting(app, 'discount.overLimit', 'approval');
  const car = sellableCar(app);
  await propose(sales, app, car, Number(car.Price) - 60000);

  const page = await (await sales.request('/staff/sales')).text();
  // The session reads in Arabic, so the flash arrives translated. Read the flash
  // itself, not the page: the commission note also says "the owner".
  const flash = /class="flash[^"]*"[^>]*>([\s\S]{0,240}?)</.exec(page);
  assert.ok(flash, 'the flash is on the page');
  const said = flash[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.ok(said.startsWith('البيعة اتبعتت لموافقة صاحب المعرض'), `the flash names the owner, not a manager: ${said}`);
  assert.ok(!said.includes('المدير'), 'and not a role that cannot approve it');

  const approval = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(car.CarID);
  assert.ok(approval, 'the deal is waiting');
  const ownerPage = await (await admin.request('/staff/sales')).text();
  assert.ok(ownerPage.includes('خصومات مستنية موافقتك'), "the queue is on the owner's page, in Arabic");
});

test('the settings label names the owner too, not a role that cannot approve', async (t) => {
  // The flash and the document were corrected on 22 Dec; the label over the
  // discount limit on the settings page still said "needs a manager", which is
  // the same wrong advice in a second place. The label is the setting's name in
  // the shop's own words, so it has to name the person who can say yes.
  const app = await startApp();
  t.after(() => app.close());

  const english = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const settings = await (await english.request('/admin/settings')).text();
  assert.ok(settings.includes('Discount over this amount needs the owner (EGP, empty = no limit)'), 'the label names the owner');
  assert.ok(!settings.includes('needs a manager'), 'and not a role that cannot approve a discount');

  const arabic = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const arabicSettings = await (await arabic.request('/admin/settings')).text();
  assert.ok(arabicSettings.includes('محتاج المالك'), 'the Arabic label names the owner as well');
  assert.ok(!arabicSettings.includes('محتاج مدير'), 'no Arabic label still sends anyone to a manager');
});

test('a manager records a sale and approves the desk\'s discount, but not their own', async (t) => {
  // 507 (the owner's call, 23 Dec): a manager is no longer read-only on money.
  // The control is the trail, not the refusal: the desk's over-limit deal waits,
  // a manager says yes to it, and their own over-limit deal goes to the owner,
  // because nobody approves their own discount.
  const app = await startApp();
  t.after(() => app.close());
  setSetting(app, 'discount.approvalLimit', '25000');
  setSetting(app, 'discount.overLimit', 'approval');
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const who = app.db
    .prepare('SELECT e.EmployeeID AS EmployeeID, e.BranchID AS BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.manager.email);

  // The desk proposes, the manager approves: the sale is written with the
  // numbers that were offered, and the log carries the manager's name.
  const deskCar = app.db
    .prepare("SELECT * FROM Car WHERE Status = 'Available' AND BranchID = ? AND CarID NOT IN (SELECT CarID FROM DiscountApproval) ORDER BY CarID LIMIT 1")
    .get(who.BranchID);
  assert.ok(deskCar, 'the manager branch has a car to sell');
  const proposed = await propose(sales, app, deskCar, Number(deskCar.Price) - 60000);
  assert.equal(proposed.status, 303, 'the desk records the sale');
  const waiting = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(deskCar.CarID);
  assert.ok(waiting, 'the discount over the limit waits for a yes');

  const queue = await (await manager.request('/staff/sales')).text();
  const decided = await manager.request(`/staff/approvals/${waiting.ApprovalID}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: /name="_csrf" value="([^"]+)"/.exec(queue)[1], decision: 'approve' }),
  });
  assert.equal(decided.status, 303, 'the manager answers the queue');
  const sale = app.db.prepare('SELECT * FROM Sale WHERE CarID = ?').get(deskCar.CarID);
  assert.ok(sale, 'the sale is written once the manager says yes');
  assert.equal(sale.Amount, Number(deskCar.Price) - 60000, 'with the numbers that were offered');
  const line = app.db
    .prepare("SELECT * FROM ActivityLog WHERE Action LIKE 'Discount%' AND Details LIKE ? ORDER BY LogID DESC LIMIT 1")
    .get(`%${waiting.ApprovalID}%`);
  assert.ok(line, 'the approval leaves a line');
  assert.equal(line.ActorID, who.EmployeeID, 'with the manager on it');

  // The manager's own over-limit deal queues, and they cannot sign it off.
  const ownCar = app.db
    .prepare("SELECT * FROM Car WHERE Status = 'Available' AND BranchID = ? AND CarID NOT IN (SELECT CarID FROM DiscountApproval) ORDER BY CarID LIMIT 1")
    .get(who.BranchID);
  assert.ok(ownCar, 'there is a second car for the manager to sell');
  await propose(manager, app, ownCar, Number(ownCar.Price) - 60000);
  const mine = app.db.prepare('SELECT * FROM DiscountApproval WHERE CarID = ?').get(ownCar.CarID);
  assert.ok(mine, 'the manager own deal waits like everyone else');
  const ownQueue = await (await manager.request('/staff/sales')).text();
  await manager.request(`/staff/approvals/${mine.ApprovalID}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: /name="_csrf" value="([^"]+)"/.exec(ownQueue)[1], decision: 'approve' }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ?').get(ownCar.CarID).n, 0, 'a manager cannot approve their own discount');
  assert.equal(
    app.db.prepare('SELECT Status FROM DiscountApproval WHERE ApprovalID = ?').get(mine.ApprovalID).Status,
    'Pending',
    'it is still waiting for the owner',
  );

  // And the owner can finish it.
  const ownerQueue = await (await admin.request('/staff/sales')).text();
  await admin.request(`/staff/approvals/${mine.ApprovalID}/approve`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: /name="_csrf" value="([^"]+)"/.exec(ownerQueue)[1], decision: 'approve' }),
  });
  assert.ok(app.db.prepare('SELECT * FROM Sale WHERE CarID = ?').get(ownCar.CarID), 'the owner approves it');
});
