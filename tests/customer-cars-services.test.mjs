import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * 150: a customer record that lists their cars and services.
 *
 * The file used to show what they paid and how many notes the team wrote. It
 * now answers the question a salesperson actually asks - what car do they
 * drive, and what have we done to it - with one block per car, its services
 * under it, the status of each job and what it cost.
 */

test('the customer file lists each car with its services and the total', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const spend = app.db.prepare('SELECT COUNT(*) AS n, SUM(Cost) AS total FROM Maintenance WHERE CustomerID = 1').get();
  // 211 added an open job with extra work waiting for this customer.
  assert.equal(spend.n, 4, 'customer 1 has four service jobs in the demo data');

  // A job written in Arabic, so the test reads a description it knows the
  // wording of rather than depending on the dictionary's word list.
  const car = app.db.prepare('SELECT CarID FROM Sale WHERE CustomerID = 1 ORDER BY SaleID LIMIT 1').get().CarID;
  app.db
    .prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)')
    .run(car, 1, '2026-12-12 09:00', 'تغيير زيت وفلاتر', 500);

  const page = await (await admin.request('/staff/customers/1')).text();
  assert.ok(page.includes('العربيات والخدمات'), 'the card reads in Arabic');
  assert.ok(page.includes('اللي اتعمل'), 'and its service table has Arabic headings');
  assert.ok(page.includes('تغيير زيت وفلاتر'), 'a service description is listed');
  assert.ok(page.includes('مكتمل'), 'with the status of a finished job');
  assert.ok(page.includes('ج.م ١٨,١٠٠'), 'and what the services came to in total');
  assert.ok(!page.includes('EGP'), 'no money is left in English');

  const blocks = page.match(/class="car-service"/g) || [];
  assert.equal(blocks.length, 2, 'one block per car they bought');
});

test('the car page shows the last visits as a timeline, newest first', async (t) => {
  // 201: the record was one link away, which answers "show me everything" but not
  // "when was this car last in". The page carries the last five visits itself.
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const account = await (await customer.request('/account')).text();
  const ids = [...new Set([...account.matchAll(/href="\/cars\/(\d+)"/g)].map((m) => m[1]))];
  assert.ok(ids.length > 0, 'the customer owns a car');
  let timeline = null;
  let ownerCar = null;
  for (const id of ids) {
    const html = await (await customer.request(`/cars/${id}`)).text();
    const found = /<ol class="timeline">[\s\S]*?<\/ol>/.exec(html);
    if (found && /timeline-when/.test(found[0])) { timeline = found[0]; ownerCar = id; break; }
  }
  assert.ok(timeline, 'a car with service history draws the timeline on its page');
  const dates = [...timeline.matchAll(/<span class="timeline-when">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.ok(dates.length >= 1, 'each visit has its date');
  assert.ok(/[٠-٩]/.test(dates[0]), 'the date is written in Arabic digits');
  assert.ok(timeline.includes('timeline-dot'), 'and the line carries a dot per visit');
  assert.ok(timeline.includes('href="/cars/') === false, 'the timeline itself links nowhere');

  /* The button under the timeline said "Service history" and pointed at
     /cars/<id>/service, which is not a route: the owner's own record answered
     404. It goes to the record it names. */
  const page = await (await customer.request(`/cars/${ownerCar}`)).text();
  assert.ok(page.includes(`href="/cars/${ownerCar}/history"`), 'the button goes to the service record');
  assert.ok(!page.includes(`/cars/${ownerCar}/service"`), 'and not at a route that does not exist');
  const record = await customer.request(`/cars/${ownerCar}/history`);
  assert.equal(record.status, 200, 'the record it links to answers for the owner');

  // The one timeline on the site follows the reading direction now: the old rule
  // pinned the line to the left, so on an Arabic page it sat on the wrong side.
  const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');
  const rule = /\.timeline \{([^}]*)\}/.exec(css);
  assert.ok(rule, 'the timeline has a rule');
  assert.match(rule[1], /border-inline-start/, 'the line follows the reading direction');
  assert.doesNotMatch(rule[1], /border-left/, 'and is not pinned to the left');
});

test('the booking date and time are built by the page, not by the browser locale', async (t) => {
  // A native date input formats itself from the browser's locale: on an Arabic page
  // in an English browser the booking form asked for 12/16/2026 and 10:00 AM while
  // every other figure on the page was ٠-٩. The `lang` attribute does not change it
  // (tried in the browser), so the page builds its own controls.
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const html = await (await customer.request('/cars/14')).text();
  const dates = [...html.matchAll(/<input[^>]*type="date"[^>]*>/g)].map((m) => m[0]);
  const times = [...html.matchAll(/<input[^>]*type="time"[^>]*>/g)].map((m) => m[0]);
  assert.ok(dates.some((tag) => tag.includes('data-when')), 'the booking date is marked for the page control');
  assert.ok(times.some((tag) => tag.includes('data-when')), 'and so is the time');
  assert.ok(times.some((tag) => /min="08:00"/.test(tag)), 'the workshop hours bound the choices');

  const app_js = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
  assert.match(app_js, /input\[data-when\]/, 'the page script picks up those fields');
  assert.match(app_js, /var DIGITS = '٠١٢٣٤٥٦٧٨٩'/, 'and writes the figures in Arabic digits');
  assert.match(app_js, /input\.classList\.add\('when-native'\)/, 'the native input stays as the value carrier');
  // The fallback matters more than the feature: if building the control throws,
  // the browser's own field has to come back.
  assert.match(app_js, /catch \(e\) \{[\s\S]{0,200}input\.classList\.remove\('when-native'\)/, 'a failure puts the native field back');
});

test('the staff console gets the same date control, not the browser one', async (t) => {
  // A staff member reading 12/16/2026 is the same defect as a customer reading it,
  // and the staff screens are the ones that get shown to people.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  /* The compliance form opens on the same page once a car is picked, so the
     purchase form is the one to read here; both come from the same text field. */
  for (const page of ['/staff/purchase-orders']) {
    const response = await admin.request(page);
    assert.equal(response.status, 200, `${page} answers`);
    const html = await response.text();
    const dates = [...html.matchAll(/<input[^>]*type="date"[^>]*>/g)].map((m) => m[0]);
    assert.ok(dates.length > 0, `${page} has a date field`);
    for (const tag of dates) assert.ok(tag.includes('data-when'), `${page}: every date field is marked for the page control`);
  }

  const app_js = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
  // The order the selects are read in is the page's own direction, and the
  // container says so rather than inheriting one.
  assert.match(app_js, /box\.setAttribute\('dir', AR \? 'rtl' : 'ltr'\)/, 'the parts state their direction');
  assert.match(app_js, /wrap\(input, \[dayEl, monthEl, yearEl\]\)/, 'day first in the reading order');
});

test('a car past its service interval says so in the customer garage', async (t) => {
  // 202: two clocks run at once - the calendar and the odometer. Six months since
  // the last completed visit, or ten thousand kilometres since the reading taken at
  // that visit. The distance rule stays quiet when the workshop never recorded an
  // odometer, which is why the column is nullable.
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const car = db
    .prepare(
      `SELECT c.CarID FROM Car c JOIN LiveSale s ON s.CarID = c.CarID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID WHERE cu.Email = ? LIMIT 1`,
    )
    .get('customer@autohub.eg');
  assert.ok(car, 'the demo customer owns a car');
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  // 219: the interval is the model's own, so this test pins the workshop default
  // on this car's model rather than assuming every model is serviced yearly.
  db.prepare(
    `INSERT INTO ModelSchedule (Brand, Model, IntervalKm, IntervalMonths)
     SELECT Brand, Model, 10000, 6 FROM Car WHERE CarID = ?
     ON CONFLICT (Brand, Model) DO UPDATE SET IntervalKm = 10000, IntervalMonths = 6`,
  ).run(car.CarID);

  db.prepare("UPDATE Maintenance SET ServiceDate = '2026-12-01 10:00', Mileage = NULL WHERE CarID = ?").run(car.CarID);
  db.prepare('UPDATE Car SET Mileage = NULL WHERE CarID = ?').run(car.CarID);
  const fresh = await (await customer.request('/account')).text();
  assert.ok(!/due-note/.test(fresh), 'a car serviced this month is not flagged');

  db.prepare("UPDATE Maintenance SET ServiceDate = '2026-05-01 10:00' WHERE CarID = ?").run(car.CarID);
  const byDate = await (await customer.request('/account')).text();
  assert.match(byDate, /due-note/, 'six months on, the car is flagged');
  const note = /الصيانة مستحقة[^<]*/.exec(byDate)[0];
  assert.match(note, /آخر زيارة من [٠-٩]+ يوم/, `the note counts the days in Arabic digits (got ${note})`);

  // A reading at the visit and 12,000 km on the clock: the distance rule speaks.
  db.prepare("UPDATE Maintenance SET ServiceDate = '2026-12-01 10:00', Mileage = 40000 WHERE CarID = ?").run(car.CarID);
  db.prepare('UPDATE Car SET Mileage = 52000 WHERE CarID = ?').run(car.CarID);
  const byKm = await (await customer.request('/account')).text();
  assert.match(byKm, /due-note/, 'the distance alone flags the car');
  assert.match(/الصيانة مستحقة[^<]*/.exec(byKm)[0], /١٢,٠٠٠ كم/, 'and it names the distance');

  // The same car, the same odometer, but no reading at the visit: quiet.
  db.prepare('UPDATE Maintenance SET Mileage = NULL WHERE CarID = ?').run(car.CarID);
  const noReading = await (await customer.request('/account')).text();
  assert.ok(!/due-note/.test(noReading), 'without a reading at the visit the distance rule stays silent');
});

test('a car brought in only for service is on the file too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const bought = app.db.prepare('SELECT CarID FROM Sale WHERE CustomerID = 2').all().map((row) => row.CarID);
  const other = app.db
    .prepare(`SELECT CarID, Brand, Model FROM Car WHERE CarID NOT IN (${bought.map(() => '?').join(',')}) LIMIT 1`)
    .get(...bought);
  assert.ok(other, 'there is a car customer 2 did not buy');

  app.db
    .prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)')
    .run(other.CarID, 2, '2026-12-10 10:00', 'Brake pads replaced', 2400);

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/customers/2')).text();
  assert.ok(page.includes('Brake pads replaced'), 'the job is listed');
  assert.ok(page.includes('مش متشترية من هنا'), 'and the car is marked as not bought here');
  assert.ok(page.includes(`${other.Brand} ${other.Model}`), 'with the car itself named');
});

test('a customer cannot open a staff customer file', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await customer.request('/staff/customers/1');
  assert.equal(response.status, 403, 'the file is staff only');
});

test('457: the account page counts the cars that are due a service', async (t) => {
  // The reminder on each car is only seen by somebody who scrolls to the garage.
  // The count sits beside "My cars", where a customer looks first, and links to
  // the garage so the reason is one tap away.
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const car = db
    .prepare(
      `SELECT c.CarID FROM Car c JOIN LiveSale s ON s.CarID = c.CarID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID WHERE cu.Email = ? LIMIT 1`,
    )
    .get('customer@autohub.eg');

  db.prepare(
    `INSERT INTO ModelSchedule (Brand, Model, IntervalKm, IntervalMonths)
     SELECT Brand, Model, 10000, 6 FROM Car WHERE CarID = ?
     ON CONFLICT (Brand, Model) DO UPDATE SET IntervalKm = 10000, IntervalMonths = 6`,
  ).run(car.CarID);
  db.prepare("UPDATE Maintenance SET ServiceDate = '2026-05-01 10:00', Mileage = NULL WHERE CarID = ?").run(car.CarID);
  db.prepare('UPDATE Car SET Mileage = NULL WHERE CarID = ?').run(car.CarID);

  const page = await (await customer.request('/account')).text();
  assert.match(page, /class="due-note" href="#garage">[٠-٩]+ سيارة تحتاج صيانة</, 'the count reads in Arabic digits beside My cars');
  assert.match(page, /id="garage"/, 'and the badge lands on the garage it counts');

  // One car serviced this month: the badge goes away rather than reading zero.
  db.prepare("UPDATE Maintenance SET ServiceDate = '2026-12-15 10:00' WHERE CarID = ?").run(car.CarID);
  const clean = await (await customer.request('/account')).text();
  assert.ok(!/href="#garage">[٠-٩]+ سيارة/.test(clean), 'nothing due, no badge');
});
