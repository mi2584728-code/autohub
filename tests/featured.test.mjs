import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 114: a car the showroom wants first.
 *
 * The flag is showroom-wide: a customer browsing the catalogue does not think in
 * branches, so a featured car heads the whole showroom and every filtered view
 * it belongs to. Who may set it follows the branch, like every other staff
 * action: an employee only on their own branch's cars.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

/**
 * 251: the staff list prints fifty cars a page, so a car found by its id in the
 * database is not on page one. This walks the pages until the row shows up,
 * which also proves the pager reaches every car.
 */
async function staffPageWith(admin, carId) {
  // The walk stops at the page whose Next button is disabled, so it is bounded by
  // the list itself and does not depend on how the pager words its count.
  for (let page = 1; page <= 400; page += 1) {
    const html = await (await admin.request(`/staff/cars?page=${page}`)).text();
    if (html.includes(`/staff/cars/${carId}/edit`)) return html;
    if (/class="page-btn is-disabled"[^>]*>(?:Next|التالي)</.test(html)) break;
  }
  return '';
}

test('a manager features a car and it heads the catalogue', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // A car that is not already at the top of the newest-first order.
  const car = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID ASC LIMIT 1").get();
  const staffHtml = await (await admin.request('/staff/cars')).text();
  const response = await admin.request(`/staff/cars/${car.CarID}/feature`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(staffHtml) }),
  });
  assert.equal(response.status, 303, 'the toggle answers with a redirect');
  assert.equal(app.db.prepare('SELECT Featured FROM Car WHERE CarID = ?').get(car.CarID).Featured, 1, 'the flag is set');

  // The catalogue puts it first, and the public page says so.
  const catalogue = await (await client(app.base).request('/cars')).text();
  const firstCard = /<article class="car-card[\s\S]*?<\/article>/.exec(catalogue)[0];
  assert.ok(firstCard.includes(`/cars/${car.CarID}`), 'the featured car is the first card');

  const detail = await (await client(app.base).request(`/cars/${car.CarID}`)).text();
  assert.ok(detail.includes('مميزة'), 'the car page says it is featured, in Arabic');

  // The staff list shows it too, on the page it lands on, and offers the way back.
  const after = await staffPageWith(admin, car.CarID);
  assert.ok(after, 'the staff list reaches the car');
  assert.ok(after.includes('مميزة'), 'the staff list marks it');
  assert.ok(after.includes('إلغاء التمييز'), 'the staff list offers to unfeature it');
});

test('a filtered view keeps its featured car first, and the flag can be taken back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const car = app.db.prepare("SELECT * FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID ASC LIMIT 1").get();
  app.db.prepare('UPDATE Car SET Featured = 1 WHERE CarID = ?').run(car.CarID);

  const brand = car.Brand;
  const filtered = await (await client(app.base).request(`/cars?brand=${encodeURIComponent(brand)}`)).text();
  const firstCard = /<article class="car-card[\s\S]*?<\/article>/.exec(filtered)[0];
  assert.ok(firstCard.includes(`/cars/${car.CarID}`), 'the featured car heads its own brand too');

  const staffHtml = await (await admin.request('/staff/cars')).text();
  await admin.request(`/staff/cars/${car.CarID}/feature`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(staffHtml) }),
  });
  assert.equal(app.db.prepare('SELECT Featured FROM Car WHERE CarID = ?').get(car.CarID).Featured, 0, 'the toggle takes it back');
});

test('an employee cannot feature a car from another branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const employee = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const mine = app.db.prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?').get(ACCOUNTS.sales.email).BranchID;
  const other = app.db.prepare('SELECT * FROM Car WHERE BranchID <> ? AND DeletedAt IS NULL LIMIT 1').get(mine);
  assert.ok(other, 'there is a car in another branch');

  const staffHtml = await (await employee.request('/staff/cars')).text();
  const response = await employee.request(`/staff/cars/${other.CarID}/feature`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(staffHtml) }),
  });
  assert.equal(response.status, 404, 'another branch is not theirs to touch');
  assert.equal(app.db.prepare('SELECT Featured FROM Car WHERE CarID = ?').get(other.CarID).Featured, 0, 'nothing changed');

  // Their own branch's cars are theirs to feature.
  const ours = app.db.prepare('SELECT * FROM Car WHERE BranchID = ? AND DeletedAt IS NULL LIMIT 1').get(mine);
  const ok = await employee.request(`/staff/cars/${ours.CarID}/feature`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(staffHtml) }),
  });
  assert.equal(ok.status, 303);
  assert.equal(app.db.prepare('SELECT Featured FROM Car WHERE CarID = ?').get(ours.CarID).Featured, 1);
});
