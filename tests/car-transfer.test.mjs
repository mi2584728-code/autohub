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
