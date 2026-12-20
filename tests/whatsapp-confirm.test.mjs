/**
 * 443: the test drive confirmation, ready to send from WhatsApp.
 *
 * The app has no WhatsApp Business account behind it, so it does not claim to
 * have messaged anybody. It builds the message and the link, and the person at
 * the desk taps once: the car, the branch and the time come from the booking
 * rather than being typed again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { waNumber, confirmLink, confirmMessage } = require('../src/whatsapp.js');

test('443: a local number becomes the international one WhatsApp wants', () => {
  assert.equal(waNumber('0101 234 5678'), '201012345678', 'the leading zero becomes the country code');
  assert.equal(waNumber('+20 101 234 5678'), '201012345678', 'a number already international is left alone');
  assert.equal(waNumber('00201012345678'), '201012345678', 'the 00 prefix is dropped');
  assert.equal(waNumber(''), '', 'no number, no link');
  assert.equal(waNumber(null), '');
});

test('443: the message names the car, the branch and the time in the page language', () => {
  const booking = { phone: '01012345678', customer: 'Ahmed', brand: 'Toyota', model: 'Corolla', when: '18 Dec 2026, 11:00', branch: 'Auto Hub Alexandria' };
  const english = confirmLink(booking, 'en');
  assert.match(english, /^https:\/\/wa\.me\/201012345678\?text=/);
  const said = decodeURIComponent(english.split('?text=')[1]);
  assert.match(said, /Toyota Corolla/);
  assert.match(said, /18 Dec 2026, 11:00/);
  assert.match(said, /Auto Hub Alexandria/);
  assert.ok(!/Auto Hub Auto Hub/.test(said), 'the showroom is named once, not twice');

  const arabic = decodeURIComponent(confirmLink(booking, 'ar').split('?text=')[1]);
  assert.match(arabic, /تويوتا|Toyota/, 'the Arabic message still names the car it was given');
  assert.match(arabic, /أوتو هب الإسكندرية/);
  assert.ok(!/أوتو هب Auto Hub/.test(arabic), 'the Arabic message names the branch in Arabic');
  assert.notEqual(arabic, said, 'and it is not the English sentence');
  assert.match(confirmMessage(booking, 'ar'), /رد هنا/);
});

test('443: the booking list carries the link, built from that booking', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Ftest-drives');

  const drive = db
    .prepare(
      `SELECT t.TestDriveID, substr(t.DriveDate, 1, 10) AS Day, cu.Name AS CustomerName, cu.Phone, c.Brand, c.Model
       FROM TestDrive t JOIN Car c ON c.CarID = t.CarID JOIN Customer cu ON cu.CustomerID = t.CustomerID
       WHERE cu.Phone IS NOT NULL AND cu.Phone <> '' ORDER BY t.DriveDate LIMIT 1`,
    )
    .get();
  assert.ok(drive, 'the demo has a booking with a phone number');

  const html = await (await admin.request(`/staff/test-drives?day=${drive.Day}`)).text();
  const link = /href="(https:\/\/wa\.me\/[^"]+)"/.exec(html);
  assert.ok(link, 'the row carries a WhatsApp link');
  assert.ok(link[1].startsWith(`https://wa.me/${waNumber(drive.Phone)}?text=`), 'to the customer on this booking');
  const said = decodeURIComponent(link[1].split('?text=')[1]);
  assert.match(said, new RegExp(`${drive.Brand} ${drive.Model}`), 'and the message names the car');
  assert.match(said, new RegExp(drive.CustomerName.split(' ')[0]), 'and greets the customer by name');

  // The page says plainly that it does not send anything.
  assert.match(html, /Nothing is sent from this app/, 'the note says the app does not send it');
});

test('443: a customer with no number gets no button', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Ftest-drives');

  // The column is NOT NULL, so "no number" is the empty string in this schema.
  const drive = db
    .prepare("SELECT TestDriveID, substr(DriveDate, 1, 10) AS Day, CustomerID FROM TestDrive ORDER BY DriveDate LIMIT 1")
    .get();
  db.prepare("UPDATE Customer SET Phone = '' WHERE CustomerID = ?").run(drive.CustomerID);
  const html = await (await admin.request(`/staff/test-drives?day=${drive.Day}`)).text();
  assert.ok(!/wa\.me\//.test(html), 'no WhatsApp link without a number');
  assert.match(html, /Confirm on WhatsApp opens WhatsApp/, 'the note about the button is still there');
});
