import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 226: a finished job can be opened again, and the reason it was opened stays on
 * the job. A job still being worked on cannot be "reopened" - it was never closed.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function finishedJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.CarID AS carId FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

async function reopen(admin, jobId, reason, csrf) {
  return admin.request(`/staff/maintenance/${jobId}/reopen`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, reason }),
  });
}

test('a finished job opens again, and says why on the card', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(page, /افتح تاني/, 'a finished job offers the reopen form');

  await reopen(admin, job.id, 'العربية رجعت بنفس المشكلة', csrfOf(page));
  const status = app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id).Status;
  assert.equal(status, 'In Progress', 'the job is open again');
  const reopenRow = app.db.prepare('SELECT Reason FROM JobReopen WHERE MaintenanceID = ?').get(job.id);
  assert.equal(reopenRow.Reason, 'العربية رجعت بنفس المشكلة', 'and the reason is kept');

  const after = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.ok(after.includes('العربية رجعت بنفس المشكلة'), 'the reason is on the card');
});

test('a reopen without a reason is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await reopen(admin, job.id, '   ', csrfOf(page));
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM JobReopen WHERE MaintenanceID = ?').get(job.id).n, 0, 'nothing was recorded');
  assert.equal(app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id).Status, 'Completed', 'the job stayed finished');
});

test('a job still being worked on cannot be reopened', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const open = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'In Progress' LIMIT 1`,
    )
    .get();
  const page = await (await admin.request(`/staff/maintenance/${open.id}/card`)).text();
  assert.ok(!/افتح تاني/.test(page), 'an open job has no reopen form');
  await reopen(admin, open.id, 'سبب', csrfOf(page));
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM JobReopen WHERE MaintenanceID = ?').get(open.id).n, 0, 'and the route refuses it too');
});

test('a reopened job puts the car back in the workshop', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await reopen(admin, job.id, 'الشغل ماكانش مظبوط', csrfOf(page));
  const status = app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(job.carId).Status;
  assert.equal(status, 'In Maintenance', 'the car derives back to the workshop');
});
