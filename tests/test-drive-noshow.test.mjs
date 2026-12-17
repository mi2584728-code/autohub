import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * 134: a no-show flag on a booking.
 *
 * The customer who books and never comes is neither a completed drive nor a
 * cancellation the customer asked for. Marking it says so on the day's list, it
 * takes the car back off hold, and the report counts it apart from the drives
 * that happened.
 */

const require = createRequire(import.meta.url);

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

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

const statusOf = (app, id) => app.db.prepare('SELECT Status FROM TestDrive WHERE TestDriveID = ?').get(id).Status;
const carStatusOf = (app, carId) => app.db.prepare('SELECT Status FROM Car WHERE CarID = ?').get(carId).Status;

test('a booking nobody turned up for is marked, and the car comes back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const day = dayString(2);
  const drive = seedDrive(app, { date: day, time: '11:00' });

  const list = await (await admin.request(`/staff/test-drives?day=${day}`)).text();
  const csrf = csrfOf(list);
  const setStatus = (value) =>
    admin.request(`/staff/test-drives/${drive.id}/status`, {
      method: 'POST',
      body: new URLSearchParams({ _csrf: csrf, status: value }),
    });

  // Confirm first: the desk had it in the book, which is the usual way a
  // no-show happens.
  assert.equal((await setStatus('Confirmed')).status, 303, 'confirming goes through');
  assert.equal(statusOf(app, drive.id), 'Confirmed');
  assert.equal(carStatusOf(app, drive.carId), 'Reserved', 'a confirmed drive holds the car');

  assert.equal((await setStatus('NoShow')).status, 303, 'marking a no-show goes through');
  assert.equal(statusOf(app, drive.id), 'NoShow', 'the booking records that nobody came');
  assert.equal(carStatusOf(app, drive.carId), 'Available', 'and the car is off hold again');

  // The day's list says it in Arabic, and offers no further status to move to.
  // 443 added the WhatsApp confirmation to every row, so the cell is not empty -
  // but nothing on it can move a finished booking to another status.
  const after = await (await admin.request(`/staff/test-drives?day=${day}`)).text();
  assert.ok(after.includes('لم يحضر'), 'the row reads «لم يحضر»');
  const row = (after.match(/<tr>[\s\S]*?<\/tr>/g) || []).find((line) => line.includes('لم يحضر'));
  assert.ok(row, 'the no-show has a row of its own');
  assert.ok(!/\/status"/.test(row), 'a no-show offers no next status');
  assert.ok(!/بدون إجراء/.test(row), 'and it no longer claims there is nothing to do at all');
});

test('a no-show is final, and a pending booking can be one too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const day = dayString(3);
  const drive = seedDrive(app, { date: day, time: '14:00' });
  const csrf = csrfOf(await (await admin.request(`/staff/test-drives?day=${day}`)).text());
  const setStatus = (value) =>
    admin.request(`/staff/test-drives/${drive.id}/status`, {
      method: 'POST',
      body: new URLSearchParams({ _csrf: csrf, status: value }),
    });

  // Nobody confirmed it and nobody came: the desk can still say so.
  await setStatus('NoShow');
  assert.equal(statusOf(app, drive.id), 'NoShow', 'a pending booking can be marked');

  // And it cannot be walked back into a completed drive.
  await setStatus('Completed');
  assert.equal(statusOf(app, drive.id), 'NoShow', 'a no-show does not become a completed drive');

  const html = await (await admin.request(`/staff/test-drives?day=${day}`)).text();
  const rows = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)][0][1].match(/<tr>/g) || [];
  assert.equal(rows.length, 1, 'the day still lists the booking');
  assert.ok(html.includes('لم يحضر'), 'and the row is still a no-show');
});

test('the status filter offers the no-show and finds it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const day = dayString(4);
  const drive = seedDrive(app, { date: day, time: '09:00', status: 'NoShow' });
  seedDrive(app, { date: day, time: '16:00', status: 'Pending' });

  const all = await (await admin.request(`/staff/test-drives?day=${day}`)).text();
  assert.ok(all.includes('<option value="NoShow">لم يحضر</option>'), 'the filter lists the no-show in Arabic');

  const only = await (await admin.request(`/staff/test-drives?day=${day}&status=NoShow`)).text();
  const rows = [...only.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)][0][1].match(/<tr>/g) || [];
  assert.equal(rows.length, 1, 'only the no-show is listed');
  assert.match(only, /٩:٠٠\s*ص/, 'and it is the nine o’clock one');
  assert.equal(statusOf(app, drive.id), 'NoShow');
});

test('the report counts no-shows apart from the drives that happened', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  seedDrive(app, { date: dayString(-5), time: '10:00', status: 'Completed' });
  seedDrive(app, { date: dayString(-4), time: '10:00', status: 'Completed' });
  seedDrive(app, { date: dayString(-3), time: '10:00', status: 'NoShow' });

  const html = await (await admin.request('/staff/reports')).text();
  assert.ok(html.includes('عدم الحضور'), 'the report names the no-show count in Arabic');
  // Numbers inside an Arabic page are written in Arabic digits.
  const stat = /<span class="stat-label">عدم الحضور<\/span><strong>([٠-٩]+)<\/strong>/.exec(html);
  assert.ok(stat, 'the count is on the page');
  assert.equal(stat[1], '١', 'one no-show');
  const drivesStat = /<span class="stat-label">(?:Test drives|تجارب القيادة)<\/span><strong>([٠-٩]+)<\/strong><span class="muted small">([^<]*)<\/span>/.exec(html);
  assert.ok(drivesStat, 'the drive count is on the page');
  assert.equal(drivesStat[1], '٣', 'three bookings');
  assert.match(drivesStat[2], /٢/, 'two of them happened');
});

test('a database built before the change accepts a no-show once the migration runs', (t) => {
  const { DatabaseSync } = require('node:sqlite');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-mig-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const db = new DatabaseSync(path.join(dir, 'old.db'));
  t.after(() => db.close());
  // The tables the booking points at, so the foreign keys have something to
  // point at, then the table as it was before 134 with a row in each state.
  db.exec('CREATE TABLE Car (CarID INTEGER PRIMARY KEY)');
  db.exec('CREATE TABLE Customer (CustomerID INTEGER PRIMARY KEY)');
  db.exec('INSERT INTO Car (CarID) VALUES (1), (2), (4), (5)');
  db.exec('INSERT INTO Customer (CustomerID) VALUES (1), (2), (3), (5)');
  db.exec(`CREATE TABLE TestDrive (
    TestDriveID INTEGER PRIMARY KEY AUTOINCREMENT,
    CarID       INTEGER NOT NULL REFERENCES Car (CarID),
    CustomerID  INTEGER NOT NULL REFERENCES Customer (CustomerID),
    DriveDate   TEXT NOT NULL,
    Status      TEXT NOT NULL DEFAULT 'Pending'
                CHECK (Status IN ('Pending', 'Confirmed', 'Completed', 'Cancelled'))
  )`);
  db.exec('CREATE INDEX idx_testdrive_date ON TestDrive (DriveDate)');
  db.exec('CREATE INDEX idx_testdrive_car  ON TestDrive (CarID)');
  const insert = db.prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)');
  insert.run(1, 1, '2026-01-05 10:00', 'Pending');
  insert.run(2, 3, '2026-01-06 11:00', 'Completed');
  insert.run(4, 2, '2026-01-07 12:00', 'Cancelled');
  assert.throws(() => insert.run(5, 5, '2026-01-08 13:00', 'NoShow'), /CHECK/i, 'the old table refuses it');

  // Only this one migration, so the test says what it is testing.
  const only = path.join(dir, 'migrations');
  fs.mkdirSync(only);
  fs.copyFileSync(path.join(root, 'db', 'migrations', '008-testdrive-noshow.sql'), path.join(only, '008-testdrive-noshow.sql'));
  require('../src/migrations').applyMigrations(db, { dir: only });

  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM TestDrive').get().n, 3, 'the rows survive the rebuild');
  db.prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)').run(5, 5, '2026-01-08 13:00', 'NoShow');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE Status = 'NoShow'").get().n, 1, 'and a no-show is accepted now');
  const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'TestDrive'").all().map((row) => row.name);
  assert.ok(indexes.includes('idx_testdrive_date') && indexes.includes('idx_testdrive_car'), 'both indexes are back');
});

/**
 * 138: the conversion count.
 *
 * "How leads convert" already sat on the reports page; what was missing was a
 * test that reads it, and the empty case, which printed "null completed" and
 * "null of null ended in a sale" the moment a branch had no drives yet.
 */
test('the report says what share of drives ended in a sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const insertSale = app.db.prepare(
    'INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  // A customer who has bought nothing in this test, so the second drive cannot
  // count as converted by accident.
  const otherId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get('hassan.ali@example.com').CustomerID;
  app.db.prepare('DELETE FROM Sale WHERE CustomerID = ?').run(otherId);
  const employeeId = app.db.prepare('SELECT EmployeeID FROM Employee ORDER BY EmployeeID LIMIT 1').get().EmployeeID;
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get().CarID;

  // Two drives that happened; only one of the two customers bought afterwards.
  app.db.prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)').run(carId, customerId, `${dayString(-6)} 10:00`, 'Completed');
  app.db.prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)').run(carId, otherId, `${dayString(-6)} 12:00`, 'Completed');
  insertSale.run(carId, customerId, employeeId, `${dayString(-5)} 09:00`, 500000, 'Cash');

  const html = await (await admin.request('/staff/reports')).text();
  const conversion = /<span class="stat-label">(?:Conversion|نسبة التحويل)<\/span><strong>([٠-٩]+)%<\/strong><span class="muted small">([^<]*)<\/span>/.exec(html);
  assert.ok(conversion, 'the conversion stat is on the page');
  assert.equal(conversion[1], '٥٠', 'one of two completed drives ended in a sale, in Arabic digits');
  assert.match(conversion[2], /١/, 'and it says one of them');
  assert.match(conversion[2], /٢/, 'out of two');
});

test('an empty showroom reports zero, not "null"', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  assert.ok(!html.includes('null'), 'nothing on the page reads "null"');
  const conversion = /<span class="stat-label">(?:Conversion|نسبة التحويل)<\/span><strong>([٠-٩]+)%<\/strong>/.exec(html);
  assert.ok(conversion, 'the stat is still there');
  assert.equal(conversion[1], '٠', 'and it reads zero, in Arabic digits');
});

/**
 * 135, in Arabic: the day view's own lines carried live values (the date, the
 * count), so they escaped the dictionary and the toolbar read half in English.
 * Every line a staff member sees on that page is Arabic now.
 */
test('the day view reads in Arabic, down to the count and the date', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM TestDrive').run();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  seedDrive(app, { date: dayString(0), time: '11:00' });

  const today = await (await admin.request('/staff/test-drives')).text();
  assert.ok(today.includes('النهاردة'), 'the today pill is Arabic');
  assert.ok(today.includes('اعرض اليوم ده'), 'the button under the day field is Arabic');
  assert.match(today, /١ حجز يوم /, 'the count line is Arabic, with the number in front');
  assert.match(today, /تجارب القيادة يوم .+، بالترتيب/, 'and so is the subtitle');
  assert.ok(!today.includes('The drives of'), 'no English subtitle left');
  assert.ok(!today.includes('booking on'), 'no English count line left');
  assert.ok(!today.includes('>Today<'), 'no English today pill left');
  assert.ok(!today.includes('Show this day'), 'no English button left');
});
