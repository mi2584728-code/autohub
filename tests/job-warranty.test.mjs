import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 217: the warranty a job carries. A finished job the workshop stands behind says
 * so, with the date the cover runs to; a job nobody recorded a warranty on has no
 * row at all, and an unfinished job has nothing to warrant.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function finishedJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, s.UpdatedAt AS finished FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

test('a warranty set on a finished job prints with the date it runs to', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), months: '12' }),
  });
  assert.equal(Number(app.db.prepare('SELECT WarrantyMonths FROM Maintenance WHERE MaintenanceID = ?').get(job.id).WarrantyMonths), 12);

  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(html, /الضمان/, 'the sheet has a warranty row');
  assert.match(html, /١٢ شهور/, 'and says how long the cover runs');
  assert.match(html, /لحد/, 'and the date it runs to');
});

test('a job with no warranty recorded has no warranty row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  app.db.prepare('UPDATE Maintenance SET WarrantyMonths = NULL WHERE MaintenanceID = ?').run(job.id);
  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.ok(!html.includes('لحد'), 'nothing claims cover that was never agreed');
});

test('a job that is not finished carries no cover, whatever is recorded', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const open = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status IN ('Scheduled', 'In Progress', 'Waiting for parts') LIMIT 1`,
    )
    .get();
  app.db.prepare('UPDATE Maintenance SET WarrantyMonths = 12 WHERE MaintenanceID = ?').run(open.id);
  const html = await (await admin.request(`/staff/maintenance/${open.id}/card`)).text();
  assert.ok(!html.includes('لحد'), 'a car still in the shop is not under warranty cover');
});

test('the warranty is refused when it is not a sane number of months', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), months: '999' }),
  });
  assert.equal(app.db.prepare('SELECT WarrantyMonths FROM Maintenance WHERE MaintenanceID = ?').get(job.id).WarrantyMonths, null);
});

test('the toast names the job card it changed', async (t) => {
  // 277: a manager working down a row of job cards should not have to open the
  // card to find out which one took the edit.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const response = await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), months: '6' }),
  });
  assert.equal(response.status, 303);
  const after = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const number = `JOB-${String(job.id).padStart(5, '0')}`;
  assert.ok(after.includes(`الضمان اتسجل على ${number}`), `the toast names ${number}`);
});

test('the toast stays off the printed sheet', async (t) => {
  // The job card is its own printable document, so the confirmation has to be
  // in it to be seen at all, and out of it when it is printed.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), months: '3' }),
  });
  const after = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const flashAt = after.indexOf('class="flash');
  assert.ok(flashAt > 0, 'the confirmation is on the page');
  const before = after.slice(Math.max(0, flashAt - 80), flashAt);
  assert.match(before, /class="no-print"/, 'and it sits inside a no-print block');
});
