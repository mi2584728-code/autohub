import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { backFromService, BACK_FROM_SERVICE_DAYS } from '../src/cars.js';

/**
 * 225: a car that has just come back from the workshop says so on its form, with
 * the day and a link to the sheet, for a fortnight. A car serviced last year is
 * not "just back", and a car that is in the shop again is not back at all.
 */

function carWithAFinishedJob(app) {
  return app.db
    .prepare(
      `SELECT m.CarID AS id, m.MaintenanceID AS jobId FROM Maintenance m
       JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

/** Put a car back on the floor: no open job, nothing holding it. */
function makeAvailable(app, carId) {
  app.db.prepare("UPDATE ServiceStatus SET Status = 'Completed' WHERE MaintenanceID IN (SELECT MaintenanceID FROM Maintenance WHERE CarID = ?)").run(carId);
  app.db.prepare("UPDATE Car SET Status = 'Available' WHERE CarID = ?").run(carId);
}

test('a car finished today is back, and one finished long ago is not', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = carWithAFinishedJob(app);
  makeAvailable(app, car.id);
  const today = new Date();
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE MaintenanceID = ?').run(today.toISOString().slice(0, 10), car.jobId);
  const back = backFromService(app.db, car.id, today);
  assert.ok(back, 'a job finished today puts the car back on the floor');
  assert.equal(back.days, 0);

  const longAgo = new Date(today.getTime() - (BACK_FROM_SERVICE_DAYS + 1) * 24 * 3600 * 1000);
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE MaintenanceID = ?').run(longAgo.toISOString().slice(0, 10), car.jobId);
  assert.equal(backFromService(app.db, car.id, today), null, 'a car serviced longer ago is not "just back"');
});

test('a car that is in the shop again is not back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = carWithAFinishedJob(app);
  makeAvailable(app, car.id);
  const today = new Date();
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE MaintenanceID = ?').run(today.toISOString().slice(0, 10), car.jobId);
  // A new open job puts the car in the workshop again. The status is derived from
  // the jobs, so this is what "in the shop" actually means.
  const customer = app.db.prepare('SELECT CustomerID FROM Customer LIMIT 1').get().CustomerID;
  const job = app.db
    .prepare("INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, 'Brake check', 0)")
    .run(car.id, customer, today.toISOString().slice(0, 10));
  app.db.prepare("INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, 'In Progress', ?)").run(Number(job.lastInsertRowid), today.toISOString().slice(0, 19).replace('T', ' '));
  assert.equal(backFromService(app.db, car.id, today), null, 'a car back in the workshop is not back on the floor');
});

test('the car form carries the note, in Arabic, with the job card beside it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = carWithAFinishedJob(app);
  makeAvailable(app, car.id);
  app.db.prepare('UPDATE Maintenance SET ServiceDate = ? WHERE MaintenanceID = ?').run(new Date().toISOString().slice(0, 10), car.jobId);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request(`/staff/cars/${car.id}/edit`)).text();
  assert.match(html, /رجعت من الصيانة في/, 'the note reads in Arabic');
  assert.match(html, /href="\/staff\/maintenance\/\d+\/card"/, 'and links to the sheet that records the work');
});
