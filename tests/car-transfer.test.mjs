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

async function move(admin, carId, branchId) {
  const page = await (await admin.request('/staff/inventory')).text();
  return admin.request('/staff/inventory/transfer', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), carId: String(carId), branchId: String(branchId) }),
  });
}

test('a move is recorded with where it came from, who did it and when', async (t) => {
  const { app, admin, car, target } = await ready(t);
  const response = await move(admin, car.CarID, target.BranchID);
  assert.equal(response.status, 303, 'the move is accepted');

  const rows = app.db.prepare('SELECT * FROM CarTransfer WHERE CarID = ?').all(car.CarID);
  assert.equal(rows.length, 1, 'one record');
  assert.equal(rows[0].FromBranchID, car.BranchID, 'the branch it left');
  assert.equal(rows[0].ToBranchID, target.BranchID, 'the branch it went to');
  assert.ok(rows[0].ByStaffID, 'and who moved it');
  assert.ok(rows[0].At, 'with a time');

  const after = app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(car.CarID);
  assert.equal(after.BranchID, target.BranchID, 'and the car really moved');
});

test('the inventory page lists the recent moves, in Arabic and Cairo time', async (t) => {
  const { app, admin, car, target } = await ready(t);
  await move(admin, car.CarID, target.BranchID);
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
