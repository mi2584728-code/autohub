import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 227: a job cannot be closed without a note saying what was done. The note is
 * kept on the job and printed on its sheet, so the next person to touch the car
 * has an account of the work rather than a closed job and no story.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function openJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.Cost FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'In Progress' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

async function complete(admin, job, csrf, closingNote) {
  return admin.request(`/staff/maintenance/${job.id}/status`, {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrf,
      status: 'Completed',
      cost: String(Math.round(job.Cost)),
      mileage: '',
      closingNote,
    }),
  });
}

test('a job without a closing note is refused, and stays open', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = openJob(app);
  const page = await (await admin.request('/staff/maintenance')).text();
  await complete(admin, job, csrfOf(page), '   ');
  const status = app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id).Status;
  assert.equal(status, 'In Progress', 'the job is still open');
});

test('a job closes with a note, and the note is on the sheet', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = openJob(app);
  const page = await (await admin.request('/staff/maintenance')).text();
  await complete(admin, job, csrfOf(page), 'غيرنا التيل الأمامي وظبطنا الفرامل');
  const status = app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id).Status;
  assert.equal(status, 'Completed', 'the job is closed');
  const stored = app.db.prepare('SELECT ClosingNote FROM Maintenance WHERE MaintenanceID = ?').get(job.id).ClosingNote;
  assert.equal(stored, 'غيرنا التيل الأمامي وظبطنا الفرامل', 'the note is kept');

  const card = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(card, /اللي اتعمل/, 'the sheet has the section');
  assert.ok(card.includes('غيرنا التيل الأمامي وظبطنا الفرامل'), 'and the note itself');
});

test('the completion form asks for the note before it is submitted', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/maintenance')).text();
  assert.match(html, /name="closingNote"[^>]*required/, 'the field is required in the form itself');
});

test('a job cancelled rather than completed needs no closing note', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Scheduled' LIMIT 1`,
    )
    .get();
  const page = await (await admin.request('/staff/maintenance')).text();
  await admin.request(`/staff/maintenance/${job.id}/status`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), status: 'Cancelled' }),
  });
  assert.equal(app.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.id).Status, 'Cancelled', 'cancelling is not closing');
});
