import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const time = require('../src/time.js');
const { jobLines } = require('../src/job-costs.js');

/**
 * 205: a job's total is the sum of its lines.
 *
 * The proof this file exists for is the fixture: every job's cost and the five
 * report aggregates were captured on the build before the total became derived.
 * Nothing in the app may move a figure that was there the day before.
 */
const before = JSON.parse(fs.readFileSync(`${root}/tests/fixtures/job-costs-before-205.json`, 'utf8'));

function aggregates(db) {
  const byBranch = db
    .prepare(
      `SELECT b.Name AS label, COALESCE(SUM(m.Cost), 0) AS value
       FROM Branch b LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN Maintenance m ON m.CarID = c.CarID
       GROUP BY b.BranchID ORDER BY value DESC`,
    )
    .all();
  const byMonth = time.monthWindows(6).map((window) => ({
    label: window.key,
    value: db
      .prepare(
        `SELECT COALESCE(SUM(m.Cost), 0) AS value FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
         WHERE m.ServiceDate >= ? AND m.ServiceDate < ?`,
      )
      .get(window.start, window.end).value,
  }));
  const reportByBranch = db
    .prepare(
      `SELECT b.Name, COUNT(m.MaintenanceID) AS Jobs, COALESCE(SUM(m.Cost), 0) AS Cost
       FROM Branch b LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN Maintenance m ON m.CarID = c.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed'
       GROUP BY b.BranchID, b.Name ORDER BY Cost DESC`,
    )
    .all();
  const topServiceCars = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, COUNT(*) AS Jobs, SUM(m.Cost) AS Cost
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed'
       GROUP BY c.CarID, c.Brand, c.Model ORDER BY Cost DESC LIMIT 5`,
    )
    .all();
  const completedTotal = db
    .prepare(
      `SELECT COALESCE(SUM(m.Cost), 0) AS Cost, COUNT(*) AS Jobs
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed'`,
    )
    .get();
  return { dashboardByBranch: byBranch, dashboardByMonth: byMonth, reportByBranch, topServiceCars, completedTotal };
}

test('every job still costs what it cost before the total became derived', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const jobs = app.db.prepare('SELECT MaintenanceID AS id, Cost AS cost FROM Maintenance ORDER BY MaintenanceID').all();
  assert.ok(jobs.length >= before.jobs.length, 'every job that was there is still there');
  for (const expected of before.jobs) {
    const found = jobs.find((job) => job.id === expected.id);
    assert.ok(found, `job ${expected.id} is still there`);
    assert.equal(Number(found.cost), Number(expected.cost), `job ${expected.id} costs what it did`);
  }
});

test('a job total is its labour, its parts and its adjustments added up', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  for (const job of app.db.prepare('SELECT MaintenanceID AS id, Cost AS cost FROM Maintenance').all()) {
    const lines = jobLines(app.db, job.id);
    assert.equal(
      Number(job.cost),
      Number(lines.total),
      `job ${job.id}: the stored total is the sum of the lines`,
    );
  }
});

test('the five reports show the figures they showed before', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A row straight from the driver has a null prototype; the fixture went through
  // JSON, so both sides are compared as plain data.
  const live = JSON.parse(JSON.stringify(aggregates(app.db)));
  /* Four of the five do not care what day it is, so they are compared to the
     frozen capture exactly as before. */
  const { dashboardByMonth, ...stable } = live;
  const { dashboardByMonth: _frozenMonths, ...frozenStable } = before.aggregates;
  assert.deepEqual(stable, frozenStable);
  /* The fifth cannot be: the demo data is seeded at offsets from today, so a job
     seeded forty-seven days back sat in October when the capture was taken and
     sits in November a fortnight later. Comparing the buckets to a frozen list
     made this gate go red on a day when nobody had changed any code, which is
     worse than no gate at all. What is checked instead is what must be true on
     any day: six months ending with this one, none of them negative, and their
     sum equal to the cost of the completed jobs that fall inside those months. */
  assert.equal(dashboardByMonth.length, 6, 'six months are shown');
  const windows = time.monthWindows(6);
  assert.deepEqual(dashboardByMonth.map((row) => row.label), windows.map((w) => w.key), 'the months are the last six, ending with this one');
  for (const row of dashboardByMonth) assert.ok(Number(row.value) >= 0, `${row.label} is not negative`);
  const inside = app.db
    .prepare(
      `SELECT COALESCE(SUM(m.Cost), 0) AS value FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE m.ServiceDate >= ? AND m.ServiceDate < ?`,
    )
    .get(windows[0].start, windows[windows.length - 1].end).value;
  const summed = dashboardByMonth.reduce((total, row) => total + Number(row.value), 0);
  assert.equal(summed, Number(inside), 'the six months add up to the jobs inside them');
});

test('a carried-over line explains where an old typed total went', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A job whose old total its parts did not account for carries one line for the
  // difference, and a reader of the sheet can see that it is one line, not a mystery.
  const { CARRIED_OVER } = require('../src/job-costs.js');
  const carried = app.db.prepare('SELECT MaintenanceID AS id, Amount FROM JobAdjustment WHERE Reason = ?').all(CARRIED_OVER);
  assert.ok(carried.length > 0, 'some jobs carry their old total');
  for (const row of carried) {
    const expected = before.jobs.find((job) => job.id === row.id);
    assert.ok(expected, `job ${row.id} is one of the jobs that predates 205`);
    const labour = Number(app.db.prepare('SELECT LabourHours * LabourRate AS v FROM Maintenance WHERE MaintenanceID = ?').get(row.id).v || 0);
    const others = Number(
      app.db
        .prepare('SELECT COALESCE(SUM(Amount), 0) AS v FROM JobAdjustment WHERE MaintenanceID = ? AND Reason <> ?')
        .get(row.id, CARRIED_OVER).v,
    );
    assert.equal(
      Number(row.Amount),
      Math.round((Number(expected.cost) - Number(expected.partsTotal) - labour - others) * 100) / 100,
      `job ${row.id}: the carried-over line is exactly what its parts, hours and other lines did not explain`,
    );
  }
});

test('a part added on the card moves the total by its line, and removing it puts it back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.Cost AS cost FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE c.DeletedAt IS NULL ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const csrf = /name="_csrf" value="([^"]+)"/.exec(page)[1];

  await admin.request(`/staff/maintenance/${job.id}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, description: 'Air filter', quantity: '3', unitPrice: '200' }),
  });
  let after = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(after.Cost), Number(job.cost) + 600, 'three filters at 200 are on the total');

  const part = app.db.prepare('SELECT PartID FROM JobPart WHERE MaintenanceID = ? ORDER BY PartID DESC LIMIT 1').get(job.id);
  const page2 = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const csrf2 = /name="_csrf" value="([^"]+)"/.exec(page2)[1];
  await admin.request(`/staff/maintenance/${job.id}/parts/${part.PartID}/remove`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf2 }),
  });
  after = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(after.Cost), Number(job.cost), 'and removing it puts the total back');
});

test('hours replace a carried-over line instead of sitting beside it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { setJobLabour, CARRIED_OVER } = require('../src/job-costs.js');
  // A job whose total is explained by a carried-over line, because it predates
  // labour. Recording its hours must replace that line: the same work cannot be
  // charged twice, once as "carried over" and once as hours.
  const job = app.db
    .prepare('SELECT MaintenanceID AS id FROM JobAdjustment WHERE Reason = ? LIMIT 1')
    .get(CARRIED_OVER);
  assert.ok(job, 'the seed has a carried-over line');
  const parts = Number(
    app.db.prepare('SELECT COALESCE(SUM(Quantity * UnitPrice), 0) AS v FROM JobPart WHERE MaintenanceID = ?').get(job.id).v,
  );

  const lines = setJobLabour(app.db, job.id, 3.5, 800);
  const carried = app.db.prepare('SELECT COUNT(*) AS n FROM JobAdjustment WHERE MaintenanceID = ? AND Reason = ?').get(job.id, CARRIED_OVER);
  assert.equal(Number(carried.n), 0, 'the carried-over line is gone');
  assert.equal(lines.labour, 2800, 'three and a half hours at 800');
  assert.equal(lines.total, parts + 2800, 'and the total is labour plus parts');
  const stored = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(stored.Cost), parts + 2800, 'the stored total follows the lines');
});

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('labour is entered as hours and a rate, and the sheet prints the line and the total', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Scheduled' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  const parts = Number(
    app.db.prepare('SELECT COALESCE(SUM(Quantity * UnitPrice), 0) AS v FROM JobPart WHERE MaintenanceID = ?').get(job.id).v,
  );

  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const saved = await admin.request(`/staff/maintenance/${job.id}/labour`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), hours: '1.5', rate: '800' }),
  });
  assert.ok([302, 303].includes(saved.status), 'saving labour redirects back to the card');

  const stored = app.db.prepare('SELECT Cost, LabourHours, LabourRate FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(stored.LabourHours), 1.5, 'the hours are recorded');
  assert.equal(Number(stored.LabourRate), 800, 'and the rate');
  assert.equal(Number(stored.Cost), parts + 1200, 'the total is parts plus an hour and a half');

  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(html, /العمالة/, 'the sheet has a labour row');
  assert.match(html, /الساعات/, 'the form asks for hours');
  assert.match(html, /سعر الساعة/, 'and for the rate');
  assert.match(html, /١,٢٠٠/, 'the labour amount is printed');
  assert.match(html, /الإجمالي/, 'and one total closes the money');
});

test('an adjustment is signed and carries its reason', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.Cost AS cost FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Scheduled' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();

  const added = await admin.request(`/staff/maintenance/${job.id}/adjustments`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), amount: '-250', reason: 'Regular customer discount' }),
  });
  assert.ok([302, 303].includes(added.status), 'the adjustment is accepted');
  // 211: a charge the customer has not agreed to is not in the total yet.
  const waiting = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(waiting.Cost), Number(job.cost), 'the total waits for the customer');
  app.db
    .prepare("UPDATE JobAdjustment SET ApprovedAt = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE MaintenanceID = ?")
    .run(job.id);
  const { recomputeJobCost } = require('../src/job-costs.js');
  recomputeJobCost(app.db, job.id);
  const stored = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(stored.Cost), Number(job.cost) - 250, 'and once agreed, a credit lowers the total');

  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(html, /تعديل/, 'the sheet has an adjustment row');
  // The reason is stored in English and translated with the page, like every
  // other phrase the sheet carries.
  assert.match(html, /خصم عميل دائم/, 'with the reason on it, in Arabic');

  const row = app.db.prepare('SELECT AdjustmentID FROM JobAdjustment WHERE MaintenanceID = ? ORDER BY AdjustmentID DESC LIMIT 1').get(job.id);
  const page2 = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/adjustments/${row.AdjustmentID}/remove`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page2) }),
  });
  const after = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(after.Cost), Number(job.cost), 'and removing it puts the total back');
});

test('an adjustment without a reason is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Scheduled' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM JobAdjustment WHERE MaintenanceID = ?').get(job.id).n;

  await admin.request(`/staff/maintenance/${job.id}/adjustments`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), amount: '-250', reason: '   ' }),
  });
  const after = app.db.prepare('SELECT COUNT(*) AS n FROM JobAdjustment WHERE MaintenanceID = ?').get(job.id).n;
  assert.equal(Number(after), Number(before), 'no line is written without a reason');
});
