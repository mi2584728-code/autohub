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
  assert.equal(jobs.length, before.jobs.length, 'the same jobs are there');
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
  assert.deepEqual(JSON.parse(JSON.stringify(aggregates(app.db))), before.aggregates);
});

test('a carried-over line explains where an old typed total went', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // Job 3 was 8,900 with 4,650 of parts: the other 4,250 is carried over, and a
  // reader of the sheet can see that it is one line, not a mystery.
  const job = before.jobs.find((row) => row.partsTotal > 0 && row.cost > row.partsTotal);
  assert.ok(job, 'the fixture has a job whose parts do not account for its whole cost');
  const rows = app.db.prepare('SELECT Amount, Reason FROM JobAdjustment WHERE MaintenanceID = ?').all(job.id);
  assert.equal(rows.length, 1, 'one carried-over line');
  assert.equal(Number(rows[0].Amount), Number(job.cost) - Number(job.partsTotal), 'for the difference');
  assert.match(rows[0].Reason, /Carried over/, 'and it says where it came from');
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
