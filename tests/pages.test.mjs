import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, login, useEnglish, ACCOUNTS, root } from './helpers.mjs';

test('the public pages render', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = client(app.base);

  for (const pathname of ['/', '/cars', '/login', '/register', '/branches', '/chat', '/notify-me', '/trade-in', '/import-request', '/finance', '/sitemap.xml', '/robots.txt']) {
    const response = await visitor.request(pathname);
    assert.equal(response.status, 200, `${pathname} should be 200`);
  }

  // A visitor who has not chosen a language lands on the Arabic site.
  const landing = await (await visitor.request('/')).text();
  assert.match(landing, /<html lang="ar"/, 'a new visitor lands on the Arabic site');
  assert.match(landing, /dir="rtl"/, 'the landing page is right to left');

  await useEnglish(visitor);
  const home = await (await visitor.request('/')).text();
  assert.match(home, /<html lang="en"/, 'the language switch works');
  assert.match(home, /Auto Hub/);
  assert.match(home, /href="\/cars"/, 'the home page links to the catalogue');

  const cars = await (await visitor.request('/cars')).text();
  assert.match(cars, /in stock/, 'the catalogue reports how many cars are in stock');
});

test('the car page is built, not just text', async (t) => {
  // A page can answer 200 and still be a wall of text: every assertion above
  // reads the words, so a template that lost its tags passes all of them. This
  // one reads the structure a visitor actually sees.
  const app = await startApp();
  t.after(() => app.close());
  const visitor = await useEnglish(client(app.base));

  const list = await (await visitor.request('/cars')).text();
  const id = (list.match(/href="\/cars\/(\d+)"/) || [])[1];
  assert.ok(id, 'the catalogue links to a car');

  const page = await (await visitor.request(`/cars/${id}`)).text();
  assert.match(page, /<h1>[^<]+<\/h1>/, 'the car page has a heading');
  assert.match(page, /<dl class="spec-grid">/, 'the specifications are a definition list');
  assert.ok((page.match(/<dt>/g) || []).length >= 10, 'the specification list has its rows');
  assert.match(page, /<dd>/, 'each specification has a value');
  assert.match(page, /data-instalment[^>]*data-price="\d+"/, 'the instalment calculator is on the page with a price');
  assert.match(page, /<input[^>]*data-down/, 'the calculator has a down-payment control');
  assert.match(page, /data-monthly/, 'the calculator has a result to update');
  assert.match(page, /<nav class="breadcrumb"/, 'the page says where it sits');
  assert.match(page, /id="similar"/, 'the page does not end in a dead end: similar cars sit at the foot');
  const similarBlock = page.slice(page.indexOf('id="similar"'));
  assert.ok((similarBlock.match(/class="car-card"/g) || []).length >= 1, 'the similar strip holds cars');

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const signedIn = await (await customer.request(`/cars/${id}`)).text();
  assert.match(signedIn, /<form[^>]*action="\/test-drives"/, 'the test-drive form is a real form for a signed-in customer');
  assert.match(signedIn, /<form[^>]*action="\/purchases"/, 'so is the purchase request');
  assert.match(signedIn, /<button[^>]*type="submit"/, 'and it has a button to send it');
});

test('search and filters narrow the list', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = await useEnglish(client(app.base));

  // Both pages hold one screenful of cards, so the test compares the number of
  // matches each page reports rather than the size of the HTML.
  const countOf = (html) => {
    const found = html.match(/([0-9,]+) cars? in stock/);
    return found ? Number(found[1].replace(/,/g, '')) : 0;
  };
  const all = await (await visitor.request('/cars')).text();
  const nissan = await (await visitor.request('/cars?q=Nissan')).text();
  assert.match(nissan, /Nissan/);
  assert.ok(countOf(nissan) > 0, 'the search finds Nissans');
  assert.ok(countOf(nissan) < countOf(all), 'the search narrows the list');

  const sold = await (await visitor.request('/cars?status=All&q=Corolla')).text();
  assert.match(sold, /Corolla/, 'a sold car is found when the status filter is All');

  const available = await (await visitor.request('/cars?q=Corolla')).text();
  assert.doesNotMatch(available, /pill-sold/, 'no sold car appears in the available list');
});

test('the staff area needs a login, and the admin area needs an admin', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const anonymous = await client(app.base).request('/staff');
  assert.ok([302, 303].includes(anonymous.status), 'the staff area redirects to the login page');
  assert.match(anonymous.headers.get('location'), /^\/login/);

  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  assert.equal((await sales.request('/staff')).status, 200);
  assert.equal((await sales.request('/admin/users')).status, 403, 'a sales employee cannot open the admin area');
  assert.equal((await sales.request('/account')).status, 403, 'a sales employee is not a customer');

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  assert.equal((await customer.request('/account')).status, 200);
  assert.equal((await customer.request('/staff')).status, 403, 'a customer cannot open the staff area');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  assert.equal((await admin.request('/admin/users')).status, 200);
  assert.equal((await admin.request('/staff/reports')).status, 200);

  // Every admin page lives under /admin, so people type the root of that tree.
  // It used to answer 404; it now sends them to the console.
  const rootOfAdmin = await admin.request('/admin');
  assert.ok([302, 303].includes(rootOfAdmin.status), '/admin sends an admin to the console');
  assert.match(rootOfAdmin.headers.get('location'), /^\/staff/);
  const adminRootForVisitor = await client(app.base).request('/admin');
  assert.ok([302, 303].includes(adminRootForVisitor.status), '/admin sends a visitor to the login page too');
  assert.match(adminRootForVisitor.headers.get('location'), /^\/staff/);
});

test('the schema and API pages show the deliverables inside the app', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const schema = await admin.request('/staff/schema');
  assert.equal(schema.status, 200);
  const schemaHtml = await schema.text();
  assert.match(schemaHtml, /The seven entities/);
  assert.match(schemaHtml, /<svg/, 'the ER diagram is embedded in the page');

  const api = await admin.request('/staff/api');
  assert.equal(api.status, 200);
  const apiHtml = await api.text();
  assert.match(apiHtml, /\/api\/cars/);
  assert.match(apiHtml, /Postman collection/);

  const notes = await admin.request('/docs/schema-notes.md');
  assert.equal(notes.status, 200);
  assert.match(await notes.text(), /The seven entities/);
});

test('a form post without the CSRF token is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const response = await fetch(`${app.base}/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: ACCOUNTS.admin.email, password: ACCOUNTS.admin.password }),
  });
  assert.equal(response.status, 400);
});

test('the account reminds a customer the day before a test drive', async (t) => {
  // 17: the reminder is in the app, not in an inbox, so the test reads the
  // page the customer actually opens.
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const row = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email);
  const car = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' LIMIT 1").get().CarID;

  const pad = (n) => String(n).padStart(2, '0');
  const day = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 11:00`;
  };
  const insert = app.db.prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)');
  insert.run(car, row.CustomerID, day(1), 'Confirmed');
  insert.run(car, row.CustomerID, day(3), 'Confirmed');

  const page = await (await customer.request('/account')).text();
  const reminders = page.match(/id="drive-reminder-\d+"/g) || [];
  assert.equal(reminders.length, 1, 'only tomorrow\'s drive is reminded');
  assert.match(page, /تذكير: تست درايف بكرة/, 'the reminder says which day it is');
});

test('only an admin can cancel a sale', async (t) => {
  // 34: a sale is the record the reports are built from. A sales account can
  // file the paperwork, but undoing a sale is an admin decision.
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const sale = app.db.prepare('SELECT SaleID FROM Sale LIMIT 1').get();

  const page = await (await sales.request('/staff/cancellations')).text();
  const token = (page.match(/name="_csrf" value="([^"]+)"/) || [])[1];
  const attempt = await sales.request('/staff/cancellations', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: token, saleId: String(sale.SaleID), reason: 'Customer changed their mind' }),
  });
  assert.ok([302, 303].includes(attempt.status), 'the form answers with a redirect');
  const still = app.db.prepare('SELECT COUNT(*) AS c FROM Sale WHERE SaleID = ?').get(sale.SaleID).c;
  assert.equal(still, 1, 'the sale is still there after a sales account tried to cancel it');
});

/**
 * 472-474: what a buyer asks before the price - how safe the car is, what
 * warranty comes with it, and how long delivery takes from the branch it stands
 * in. A car with no record says so; it never shows a zero or a guess.
 */
test('the car page says the safety rating, the warranty and the delivery estimate', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = await useEnglish(client(app.base));

  const rated = app.db
    .prepare('SELECT CarID, SafetyRating, WarrantyMonths FROM CarSpec WHERE SafetyRating IS NOT NULL ORDER BY CarID LIMIT 1')
    .get();
  const html = await (await visitor.request(`/cars/${rated.CarID}`)).text();
  assert.match(html, /Safety and warranty/, 'the block is on the page');
  assert.ok(html.includes(`${rated.SafetyRating} / 5`), 'the rating the record holds');
  assert.ok(html.includes(`${rated.WarrantyMonths} months`), 'and the warranty');
  assert.match(html, /Delivery from this branch/);
  assert.match(html, /About \d+ days/, 'and how long delivery takes');

  const blank = app.db.prepare('SELECT CarID FROM CarSpec WHERE SafetyRating IS NULL ORDER BY CarID LIMIT 1').get();
  const blankHtml = await (await visitor.request(`/cars/${blank.CarID}`)).text();
  const card = blankHtml.slice(blankHtml.indexOf('Safety and warranty')).slice(0, 500);
  assert.match(card, /Not recorded/, 'a car with no record says so');
  assert.doesNotMatch(card, /0 \/ 5/, 'and never invents a rating of zero');

  const arabic = client(app.base);
  await arabic.request('/language?lang=ar&next=/cars');
  const arHtml = await (await arabic.request(`/cars/${rated.CarID}`)).text();
  assert.match(arHtml, /الأمان والضمان/, 'the block is in Arabic');
  assert.doesNotMatch(arHtml, /Safety rating|Delivery from this branch|Ask the branch/, 'with no English left in it');
  assert.match(arHtml, /<span dir="ltr">[^<]*\/ 5<\/span>/, 'the rating keeps its order on a right-to-left page instead of reading 5 / 3');
});

/**
 * 225: a car that has been through the workshop and is back on the floor says
 * so, with the date the job finished. A car with an open job does not: it is in
 * the workshop, and the note would be a lie.
 */
test('a car back from a service says so, and one in the workshop does not', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = await useEnglish(client(app.base));

  const back = app.db
    .prepare(
      `SELECT m.CarID FROM Maintenance m
         JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
         JOIN Car c ON c.CarID = m.CarID
        WHERE s.Status = 'Completed' AND c.Status = 'Available' AND c.DeletedAt IS NULL
        ORDER BY s.UpdatedAt DESC LIMIT 1`,
    )
    .get();
  const html = await (await visitor.request(`/cars/${back.CarID}`)).text();
  assert.match(html, /Back in stock after a service on .+/, 'the note is under the title');

  const open = app.db
    .prepare(
      `SELECT m.CarID FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
        WHERE s.Status IN ('Scheduled', 'In Progress') LIMIT 1`,
    )
    .get();
  if (open) {
    const busy = await (await visitor.request(`/cars/${open.CarID}`)).text();
    assert.doesNotMatch(busy, /Back in stock after a service/, 'a car in the workshop is not back in stock');
  }
});

test('the breadcrumb never says the same name twice in a row', () => {
  // The trail is built in the browser from the address, so a test on the served
  // HTML cannot see it. This runs the builder itself, out of public/app.js, on
  // the addresses that can produce a repeat: a page the list knows, a page it
  // does not (the page's own heading becomes the name), and an address with two
  // segments where both fall back to that one heading - which is exactly what a
  // page opened from a local file looks like, and how the repeat was found.
  const src = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
  const source = /function crumbTrail\([\s\S]*?\n  \}/.exec(src);
  assert.ok(source, 'the breadcrumb builder is in app.js');
  const crumbTrail = new Function(`${source[0]}; return crumbTrail;`)();
  const PAGES = { cars: 'السيارات', staff: 'لوحة الموظفين', login: 'تسجيل الدخول' };
  const T = { home: 'الرئيسية', cars: 'السيارات' };

  const cases = [
    [['cars'], 'السيارات'],
    [['staff', 'reminders'], 'تذكيرات الصيانة'],
    [['cars', '12'], 'BMW 320i'],
    [['tmp', 'g-p-cars.html'], 'السيارات'],
    [['login'], ''],
  ];
  for (const [parts, heading] of cases) {
    const trail = crumbTrail(parts, PAGES, T, heading);
    const where = parts.join('/');
    assert.equal(trail[0].label, T.home, `${where}: the trail starts at home`);
    for (let i = 1; i < trail.length; i += 1) {
      assert.notEqual(trail[i].label, trail[i - 1].label, `${where}: "${trail[i].label}" repeats the name before it`);
    }
  }
  assert.equal(crumbTrail(['tmp', 'g-p-cars.html'], PAGES, T, 'السيارات').length, 2, 'home, then the page once');
  assert.equal(crumbTrail(['cars'], PAGES, T, 'السيارات').length, 2, 'and the catalogue is home then cars');
});
