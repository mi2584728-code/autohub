import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 137: a note the salesperson adds after the drive.
 *
 * The day's list says who is coming in; the drive's own page says what happened
 * there. The note is what the branch needs a week later, when the customer rings
 * back and nobody remembers which car he liked.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

const dayString = (offset = 0) => {
  const at = new Date();
  at.setDate(at.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

function seedDrive(app, { date, time, status = 'Pending', carId = null }) {
  const car = carId || app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const info = app.db
    .prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)')
    .run(car, customerId, `${date} ${time}`, status);
  return { id: Number(info.lastInsertRowid), carId: car, customerId };
}

const notesFor = (app, id) => app.db.prepare('SELECT Note FROM TestDriveNote WHERE TestDriveID = ?').all(id).map((row) => row.Note);

test('a note written after the drive is saved, and the day view marks the booking', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const day = dayString(-2);
  const drive = seedDrive(app, { date: day, time: '11:00', status: 'Completed' });

  const page = await (await admin.request(`/staff/test-drives/${drive.id}`)).text();
  assert.ok(page.includes('اللي كتبه موظف المبيعات'), 'the drive has its own page, in Arabic');
  assert.ok(page.includes('مفيش ملاحظات لسه.'), 'and says there is no note yet');
  const csrf = csrfOf(page);

  const saved = await admin.request(`/staff/test-drives/${drive.id}/note`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, note: 'Liked the ride and asked about the automatic.' }),
  });
  assert.equal(saved.status, 303, 'the note is accepted');
  assert.deepEqual(notesFor(app, drive.id), ['Liked the ride and asked about the automatic.'], 'and stored against the booking');

  const after = await (await admin.request(`/staff/test-drives/${drive.id}`)).text();
  assert.ok(after.includes('Liked the ride and asked about the automatic.'), 'the page shows it back');
  assert.ok(!after.includes('مفيش ملاحظات لسه.'), 'and no longer says there is none');

  const list = await (await admin.request(`/staff/test-drives?day=${day}`)).text();
  assert.ok(list.includes('ملاحظة'), 'the day view marks the booking as having a note');
  assert.ok(list.includes(`/staff/test-drives/${drive.id}`), 'and links to it');
});

test('an empty note is refused, and a second note is added beside the first', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const drive = seedDrive(app, { date: dayString(-1), time: '15:00', status: 'Completed' });
  const csrf = csrfOf(await (await admin.request(`/staff/test-drives/${drive.id}`)).text());

  const empty = await admin.request(`/staff/test-drives/${drive.id}/note`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, note: '   ' }),
  });
  assert.equal(empty.status, 303, 'an empty note goes back to the page');
  assert.equal(notesFor(app, drive.id).length, 0, 'and nothing is stored');

  await admin.request(`/staff/test-drives/${drive.id}/note`, { method: 'POST', body: new URLSearchParams({ _csrf: csrf, note: 'First note.' }) });
  await admin.request(`/staff/test-drives/${drive.id}/note`, { method: 'POST', body: new URLSearchParams({ _csrf: csrf, note: 'Second note.' }) });
  assert.deepEqual(notesFor(app, drive.id).sort(), ['First note.', 'Second note.'], 'both notes are kept');

  const page = await (await admin.request(`/staff/test-drives/${drive.id}`)).text();
  assert.ok(page.includes('First note.') && page.includes('Second note.'), 'the page shows the whole history');
});

test('a booking in another branch is not yours to write on', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const mine = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount sa JOIN Employee e ON e.EmployeeID = sa.EmployeeID WHERE sa.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const otherCar = app.db.prepare('SELECT CarID FROM Car WHERE BranchID != ? AND DeletedAt IS NULL LIMIT 1').get(mine).CarID;
  const theirs = seedDrive(app, { date: dayString(1), time: '10:00', status: 'Confirmed', carId: otherCar });

  const page = await sales.request(`/staff/test-drives/${theirs.id}`);
  assert.equal(page.status, 403, 'the page is refused');

  // A real token from a page this employee can open, so the note is refused for
  // the branch and not for the token.
  const csrf = csrfOf(await (await sales.request('/staff/test-drives')).text());
  const post = await sales.request(`/staff/test-drives/${theirs.id}/note`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, note: 'should not land' }),
  });
  assert.equal(post.status, 403, 'and so is the note');
  assert.equal(notesFor(app, theirs.id).length, 0, 'nothing was written');
});
