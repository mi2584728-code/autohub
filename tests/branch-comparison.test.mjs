/**
 * 447: two branches on one chart.
 *
 * The reports page already listed every branch's revenue in a table, and a
 * manager comparing two of them read two rows and subtracted in their head. The
 * chart puts the two on one scale, and the table under it repeats the same
 * figures so the drawing can be checked rather than trusted.
 *
 * The page also says what it counts: the demo database only holds sales from
 * August 2026, so a month before that is empty because nothing was recorded
 * there, not because the chart is broken.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/** Two cars in two different branches, and a sale on each in the same month. */
function salesInTwoBranches(db, month) {
  const cars = db
    .prepare(
      `SELECT CarID, BranchID FROM Car WHERE DeletedAt IS NULL AND BranchID IN
         (SELECT BranchID FROM Car WHERE DeletedAt IS NULL GROUP BY BranchID)
       GROUP BY BranchID ORDER BY BranchID LIMIT 2`,
    )
    .all();
  assert.equal(cars.length, 2, 'the demo has cars in at least two branches');
  const customer = db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const employee = db.prepare("SELECT EmployeeID FROM Employee WHERE Role = 'Sales Employee' ORDER BY EmployeeID LIMIT 1").get();
  const insert = db.prepare(
    `INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod)
     VALUES (?, ?, ?, ?, ?, 'Cash')`,
  );
  insert.run(cars[0].CarID, customer.CustomerID, employee.EmployeeID, `${month}-15 10:00:00`, 5000000);
  insert.run(cars[1].CarID, customer.CustomerID, employee.EmployeeID, `${month}-16 10:00:00`, 2000000);
  return cars;
}

test('447: the chart and its table show the same two branches, month by month', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const month = db.prepare("SELECT strftime('%Y-%m', 'now') AS m").get().m;
  const cars = salesInTwoBranches(db, month);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Freports');

  const html = await (await admin.request(`/staff/reports?a=${cars[0].BranchID}&b=${cars[1].BranchID}`)).text();
  const section = html.slice(html.indexOf('id="compare-branches"'));
  assert.ok(section, 'the comparison card is on the page');

  const names = cars.map((car) => db.prepare('SELECT Name FROM Branch WHERE BranchID = ?').get(car.BranchID).Name);
  for (const name of names) assert.ok(section.includes(name), `the key names ${name}`);

  // What the month holds, read straight from the rows the page read, so the
  // assertion is "the page equals its rows" rather than a number typed here.
  const total = (branchId) =>
    Number(
      db
        .prepare(
          `SELECT COALESCE(SUM(s.Amount), 0) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
           WHERE c.BranchID = ? AND s.SaleDate >= ? AND s.SaleDate < ?`,
        )
        .get(branchId, `${month}-01`, `${month}-31 23:59:59`).n,
    );
  const [left, right] = [total(cars[0].BranchID), total(cars[1].BranchID)];
  const label = html.match(/<tr><td>(\w{3} \d{4})<\/td><td class="num">EGP -?[\d,]+<\/td><td class="num">EGP -?[\d,]+<\/td><td class="num">EGP -?[\d,]+<\/td><\/tr>/)[1];
  const row = section
    .match(/<tr><td>[^<]+<\/td><td class="num">EGP -?[\d,]+<\/td><td class="num">EGP -?[\d,]+<\/td><td class="num">EGP -?[\d,]+<\/td><\/tr>/g)
    .find((line) => line.includes(label));
  const cells = [...row.matchAll(/EGP (-?[\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
  assert.equal(label, 'Dec 2026', 'the newest month is the first row');
  assert.deepEqual(cells.slice(0, 2), [left, right], 'the table matches the sales the database holds');
  assert.equal(cells[2], left - right, 'and the difference is the two subtracted, signed');
  assert.ok(section.includes(left.toLocaleString('en-US')), 'the chart draws the same figure as a plain number');

  // A number is a claim: the card says what it counts and where the data starts.
  assert.match(section, /Each pair of bars counts the live sales dated inside that Cairo month/, 'the note says what the bars count');
  assert.match(section, /The demo's recorded sales start in August 2026/, 'and says where the recorded sales begin');
});

test('447: the card opens on the two branches that took the most', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Freports');

  const top = db
    .prepare(
      `SELECT b.BranchID, b.Name, COALESCE(SUM(s.Amount), 0) AS Revenue
       FROM Branch b LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN LiveSale s ON s.CarID = c.CarID
       GROUP BY b.BranchID ORDER BY Revenue DESC LIMIT 2`,
    )
    .all();
  const html = await (await admin.request('/staff/reports')).text();
  const section = html.slice(html.indexOf('id="compare-branches"'));
  const picked = [...section.matchAll(/<option value="(\d+)" selected>/g)].map((m) => Number(m[1]));
  assert.deepEqual(picked, top.map((row) => row.BranchID), 'the two best-selling branches are already chosen');
});

test('447: the comparison reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fstaff%2Freports');

  const html = await (await admin.request('/staff/reports')).text();
  assert.match(html, /فرعان في رسم واحد/, 'the card heading is Arabic');
  assert.match(html, /كل زوج أعمدة يحسب المبيعات المسجلة/, 'and so is the note under it');
  assert.ok(!/Each pair of bars counts/.test(html), 'no English note left behind');
});
