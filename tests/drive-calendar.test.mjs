import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 455: the month, with the slots that are taken.
 *
 * The list answers "what is happening today". The calendar answers "what have you
 * got on Saturday", which is the question a customer asks on the phone, so a
 * booking has to be visible on its day before anybody promises that slot.
 */

const monthOf = (value) => String(value).slice(0, 7);

test('the calendar puts every booking on its day', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  const drive = app.db
    .prepare("SELECT TestDriveID, DriveDate FROM TestDrive WHERE Status <> 'Cancelled' ORDER BY DriveDate LIMIT 1")
    .get();
  assert.ok(drive, 'the showroom has a booking');

  const page = await admin.request(`/staff/test-drives/calendar?month=${monthOf(drive.DriveDate)}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('cal-month'), 'the month is a grid');
  assert.ok((html.match(/class="cal-day/g) || []).length >= 28, 'with a cell for every day');
  assert.ok(html.includes(`href="/staff/test-drives/${drive.TestDriveID}"`), 'the booking is on the page, linked to its own page');
  assert.ok(html.includes(String(drive.DriveDate).slice(11, 16)), 'with its time');
  const day = String(drive.DriveDate).slice(0, 10);
  assert.ok(html.includes(`href="/staff/test-drives?day=${day}"`), 'and the day opens that day in the list');
});

test('the month can be walked backwards and forwards', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  const html = await (await admin.request('/staff/test-drives/calendar?month=2026-03')).text();
  assert.ok(html.includes('March 2026'), 'the month is named');
  assert.ok(html.includes('href="/staff/test-drives/calendar?month=2026-02"'), 'previous month');
  assert.ok(html.includes('href="/staff/test-drives/calendar?month=2026-04"'), 'next month');
  assert.ok(html.includes('href="/staff/test-drives/calendar"'), 'and back to this month');
  // February 2026 has 28 days, so a day 29 cell must not be there.
  const february = await (await admin.request('/staff/test-drives/calendar?month=2026-02')).text();
  assert.ok(february.includes('href="/staff/test-drives?day=2026-02-28"'), 'the last day of February');
  assert.ok(!february.includes('href="/staff/test-drives?day=2026-02-29"'), 'and no 29th in a short month');
});

test('a manager sees their own branch’s month, not another', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  await useEnglish(manager);
  const mine = app.db
    .prepare(
      `SELECT t.TestDriveID, t.DriveDate FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE c.BranchID = (SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?)
         AND t.Status <> 'Cancelled' LIMIT 1`,
    )
    .get(ACCOUNTS.manager.email);
  const theirs = app.db
    .prepare(
      `SELECT t.TestDriveID, t.DriveDate FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE c.BranchID <> (SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?)
         AND t.Status <> 'Cancelled' LIMIT 1`,
    )
    .get(ACCOUNTS.manager.email);
  assert.ok(mine && theirs, 'there is a booking in each branch');

  const own = await (await manager.request(`/staff/test-drives/calendar?month=${monthOf(mine.DriveDate)}`)).text();
  assert.ok(own.includes(`/staff/test-drives/${mine.TestDriveID}"`), 'their own branch booking is on the calendar');
  const other = await (await manager.request(`/staff/test-drives/calendar?month=${monthOf(theirs.DriveDate)}`)).text();
  assert.ok(!other.includes(`/staff/test-drives/${theirs.TestDriveID}"`), 'another branch booking is not');
});

test('the calendar reads in Arabic, and the list links to it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  assert.ok((await (await admin.request('/staff/test-drives')).text()).includes('/staff/test-drives/calendar'), 'a way in from the list');

  await admin.request('/language?lang=ar&next=%2Fstaff%2Ftest-drives%2Fcalendar');
  const arabic = await (await admin.request('/staff/test-drives/calendar')).text();
  assert.ok(arabic.includes('تقويم تجارب القيادة'), 'the page title is Arabic');
  assert.ok(arabic.includes('السبت') && arabic.includes('الجمعة'), 'and the week starts on Saturday in Arabic');
});
