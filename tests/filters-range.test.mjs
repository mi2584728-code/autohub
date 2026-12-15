import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 118, 119 and 120: body type, the year range and the mileage range.
 *
 * Body type and the year range were already in the filters; these tests are what
 * proves they narrow the list rather than only appearing in the form. Mileage is
 * new: the demo stock has no reading on most cars, and a car without a reading
 * is not a car with no kilometres, so a mileage filter leaves it out.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];
const cardIds = (page) => [...new Set([...page.matchAll(/href="\/cars\/(\d+)"/g)].map((m) => Number(m[1])))];

test('the body type filter lists only that body type', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const html = await (await browser.request('/cars?body=SUV')).text();
  const ids = cardIds(html);
  assert.ok(ids.length > 0, 'there are SUVs');
  for (const carId of ids) {
    const body = app.db.prepare('SELECT BodyType FROM CarSpec WHERE CarID = ?').get(carId).BodyType;
    assert.equal(body, 'SUV', 'every card on the page is an SUV');
  }
  assert.ok(/<select[^>]*name="body"><option value="">أي نوع<\/option>/.test(html), 'the body filter is in the Arabic form');
  assert.ok(html.includes('>إس يو في<'), 'SUV reads in Arabic on the menu, as the body type it is rather than as a drivetrain');
});

test('the year range keeps the cars between the two years', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const html = await (await browser.request('/cars?yearMin=2024&yearMax=2025')).text();
  const ids = cardIds(html);
  assert.ok(ids.length > 0, 'there are cars from those years');
  for (const carId of ids) {
    const year = app.db.prepare('SELECT Year FROM Car WHERE CarID = ?').get(carId).Year;
    assert.ok(year >= 2024 && year <= 2025, `car ${carId} is a ${year}, inside the range`);
  }
});

test('a mileage filter keeps the cars that have a reading, and only those', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // Start from no readings at all, so the only cars the filter can find are the
  // two this test records: one under the line, one over it.
  app.db.prepare('UPDATE Car SET Mileage = NULL').run();
  const cars = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID ASC LIMIT 2").all();
  const [near, far] = cars.map((row) => row.CarID);
  app.db.prepare('UPDATE Car SET Mileage = 42000 WHERE CarID = ?').run(near);
  app.db.prepare('UPDATE Car SET Mileage = 160000 WHERE CarID = ?').run(far);

  const html = await (await browser.request('/cars?mileageMax=50000')).text();
  const ids = cardIds(html);
  assert.ok(ids.includes(near), 'the car under the line is listed');
  assert.ok(!ids.includes(far), 'the car over the line is not');
  for (const carId of ids) {
    const mileage = app.db.prepare('SELECT Mileage FROM Car WHERE CarID = ?').get(carId).Mileage;
    assert.ok(mileage !== null && mileage <= 50000, 'every card has a reading inside the range');
  }

  // The car's own page says the reading, in a form a person can read: the
  // page's own digits and Arabic units. It used to read "42,000 km" - a Latin
  // number in an Arabic sentence, which is the one line on the car page that
  // stayed half English.
  const detail = await (await browser.request(`/cars/${near}`)).text();
  assert.match(detail, /٤٢,٠٠٠\s*كم/, 'the car page shows the reading in the page\'s digits and units');
  assert.ok(!detail.includes('42,000 km'), 'and no longer in Latin digits');
  assert.ok(detail.includes('العداد'), 'and it is labelled in Arabic');
  // A car without a reading says nothing about mileage rather than claiming zero.
  const other = app.db.prepare("SELECT CarID FROM Car WHERE Mileage IS NULL AND Status = 'Available' AND DeletedAt IS NULL LIMIT 1").get().CarID;
  const blank = await (await browser.request(`/cars/${other}`)).text();
  assert.ok(!blank.includes('<dt>العداد</dt>'), 'a car with no reading has no mileage row');

  // Staff can record one, and a blank field clears it.
  const staffHtml = await (await admin.request(`/staff/cars/${far}/edit`)).text();
  const form = { _csrf: csrfOf(staffHtml), brand: 'Kia', model: 'Seltos', year: '2025', color: 'Silver', price: '1500000', vin: '', mileage: '', branchId: String(app.db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(far).BranchID) };
  const cleared = await admin.request(`/staff/cars/${far}`, { method: 'POST', body: new URLSearchParams(form) });
  assert.equal(cleared.status, 303);
  assert.equal(app.db.prepare('SELECT Mileage FROM Car WHERE CarID = ?').get(far).Mileage, null, 'a blank field clears the reading');
});
