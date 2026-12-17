import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, client, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 445: the parts counter scans a job card.
 *
 * A hand scanner is a keyboard: it types the code and presses Enter. So the page
 * is a form with one field, and the code on the card is the job's own number. A
 * scan lands on the job card, a number from another branch is refused exactly
 * like one that does not exist, and the page works with no camera and no script.
 */

const staff = async (app) => {
  const who = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(who);
  return who;
};

test('the page is a field, a button and a way back to the parts', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await staff(app);
  const page = await admin.request('/staff/scan');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('name="code"'), 'there is one field for the code');
  assert.ok(/action="\/staff\/scan"/.test(html), 'and it submits to itself');
  assert.ok(html.includes('JOB-00001'), 'the example on the page is the number the card carries');
  assert.ok(html.includes('href="/staff/parts"'), 'with a way back to the parts stock');
  assert.ok(html.includes('data-scan-camera'), 'the camera button is in the page for a browser that can read a barcode');
  assert.ok(/data-scan-camera[^>]*>Use the camera/.test(html), 'and says what it does');
});

test('a scanned number opens the job card it belongs to', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await staff(app);
  const job = app.db.prepare('SELECT MaintenanceID FROM Maintenance ORDER BY MaintenanceID LIMIT 1').get();
  const number = `JOB-${String(job.MaintenanceID).padStart(5, '0')}`;

  const scanned = await admin.request(`/staff/scan?code=${encodeURIComponent(number)}`);
  assert.equal(scanned.status, 303, 'a scan is a redirect, not a page of its own');
  assert.equal(scanned.headers.get('location'), `/staff/maintenance/${job.MaintenanceID}/card`, 'straight to the card');

  const typed = await admin.request(`/staff/scan?code=${job.MaintenanceID}`);
  assert.equal(typed.status, 303, 'the bare number off a torn card works too');
  assert.equal(typed.headers.get('location'), `/staff/maintenance/${job.MaintenanceID}/card`);
});

test('a number that is not a job says so, and stays put', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await staff(app);
  const page = await admin.request('/staff/scan?code=JOB-99999');
  assert.equal(page.status, 200, 'no redirect to nowhere');
  const html = await page.text();
  assert.ok(html.includes('No job with the number'), 'the page says what happened');
  assert.ok(html.includes('JOB-99999'), 'and repeats the number it was given, so a mistyped code is visible');
  assert.ok(html.includes('role="alert"'), 'as an alert, not as a quiet line');
});

test('another branch’s job is refused like one that does not exist', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  await useEnglish(manager);
  const mine = app.db
    .prepare(
      `SELECT m.MaintenanceID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE c.BranchID = (SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?) LIMIT 1`,
    )
    .get(ACCOUNTS.manager.email);
  const theirs = app.db
    .prepare(
      `SELECT m.MaintenanceID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE c.BranchID <> (SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?) LIMIT 1`,
    )
    .get(ACCOUNTS.manager.email);
  assert.ok(mine && theirs, 'the showroom has a job in each branch');

  const own = await manager.request(`/staff/scan?code=JOB-${String(mine.MaintenanceID).padStart(5, '0')}`);
  assert.equal(own.status, 303, 'their own branch opens');
  const other = await manager.request(`/staff/scan?code=JOB-${String(theirs.MaintenanceID).padStart(5, '0')}`);
  assert.equal(other.status, 200, 'the other branch does not redirect');
  assert.ok((await other.text()).includes('No job with the number'), 'it reads as a number that does not exist');
});

test('the page is staff only, and Arabic says the same thing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const guest = await client(app.base).request('/staff/scan');
  assert.ok([302, 303, 401, 403, 404].includes(guest.status), 'a visitor is not shown it');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fstaff%2Fscan');
  const arabic = await (await admin.request('/staff/scan')).text();
  assert.ok(arabic.includes('امسح أمر شغل'), 'the page title is Arabic');
  assert.ok(arabic.includes('استخدم الكاميرا'), 'and so is the camera button');
  const missing = await (await admin.request('/staff/scan?code=JOB-99999')).text();
  assert.ok(missing.includes('مفيش أمر شغل بالرقم'), 'and the number it could not find');
});
