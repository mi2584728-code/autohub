import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 240, 241 and 242: the three averages on the reports page.
 *
 * Each figure is checked against the database rather than against a number
 * typed into the test, and the test-drive figure must count only completed
 * drives, so a cancelled booking is not a customer who drove the car.
 */

const arabicToNumber = (text) =>
  Number(
    String(text)
      .replace('ج.م', '') // the currency's dot would otherwise read as a decimal point
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[^\d.-]/g, ''),
  );

function averagesRows(html) {
  // By id, not by the heading: the jump nav at the top of the page repeats the
  // section names, and the heading is no longer the first place they appear.
  const start = html.indexOf('id="averages"');
  assert.ok(start >= 0, 'the averages card is on the page');
  const block = html.slice(start, html.indexOf('</section>', start));
  return [...block.matchAll(/<tr><td>([^<]+)<\/td><td class="num">([^<]+)<\/td><\/tr>/g)].map((m) => ({
    label: m[1],
    value: arabicToNumber(m[2]),
  }));
}

test('the three averages match the database', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const rows = averagesRows(await (await admin.request('/staff/reports')).text());
  assert.equal(rows.length, 5, 'three averages, the discount and the enquiry-to-sale time');

  const days = app.db
    .prepare("SELECT ROUND(AVG(julianday('now') - julianday(i.ArrivedAt))) AS d FROM Car c JOIN CarIntake i ON i.CarID = c.CarID WHERE c.Status = 'Available'")
    .get().d;
  const price = app.db.prepare('SELECT ROUND(AVG(Amount)) AS a FROM LiveSale').get().a;
  const completed = app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE Status = 'Completed'").get().n;
  const sales = app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale').get().n;

  assert.equal(rows[0].value, days, 'average days in stock');
  assert.equal(rows[1].value, price, 'average sale price');
  assert.equal(rows[2].value, Number((completed / sales).toFixed(1)), 'test drives per sale');
});

test('a cancelled test drive does not count', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = averagesRows(await (await admin.request('/staff/reports')).text())[2].value;

  const drive = app.db.prepare('SELECT TestDriveID AS id FROM TestDrive LIMIT 1').get();
  app.db.prepare("UPDATE TestDrive SET Status = 'Cancelled' WHERE TestDriveID = ?").run(drive.id);
  const after = averagesRows(await (await admin.request('/staff/reports')).text())[2].value;

  const completed = app.db.prepare("SELECT COUNT(*) AS n FROM TestDrive WHERE Status = 'Completed'").get().n;
  const sales = app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale').get().n;
  assert.equal(after, Number((completed / sales).toFixed(1)), 'the figure follows the completed drives only');
  assert.ok(after <= before, 'and cancelling a drive never raises it');
});
