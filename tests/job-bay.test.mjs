import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 208: a job is worked in a bay.
 *
 * A workshop says "it is in bay two" the way it says a name, so the card carries
 * the bay, and the bay has to belong to the job's own branch.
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

test('the demo has bays in every branch, and a job in one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const branches = app.db.prepare('SELECT COUNT(*) AS n FROM Branch').get().n;
  const bays = app.db.prepare('SELECT COUNT(*) AS n FROM ServiceBay').get().n;
  assert.equal(Number(bays), Number(branches) * 3, 'three bays in every branch');
  const inBay = app.db.prepare('SELECT COUNT(*) AS n FROM Maintenance WHERE BayID IS NOT NULL').get().n;
  assert.ok(Number(inBay) > 0, 'a job in the shop is in a bay');
});

test('a bay can be given to a job and shows on its card', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const bay = app.db.prepare('SELECT BayID, Name FROM ServiceBay WHERE BranchID = ? ORDER BY BayID DESC LIMIT 1').get(job.branchId);

  const saved = await admin.request(`/staff/maintenance/${job.id}/bay`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), bayId: String(bay.BayID) }),
  });
  assert.ok([302, 303].includes(saved.status), 'saving a bay redirects back to the card');

  const stored = app.db.prepare('SELECT BayID FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(Number(stored.BayID), Number(bay.BayID), 'the job is in that bay');
  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  assert.match(html, /الخليّة/, 'the card has a bay row');
  // The bay name is a phrase the dictionary knows, so an Arabic sheet prints it
  // in Arabic rather than leaving «Bay 2» in the middle of the page.
  const { translateText } = await import('../src/i18n.js');
  assert.ok(html.includes(translateText(bay.Name)), 'with the bay name on it, in the page\'s language');
});

test('a bay can be cleared again', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db.prepare('SELECT MaintenanceID AS id FROM Maintenance WHERE BayID IS NOT NULL LIMIT 1').get();
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/bay`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), bayId: '' }),
  });
  const stored = app.db.prepare('SELECT BayID FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.equal(stored.BayID, null, 'the job is not in a bay any more');
});

test("another branch's bay is refused", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const elsewhere = app.db.prepare('SELECT BayID FROM ServiceBay WHERE BranchID <> ? LIMIT 1').get(job.branchId);
  assert.ok(elsewhere, 'there is a bay in another branch');
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/bay`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), bayId: String(elsewhere.BayID) }),
  });
  const stored = app.db.prepare('SELECT BayID FROM Maintenance WHERE MaintenanceID = ?').get(job.id);
  assert.notEqual(Number(stored.BayID), Number(elsewhere.BayID), 'the job did not move to another branch');
});

test('a bay holds one car at a time', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // A job already in a bay, and another open job in the same branch.
  const holder = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.BayID AS bayId, c.BranchID AS branchId
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.BayID IS NOT NULL AND COALESCE(s.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       LIMIT 1`,
    )
    .get();
  assert.ok(holder, 'the seed has a job in a bay');
  const other = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE c.BranchID = ? AND m.MaintenanceID <> ? AND m.BayID IS NULL
         AND COALESCE(s.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       LIMIT 1`,
    )
    .get(holder.branchId, holder.id);
  assert.ok(other, 'and another open job in the same branch');

  const page = await (await admin.request(`/staff/maintenance/${other.id}/card`)).text();
  await admin.request(`/staff/maintenance/${other.id}/bay`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), bayId: String(holder.bayId) }),
  });
  const stored = app.db.prepare('SELECT BayID FROM Maintenance WHERE MaintenanceID = ?').get(other.id);
  assert.equal(stored.BayID, null, 'the second job did not get a bay that already holds a car');

  // And the form says which car is in there, rather than quietly leaving the bay out.
  const card = await (await admin.request(`/staff/maintenance/${other.id}/card`)).text();
  assert.match(card, /disabled/, 'the taken bay is offered disabled');
  // The whole option line is a phrase the dictionary knows, bay name included.
  const { translateText } = await import('../src/i18n.js');
  const holderCar = app.db
    .prepare('SELECT c.Brand, c.Model FROM Maintenance m JOIN Car c ON c.CarID = m.CarID WHERE m.MaintenanceID = ?')
    .get(holder.id);
  const bayName = app.db.prepare('SELECT Name FROM ServiceBay WHERE BayID = ?').get(holder.bayId).Name;
  assert.ok(
    card.includes(translateText(`${bayName} - holding ${holderCar.Brand} ${holderCar.Model}`)),
    'and the option reads in the page\'s language, with the car in it',
  );
});

test('a job that is finished frees its bay', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const holder = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.BayID AS bayId, c.BranchID AS branchId
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.BayID IS NOT NULL AND COALESCE(s.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       LIMIT 1`,
    )
    .get();
  // The car is done, so the bay is free again.
  app.db.prepare("UPDATE ServiceStatus SET Status = 'Completed' WHERE MaintenanceID = ?").run(holder.id);
  const other = app.db
    .prepare(
      `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE c.BranchID = ? AND m.MaintenanceID <> ? AND COALESCE(s.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       LIMIT 1`,
    )
    .get(holder.branchId, holder.id);
  const page = await (await admin.request(`/staff/maintenance/${other.id}/card`)).text();
  await admin.request(`/staff/maintenance/${other.id}/bay`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), bayId: String(holder.bayId) }),
  });
  const stored = app.db.prepare('SELECT BayID FROM Maintenance WHERE MaintenanceID = ?').get(other.id);
  assert.equal(Number(stored.BayID), Number(holder.bayId), 'the next car takes the bay');
});
