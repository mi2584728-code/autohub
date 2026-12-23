import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * The manager's pen is the cars.
 *
 * The owner settled this: a manager edits a car and manages its photos, inside
 * their own branch, and everything else stays refused - so the reports remain a
 * place a manager reads. The list of addresses that allows is in
 * src/permissions.js; this walks the ones either side of it.
 */

const csrfOf = (html) => (/name="_csrf" value="([^"]+)"/.exec(html) || [])[1];

/** Every field the form would send, so the post is the one the page makes. */
function fieldsOf(html) {
  const body = new URLSearchParams();
  for (const input of html.matchAll(/<input\b[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(input[0]);
    const value = /value="([^"]*)"/.exec(input[0]);
    const type = /type="([^"]*)"/.exec(input[0]);
    if (!name || !value) continue;
    if (type && /file|submit|button/.test(type[1])) continue;
    body.set(name[1], value[1].replace(/&amp;/g, '&'));
  }
  for (const select of html.matchAll(/<select\b[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const chosen = /<option[^>]*value="([^"]*)"[^>]*selected/.exec(select[2]) || /<option[^>]*value="([^"]*)"/.exec(select[2]);
    if (chosen) body.set(select[1], chosen[1]);
  }
  return body;
}

test('a manager edits a car in their own branch, and the page offers it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);

  const branch = app.db
    .prepare('SELECT e.BranchID FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID WHERE sa.Email = ?')
    .get(ACCOUNTS.manager.email).BranchID;
  const mine = app.db
    .prepare("SELECT CarID, Price FROM Car WHERE BranchID = ? AND DeletedAt IS NULL AND Status = 'Available' ORDER BY CarID LIMIT 1")
    .get(branch);
  const theirs = app.db
    .prepare("SELECT CarID FROM Car WHERE BranchID != ? AND DeletedAt IS NULL AND Status = 'Available' ORDER BY CarID LIMIT 1")
    .get(branch);
  assert.ok(mine && theirs, 'the seeded data has a car on each side of the branch line');

  const page = await (await manager.request(`/staff/cars/${mine.CarID}/edit`)).text();
  assert.ok(!/class="btn btn-primary" type="submit"[^>]*disabled/.test(page), 'the save button is live for a manager');
  assert.ok(!/<button disabled class="btn btn-primary" type="submit">/.test(page), 'and it is not the disabled one');
  assert.ok(page.includes('photo-upload'), 'the photo form is on the page');
  assert.ok(page.includes(`/staff/cars/${mine.CarID}/photos`), 'and it posts to this car');

  const body = fieldsOf(page);
  const price = String(Number(mine.Price) + 5000);
  body.set('price', price);
  const response = await manager.request(`/staff/cars/${mine.CarID}`, { method: 'POST', body });
  assert.equal(response.status, 303, 'the edit is accepted');

  const after = app.db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(mine.CarID).Price;
  assert.equal(Number(after), Number(price), 'and it is saved');

  const away = await manager.request(`/staff/cars/${theirs.CarID}/edit`);
  assert.equal(away.status, 404, 'a car in another branch is not the manager\'s to open');
});

test('everything else is still refused, and nothing is written', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n;

  const sales = await (await manager.request('/staff/sales/new')).text();
  const token = csrfOf(sales);
  assert.ok(token, 'the sales page opens for a manager');

  const refused = await manager.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, carId: '1', customerId: '1', amount: '100' }),
  });
  assert.equal(refused.status, 303, 'the sale is refused by sending the person back');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n, before, 'and no sale is written');

  const stock = await manager.request('/staff/inventory/transfer', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, carId: '1', toBranchId: '2' }),
  });
  assert.equal(stock.status, 303, 'moving stock is still refused');
});

test('the list of allowed writes and the matrix agree', async () => {
  const { managerMayWrite, CAPABILITIES } = await import('../src/permissions.js');
  assert.ok(managerMayWrite('POST', '/staff/cars/12'), 'an edit is allowed');
  assert.ok(managerMayWrite('POST', '/staff/cars/12/photos'), 'an upload is allowed');
  assert.ok(managerMayWrite('POST', '/staff/cars/12/photos/order'), 'reordering is allowed');
  assert.ok(managerMayWrite('POST', '/staff/cars/12/photos/7/primary'), 'a main photo is allowed');
  /* 507 (the owner's call, 23 Dec): a manager records a sale and answers the
     discount queue, so those two are allowed now. Everything else stays shut. */
  assert.ok(managerMayWrite('POST', '/staff/sales'), 'recording a sale is allowed');
  assert.ok(managerMayWrite('POST', '/staff/approvals/7/approve'), 'approving a discount is allowed');
  for (const path of ['/staff/inventory/transfer', '/staff/cancellations', '/admin/users', '/staff/cars/12/delete', '/staff/cars', '/staff/duty', '/staff/shift-note']) {
    assert.equal(managerMayWrite('POST', path), false, `${path} stays refused for a manager`);
  }
  assert.equal(managerMayWrite('GET', '/staff/cars/12'), false, 'and only a POST is ever asked about');
  const row = CAPABILITIES.find((r) => r.route === '/staff/cars');
  assert.ok(row.roles.includes('manager'), 'the matrix lists the manager against the cars');
  assert.ok(row.what.includes('a manager edits cars'), 'and says how far that goes');
});
