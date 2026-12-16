import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 213: who did the work, and what they found.
 *
 * A sheet clipped to a clipboard is read by the next person who touches the car,
 * so it carries the technician's name and their note. The technician is the
 * workshop's own - not an app user - and belongs to the branch.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function aJob(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, c.BranchID AS branchId FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE c.DeletedAt IS NULL ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

test('the demo has technicians in every branch, and a job with a note', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branches = app.db.prepare('SELECT COUNT(*) AS n FROM Branch').get().n;
  const techs = app.db.prepare('SELECT COUNT(*) AS n FROM Technician').get().n;
  assert.equal(Number(techs), Number(branches) * 2, 'two technicians in every branch');
  const noted = app.db.prepare('SELECT COUNT(*) AS n FROM Maintenance WHERE TechnicianNote IS NOT NULL').get().n;
  assert.ok(Number(noted) > 0, 'a job carries a technician note');
});

test('a technician and a note are recorded on the card and printed on it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const tech = app.db.prepare('SELECT TechnicianID AS id, Name FROM Technician WHERE BranchID = ? ORDER BY TechnicianID DESC LIMIT 1').get(job.branchId);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(page, /الفني/, 'the card offers a technician');

  await admin.request(`/staff/maintenance/${job.id}/technician`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), technicianId: String(tech.id), note: 'التيل الأمامي متآكل' }),
  });
  const stored = app.db.prepare('SELECT TechnicianID, TechnicianNote FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(stored.TechnicianID), Number(tech.id), 'the technician is recorded');
  assert.equal(stored.TechnicianNote, 'التيل الأمامي متآكل', 'and the note');

  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.ok(html.includes(tech.Name), 'the sheet names the technician');
  assert.match(html, /ملاحظة الفني/, "and has a technician's note section");
  assert.ok(html.includes('التيل الأمامي متآكل'), 'with the note on it');
});

test("another branch's technician is refused", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const elsewhere = app.db.prepare('SELECT TechnicianID AS id FROM Technician WHERE BranchID <> ? LIMIT 1').get(job.branchId);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/technician`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), technicianId: String(elsewhere.id), note: '' }),
  });
  const stored = app.db.prepare('SELECT TechnicianID FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.notEqual(Number(stored.TechnicianID), Number(elsewhere.id), 'the job did not get another branch technician');
});
