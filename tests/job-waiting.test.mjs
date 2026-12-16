import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 215: how long a job has been waiting, read off the moment its current status
 * began. An open job says it; a finished one has nothing waiting on it.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/
  .exec(html)[1];

async function openJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status IN ('Scheduled', 'In Progress', 'Waiting for parts') ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

test('an open job says how long it has been waiting', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = await openJob(app);
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  app.db.prepare('UPDATE ServiceStatus SET UpdatedAt = ? WHERE MaintenanceID = ?').run(threeDaysAgo, job.id);

  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(html, /منتظر من/, 'the sheet has the waiting row');
  assert.match(html, /قبل ٣ أيام/, 'and reads three days');
});

test('a job finished a while ago has no waiting row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const done = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  assert.ok(done, 'the demo has a completed job');
  const html = await (await admin.request(`/staff/maintenance/${done.id}/card`)).text();
  assert.ok(!html.includes('منتظر من'), 'nothing is waiting on a finished job');
});

test('no open job card prints a broken count', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const jobs = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress', 'Waiting for parts')`,
    )
    .all();
  assert.ok(jobs.length >= 3, 'the demo has open jobs to read');
  for (const job of jobs) {
    const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
    assert.ok(!html.includes('NaN'), `job ${job.id} prints a real waiting figure`);
  }
});
