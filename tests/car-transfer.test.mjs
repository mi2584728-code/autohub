import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 191: a car moving between branches leaves a record.
 *
 * The move itself existed. What was missing was the trail: where the car came
 * from, who moved it and when, readable afterwards instead of only a line in the
 * activity log. A refused move writes nothing.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();
  const target = app.db.prepare('SELECT * FROM Branch WHERE BranchID <> ? ORDER BY BranchID LIMIT 1').get(car.BranchID);
  return { app, admin, car, target };
}

async function arrive(admin, transferId) {
  const page = await (await admin.request('/staff/inventory')).text();
  return admin.request(`/staff/inventory/transfer/${transferId}/arrive`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
}

async function move(admin, carId, branchId) {
  const page = await (await admin.request('/staff/inventory')).text();
  return admin.request('/staff/inventory/transfer', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), carId: String(carId), branchId: String(branchId) }),
  });
}

test('a move is recorded with where it came from, who sent it and when', async (t) => {
  const { app, admin, car, target } = await ready(t);
  const response = await move(admin, car.CarID, target.BranchID);
  assert.equal(response.status, 303, 'the move is accepted');

  const rows = app.db.prepare('SELECT * FROM CarTransfer WHERE CarID = ?').all(car.CarID);
  assert.equal(rows.length, 1, 'one record');
  assert.equal(rows[0].FromBranchID, car.BranchID, 'the branch it left');
  assert.equal(rows[0].ToBranchID, target.BranchID, 'the branch it went to');
  assert.ok(rows[0].ByStaffID, 'and who sent it');
  assert.ok(rows[0].At, 'with a time');
  assert.equal(rows[0].Status, 'In transit', 'and it is on the road until the other branch signs for it');
});

test('the inventory page lists the recent moves, in Arabic and Cairo time', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
  await arrive(admin, app.db.prepare('SELECT TransferID FROM CarTransfer WHERE CarID = ?').get(car.CarID).TransferID);
  const page = await (await admin.request('/staff/inventory')).text();
  assert.ok(page.includes('آخر التحويلات'), 'the card is there');
  assert.ok(page.includes(car.Model), 'the car is named');
  assert.ok(page.includes(target.Name), 'and the branch it went to');
  assert.match(page, /[٠-٩]{1,2}:[٠-٩]{2}/, 'the time is in Arabic digits');
  /* The card's own words read in Arabic: the badge follows the number, and the
     template it came from is gone. A car model is a name, so it may stay Latin. */
  const start = page.indexOf('آخر التحويلات');
  const card = page.slice(start, page.indexOf('</section>', start));
  assert.ok(!/of the last moves/.test(card), 'the badge is not the English template');
  assert.match(card, /(آخر تحويل واحد|آخر تحولين|آخر [٠-٩]+ تحويل)/, 'and it agrees with the number');
  assert.ok(card.includes('من') && card.includes('إلى'), 'the columns are Arabic');
});

test('a refused move writes nothing', async (t) => {
  const { app, admin, car, target } = await ready(t);
  app.db.prepare("UPDATE Car SET Status = 'Reserved' WHERE CarID = ?").run(car.CarID);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM CarTransfer').get().n;
  await move(admin, car.CarID, target.BranchID);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM CarTransfer').get().n, before, 'a reserved car cannot be moved, and no record is written');
});

test('a car on the road is on the sending branch until the other branch signs for it', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);

  /* The car has not changed hands yet, and the page says where it is. */
  assert.equal(app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(car.CarID).BranchID, car.BranchID, 'still on its own branch');
  const page = await (await admin.request('/staff/inventory')).text();
  assert.ok(page.includes('عربيات في الطريق'), 'the transit card is there');
  assert.ok(page.includes('عربية واحدة في الطريق'), 'with one car in it, in Arabic');
  assert.ok(page.includes(car.Model), 'naming the car');
  assert.ok(!page.includes(`<option value="${car.CarID}">`), 'and it is not offered for a second move');

  const transfer = app.db.prepare('SELECT * FROM CarTransfer WHERE CarID = ?').get(car.CarID);
  await arrive(admin, transfer.TransferID);

  assert.equal(app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(car.CarID).BranchID, target.BranchID, 'now it is the other branch\'s car');
  const done = app.db.prepare('SELECT * FROM CarTransfer WHERE TransferID = ?').get(transfer.TransferID);
  assert.equal(done.Status, 'Arrived', 'the record is closed');
  assert.ok(done.ArrivedAt, 'with the time it arrived');
  assert.ok(done.ReceivedBy, 'and who signed for it');

  const after = await (await admin.request('/staff/inventory')).text();
  assert.ok(after.includes('مفيش حاجة في الطريق'), 'the transit card is empty again');
  assert.ok(after.includes(target.Name), 'and the move is in the history');
});

test('a second move of the same car is refused while it is on the road', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
  const other = app.db.prepare('SELECT * FROM Branch WHERE BranchID NOT IN (?, ?) ORDER BY BranchID LIMIT 1').get(car.BranchID, target.BranchID);
  await move(admin, car.CarID, other.BranchID);
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").get(car.CarID).n, 1, 'only the first move stands');
});

/* --- 192: calling a car back ------------------------------------------------ */

async function cancel(admin, transferId, reason) {
  const page = await (await admin.request('/staff/inventory')).text();
  return admin.request(`/staff/inventory/transfer/${transferId}/cancel`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), reason: reason || '' }),
  });
}

test('the sending branch can call the car back, with a reason on the record', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
  const transfer = app.db.prepare("SELECT * FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").get(car.CarID);

  const response = await cancel(admin, transfer.TransferID, 'العميل غيّر رأيه في الفرع');
  assert.equal(response.status, 303, 'the cancel is accepted');
  const row = app.db.prepare('SELECT * FROM CarTransfer WHERE TransferID = ?').get(transfer.TransferID);
  assert.equal(row.Status, 'Cancelled', 'the journey is closed as cancelled');
  assert.ok(row.CancelledAt, 'with a time');
  assert.ok(row.CancelledBy, 'and who cancelled it');
  assert.equal(row.CancelReason, 'العميل غيّر رأيه في الفرع', 'and the reason, in full');
  assert.equal(app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(car.CarID).BranchID, car.BranchID, 'the car never left');

  const page = await (await admin.request('/staff/inventory')).text();
  assert.ok(page.includes('ملغي'), 'the history labels it cancelled');
  assert.ok(page.includes('مفيش حاجة في الطريق'), 'and it is out of the transit card');
});

test('a cancel with no reason is refused', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
  const transfer = app.db.prepare("SELECT * FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").get(car.CarID);
  await cancel(admin, transfer.TransferID, '');
  assert.equal(
    app.db.prepare('SELECT Status FROM CarTransfer WHERE TransferID = ?').get(transfer.TransferID).Status,
    'In transit',
    'without a reason the car stays on the road',
  );
});

test('the receiving branch cannot call the car back', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
  const transfer = app.db.prepare("SELECT * FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").get(car.CarID);

  /* A salesperson at the branch the car is going to. */
  const receiver = app.db
    .prepare("SELECT sa.Email FROM StaffAccount sa JOIN Employee e ON e.EmployeeID = sa.EmployeeID WHERE e.BranchID = ? AND e.Role = 'Sales Employee'")
    .get(target.BranchID);
  assert.ok(receiver, 'the target branch has a salesperson');
  const session = await login(app.base, receiver.Email, 'Sales@123');
  const page = await (await session.request('/staff/inventory')).text();
  const response = await session.request(`/staff/inventory/transfer/${transfer.TransferID}/cancel`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), reason: 'مش عايزينها' }),
  });
  assert.equal(response.status, 303, 'the request is turned away');
  assert.equal(
    app.db.prepare('SELECT Status FROM CarTransfer WHERE TransferID = ?').get(transfer.TransferID).Status,
    'In transit',
    'and the car is still on its way',
  );
});

test('a cancelled car can be sent again', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
  const first = app.db.prepare("SELECT * FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").get(car.CarID);
  await cancel(admin, first.TransferID, 'المخزن امتلا');
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM CarTransfer WHERE CarID = ?').get(car.CarID).n;

  const again = await move(admin, car.CarID, target.BranchID);
  assert.equal(again.status, 303, 'the car can be sent again');
  const open = app.db.prepare("SELECT * FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").all(car.CarID);
  assert.equal(open.length, 1, 'with one open journey');
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM CarTransfer WHERE CarID = ?').get(car.CarID).n,
    before + 1,
    'and the new journey is a new row, the cancelled one still there',
  );
});
