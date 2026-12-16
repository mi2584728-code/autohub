import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 207: a job moves through the shop.
 *
 * Booked, in the bay, waiting for parts, done - and a car parked waiting for
 * parts is not being worked on and is not finished, so the sheet has to be able
 * to say so rather than calling it «قيد التنفيذ» while nobody can touch it.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function aScheduledJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Scheduled' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

async function setStatus(admin, app, id, status) {
  const page = await (await admin.request('/staff/maintenance')).text();
  return admin.request(`/staff/maintenance/${id}/status`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), status }),
  });
}

test('a job can be parked waiting for parts and come back to the bay', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aScheduledJob(app);

  await setStatus(admin, app, job.id, 'Waiting for parts');
  let row = app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id);
  assert.equal(row.Status, 'Waiting for parts', 'the job is waiting for parts');

  await setStatus(admin, app, job.id, 'In Progress');
  row = app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id);
  assert.equal(row.Status, 'In Progress', 'and it goes back into the bay');
});

test('the card says it in Arabic, and so does the list', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aScheduledJob(app);
  await setStatus(admin, app, job.id, 'Waiting for parts');

  const card = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(card, /في انتظار قطع الغيار/, 'the sheet says the car is waiting for parts');
  assert.doesNotMatch(card, /قيد التنفيذ/, 'and does not call it work in progress');

  const list = await (await admin.request('/staff/maintenance')).text();
  assert.match(list, /pill-waiting-for-parts/, 'the list carries a pill for it');
});

test('a finished job does not move again', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
  await setStatus(admin, app, job.id, 'Waiting for parts');
  const row = app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id);
  assert.equal(row.Status, 'Completed', 'a completed job stays completed');
});

test('the status list the database accepts is the one the shop uses', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sql = app.db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ServiceStatus'")
    .get().sql;
  for (const status of ['Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled']) {
    assert.ok(sql.includes(`'${status}'`), `the table accepts ${status}`);
  }
});

test('the demo shows every state a job can be in', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A demo that only shows the states you reach by working a job through the
  // shop is a demo showing nothing: one job sits in each state on first start.
  const counts = app.db
    .prepare('SELECT Status, COUNT(*) AS n FROM ServiceStatus GROUP BY Status')
    .all()
    .reduce((all, row) => ({ ...all, [row.Status]: Number(row.n) }), {});
  for (const status of ['Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled']) {
    assert.ok(counts[status] > 0, `the seed has a job in ${status}`);
  }
});
