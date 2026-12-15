import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 145 and 146: one car, one sale.
 *
 * 145 is the queue: opening the sale form for a car claims it for ten minutes,
 * and the second person to open it is told who is already selling it. 146 is the
 * floor under it: the insert only lands while the car is still sellable, so even
 * a race that slips past the claim cannot write two sales for one car.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

/** A car in the sales employee's branch, available, and its customer. */
function pickCar(app, branchId = null) {
  const sql = branchId
    ? "SELECT CarID, Price, BranchID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL AND BranchID = ? ORDER BY CarID LIMIT 1"
    : "SELECT CarID, Price, BranchID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT 1";
  return branchId ? app.db.prepare(sql).get(branchId) : app.db.prepare(sql).get();
}

const branchOf = (app, email) =>
  app.db.prepare('SELECT e.BranchID FROM StaffAccount sa JOIN Employee e ON e.EmployeeID = sa.EmployeeID WHERE sa.Email = ?').get(email)
    .BranchID;

const customerId = (app) =>
  app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get().CustomerID;

const salesFor = (app, carId) => app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ?').get(carId).n;

test('the second person to open the sale form is told who has the car', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branch = branchOf(app, ACCOUNTS.sales.email);
  const car = pickCar(app, branch);
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const first = await (await sales.request(`/staff/sales/new?car=${car.CarID}`)).text();
  assert.ok(!first.includes('بيبيع العربية دي دلوقتي'), 'the first one to open it is not warned');

  const second = await (await admin.request(`/staff/sales/new?car=${car.CarID}`)).text();
  assert.ok(second.includes('بيبيع العربية دي دلوقتي'), 'the second is told, in Arabic');
  assert.ok(second.includes('كريم') || second.includes('Karim'), 'and who it is');

  // The second one can still try: the sale itself refuses, and says why.
  const csrf = csrfOf(second);
  await admin.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, carId: String(car.CarID), customerId: String(customerId(app)), amount: String(car.Price), paymentMethod: 'Cash' }),
  });
  assert.equal(salesFor(app, car.CarID), 0, 'no sale was written while someone else holds the car');
  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(car.CarID).Status, 'Available', 'and the car is untouched');

  // The holder sells it, and the claim goes with it.
  const mine = await (await sales.request(`/staff/sales/new?car=${car.CarID}`)).text();
  const csrf2 = csrfOf(mine);
  await sales.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf2, carId: String(car.CarID), customerId: String(customerId(app)), amount: String(car.Price), paymentMethod: 'Cash' }),
  });
  assert.equal(salesFor(app, car.CarID), 1, 'the holder sells it');
  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(car.CarID).Status, 'Sold', 'and the car is sold');
});

test('a car that is not for sale cannot be sold, whatever the form says', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = pickCar(app);
  const sold = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Sold' LIMIT 1").get();
  const csrf = csrfOf(await (await admin.request('/staff/sales/new')).text());
  const sell = (carId) =>
    admin.request('/staff/sales', {
      method: 'POST',
      body: new URLSearchParams({ _csrf: csrf, carId: String(carId), customerId: String(customerId(app)), amount: String(car.Price), paymentMethod: 'Cash' }),
    });

  // A car the showroom already sold: the seed sold it, so it has its one sale.
  const soldBefore = salesFor(app, sold.CarID);
  await sell(sold.CarID);
  assert.equal(salesFor(app, sold.CarID), soldBefore, 'a sold car takes no second sale');
  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(sold.CarID).Status, 'Sold', 'and stays sold');

  // The same submit twice for one available car: the second changes nothing.
  await sell(car.CarID);
  assert.equal(salesFor(app, car.CarID), 1, 'the first sale lands');
  await sell(car.CarID);
  assert.equal(salesFor(app, car.CarID), 1, 'the second is refused');
});

test('a sale cancels the bookings the car was holding', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = pickCar(app);
  const customer = customerId(app);

  // A pending request and a confirmed drive on the same car.
  app.db
    .prepare('INSERT INTO PurchaseRequest (CarID, CustomerID, EmployeeID, Amount, PaymentMethod, RequestedAt, Status) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(car.CarID, customer, 1, car.Price, 'Cash', '2026-12-10 10:00', 'Pending');
  app.db
    .prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)')
    .run(car.CarID, customer, '2026-12-20 11:00', 'Confirmed');

  const csrf = csrfOf(await (await admin.request('/staff/sales/new')).text());
  await admin.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, carId: String(car.CarID), customerId: String(customer), amount: String(car.Price), paymentMethod: 'Cash' }),
  });

  assert.equal(app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(car.CarID).Status, 'Sold');
  assert.equal(
    app.db.prepare("SELECT Status FROM TestDrive WHERE CarID = ?").get(car.CarID).Status,
    'Cancelled',
    'the test drive on that car is cancelled',
  );
  assert.equal(
    app.db.prepare('SELECT Status FROM PurchaseRequest WHERE CarID = ?').get(car.CarID).Status,
    'Cancelled',
    'and so is the request',
  );
});
