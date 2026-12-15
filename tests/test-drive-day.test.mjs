import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 135, with 132 and 133 alongside it.
 *
 * 135 is new: the staff page for test drives answers "who is coming in today,
 * and when" - one day at a time, earliest first, the day either side a click
 * away, and an empty day that still leads somewhere.
 *
 * 132 (the reminder the day before) and 133 (cancel and reschedule from the
 * account) were already built; these tests are what proves they work.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

/** A day string, offset from today, in the same shape the app stores. */
const dayString = (offset = 0) => {
  const at = new Date();
  at.setDate(at.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

function seedDrive(app, { date, time, status = 'Pending' }) {
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const info = app.db
    .prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)')
    .run(carId, customerId, `${date} ${time}`, status);
  return { id: Number(info.lastInsertRowid), carId, customerId };
}

test('the staff page opens on today, and shows only that day, earliest first', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  seedDrive(app, { date: dayString(0), time: '15:00' });
  seedDrive(app, { date: dayString(0), time: '10:00' });
  seedDrive(app, { date: dayString(1), time: '11:00' });

  const html = await (await admin.request('/staff/test-drives')).text();
  assert.ok(html.includes(`value="${dayString(0)}"`), 'the day field shows today');
  // The page is Arabic, so the times read as the app formats them: 12-hour with
  // ص and م. The point is which rows are here and in what order.
  const rows = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)][0][1].match(/<tr>/g) || [];
  assert.equal(rows.length, 2, 'only today’s two drives are listed');
  const times = [...html.matchAll(/[٠-٩]{1,2}:[٠-٩]{2}\s*[صم]/g)].map((m) => m[0].replace(/\s+/g, ' '));
  assert.deepEqual(times.slice(0, 2), ['١٠:٠٠ ص', '٣:٠٠ م'], 'earliest first');

  assert.ok(html.includes(`href="/staff/test-drives?day=${dayString(-1)}"`), 'the day before is a click away');
  assert.ok(html.includes(`href="/staff/test-drives?day=${dayString(1)}"`), 'and so is the day after');
});

test('an empty day names the next day that has a drive', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  seedDrive(app, { date: dayString(3), time: '12:00' });

  const html = await (await admin.request('/staff/test-drives')).text();
  assert.ok(html.includes('مفيش حجوزات في اليوم ده.'), 'the empty day says so in Arabic');
  assert.ok(html.includes(`href="/staff/test-drives?day=${dayString(3)}"`), 'and links to the next day with a drive');
  assert.ok(html.includes('اعرض اليوم ده'), 'the link reads in Arabic');

  const next = await (await admin.request(`/staff/test-drives?day=${dayString(3)}`)).text();
  assert.match(next, /١٢:٠٠\s*م/, 'that day shows the drive');
});

test('the reminder the day before is on the account, and only for tomorrow', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  seedDrive(app, { date: dayString(1), time: '10:00', status: 'Confirmed' });
  seedDrive(app, { date: dayString(4), time: '10:00', status: 'Confirmed' });

  const html = await (await customer.request('/account')).text();
  const cards = [...html.matchAll(/class="card reminder-card"/g)];
  assert.equal(cards.length, 1, 'one reminder, for tomorrow only');
  assert.ok(html.includes('تذكير') || html.includes('غداً') || html.includes('بكرة'), 'the reminder reads in Arabic');
});

test('a customer moves and cancels their own drive, and cannot touch anyone else’s', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const mine = seedDrive(app, { date: dayString(2), time: '10:00' });

  const account = await (await customer.request('/account')).text();
  const csrf = csrfOf(account);
  // 16:00, not 13:00: on a Friday the branches open at 14:00, so a 13:00 slot is
  // refused on the two days in seven when dayString(2) lands on a Friday. The
  // test was passing every other day of the week.
  await customer.request(`/test-drives/${mine.id}/reschedule`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, date: dayString(2), time: '16:00' }),
  });
  assert.equal(app.db.prepare('SELECT DriveDate FROM TestDrive WHERE TestDriveID = ?').get(mine.id).DriveDate, `${dayString(2)} 16:00`, 'the drive moved');

  // Someone else's drive: the id exists, but not for this customer.
  const otherCustomer = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get('hassan.ali@example.com').CustomerID;
  const theirs = Number(
    app.db
      .prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)')
      .run(mine.carId, otherCustomer, `${dayString(2)} 16:00`, 'Pending').lastInsertRowid,
  );
  const refused = await customer.request(`/test-drives/${theirs}/cancel`, { method: 'POST', body: new URLSearchParams({ _csrf: csrf }) });
  assert.equal(refused.status, 404, 'another customer’s drive is not found for this one');
  assert.equal(app.db.prepare('SELECT Status FROM TestDrive WHERE TestDriveID = ?').get(theirs).Status, 'Pending', 'and it is untouched');

  await customer.request(`/test-drives/${mine.id}/cancel`, { method: 'POST', body: new URLSearchParams({ _csrf: csrf }) });
  assert.equal(app.db.prepare('SELECT Status FROM TestDrive WHERE TestDriveID = ?').get(mine.id).Status, 'Cancelled', 'their own drive is cancelled');
});
