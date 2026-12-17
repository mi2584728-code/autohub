import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

const csrfFrom = (html) => /name="_csrf"\s+value="([^"]+)"/.exec(html)[1];

/**
 * The staff activity feed, and the audit line behind it: who changed what.
 * A manager asking "who dropped the price on the Patrol" should get an answer
 * from the app, not from a database console.
 */

test('the activity feed shows the last day, and only staff can open it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const anonymous = client(app.base);
  const out = await anonymous.request('/staff/activity');
  assert.equal(out.status, 303, 'a visitor is sent to the login page');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await admin.request('/staff/activity');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('/staff/activity'), 'the sidebar links to the feed');
  assert.ok(/sign|login|تسجيل/i.test(html), 'the feed already carries the sign-in line');
});

test('editing a car records what changed, not just that it changed', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const edit = await (await admin.request('/staff/cars/1/edit')).text();
  const token = csrfFrom(edit);
  const before = Number(/name="price"[^>]*value="(\d+)"/.exec(edit)[1]);

  const response = await admin.request('/staff/cars/1', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: token,
      brand: 'Toyota',
      model: 'Corolla',
      year: '2024',
      color: 'White',
      price: String(before - 50000),
      branchId: '1',
    }),
  });
  assert.equal(response.status, 303, 'the edit is accepted');

  const feed = await (await admin.request('/staff/activity')).text();
  const money = (n) => Number(n).toLocaleString('en-US');
  // The action name is translated on an Arabic page, so the row is found by
  // the audit text it carries, not by the English action label.
  const rows = [...feed.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]).filter((cell) => /price /.test(cell));
  assert.ok(rows.length, 'the feed carries the edit');
  const line = rows[0].replace(/&#x27;/g, "'");
  assert.ok(line.includes(money(before)), `the audit line keeps the old price (${line})`);
  assert.ok(line.includes(money(before - 50000)), `the audit line keeps the new price (${line})`);
  assert.match(line, /price /, 'the audit line says which field changed');
});

test('the role matrix names a route for every line and only staff can open it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const anonymous = client(app.base);
  assert.equal((await anonymous.request('/staff/roles')).status, 303, 'a visitor is sent to the login page');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await admin.request('/staff/roles');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('role-matrix'), 'the matrix is on the page');
  const rows = html.match(/<tbody>[\s\S]*?<\/tbody>/)[0];
  /* One row per capability, and one cell per role in the matrix. */
  const { CAPABILITIES, ROLES } = await import('../src/permissions.js');
  assert.equal((rows.match(/<tr>/g) || []).length, CAPABILITIES.length, 'every capability has a row');
  assert.equal(
    (rows.match(/class="yes"/g) || []).length + (rows.match(/class="no muted"/g) || []).length,
    CAPABILITIES.length * ROLES.length,
    'one cell per role per row',
  );
  assert.ok(rows.includes('/admin/users'), 'the admin-only routes are listed');
});

test('stock ageing counts from the day the car arrived, and never from a car that has not arrived', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await admin.request('/staff/stock-ageing');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /[٠-٩]+-[٠-٩]+/, 'the age bands are there, with Arabic digits');

  // The day is the local calendar day, the one the seed and the age bands use.
  // SQLite's date('now') is UTC, and between midnight and 2am in Cairo that is
  // still yesterday: every car that arrived "today" then looks like a car that
  // has not arrived yet.
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const todayString = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const rows = await app.db
    .prepare('SELECT COUNT(*) AS c FROM Car WHERE ArrivalDate IS NULL OR ArrivalDate > ?')
    .get(todayString);
  assert.equal(rows.c, 0, 'every car has an arrival date, and none is in the future');

  const sold = await app.db
    .prepare(
      `SELECT COUNT(*) AS c FROM Car c JOIN Sale s ON s.CarID = c.CarID
       WHERE c.ArrivalDate > substr(s.SaleDate, 1, 10)`,
    )
    .get();
  assert.equal(sold.c, 0, 'no car arrived after it was sold');
});

test('a destructive form asks in the app, not with the browser box', async (t) => {
  // window.confirm cannot be styled, cannot be read as part of the page, and was
  // not wired up at all for the demo reset: that form submitted with no question.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const pages = ['/staff/cars', '/staff/suppliers', '/admin/users', '/admin/branches'];
  let found = 0;
  for (const path of pages) {
    const html = await (await admin.request(path)).text();
    found += (html.match(/data-confirm="/g) || []).length;
  }
  assert.ok(found >= 4, `the delete forms carry a data-confirm message (found ${found})`);

  const cars = await (await admin.request('/staff/cars')).text();
  assert.ok(!/onsubmit="return confirm/.test(cars), 'no browser confirm box is left');

  const script = await (await admin.request('/assets/app.js')).text();
  assert.ok(script.includes('ah-modal'), 'the dialog is built by the page itself');
  assert.ok(script.includes("dataset.ahConfirmed"), 'a confirmed form submits once');
});

test('deleting a car leaves an undo in the message, and the undo works', async (t) => {
  // "Saved" is not enough: the message has to say what was saved and, where the
  // change can be taken back, offer the way back.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const free = await app.db
    .prepare(
      `SELECT CarID FROM Car WHERE CarID NOT IN (SELECT CarID FROM Sale)
       AND CarID NOT IN (SELECT CarID FROM TestDrive)
       AND CarID NOT IN (SELECT CarID FROM Maintenance)
       AND CarID NOT IN (SELECT CarID FROM PurchaseRequest) LIMIT 1`,
    )
    .get();
  assert.ok(free, 'a car with no history exists');

  const list = await (await admin.request('/staff/cars')).text();
  const token = csrfFrom(list);
  const deleted = await admin.request(`/staff/cars/${free.CarID}/delete`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token }),
  });
  assert.equal(deleted.status, 303);
  const after = await (await admin.request('/staff/cars')).text();
  assert.ok(after.includes(`/staff/cars/${free.CarID}/restore`), 'the message carries the way back');
  assert.ok(/flash-action/.test(after), 'the undo is a button in the message');

  const undo = await admin.request(`/staff/cars/${free.CarID}/restore`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfFrom(after) }),
  });
  assert.equal(undo.status, 303);
  const restored = await app.db.prepare('SELECT DeletedAt FROM Car WHERE CarID = ?').get(free.CarID);
  assert.equal(restored.DeletedAt, null, 'the car is back on the floor');
});

test('172: the feed is the last day, with a name on every line', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // One edit from two hours ago and one from thirty hours ago: the feed is the
  // last day, so the first belongs on it and the second does not.
  const insert = app.db.prepare(
    "INSERT INTO ActivityLog (ActorType, ActorID, ActorName, Action, Details, CreatedAt) VALUES ('employee', 2, ?, ?, ?, ?)",
  );
  const at = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  insert.run('كريم عادل', 'حدّث سعر عربية', 'عربية رقم ٧', at(2));
  insert.run('كريم عادل', 'حاجة قديمة', 'من يومين', at(30));

  const page = await (await admin.request('/staff/activity')).text();
  assert.ok(page.includes('حدّث سعر عربية'), 'the last day is on the feed');
  assert.ok(page.includes('كريم عادل'), 'with the name of who did it');
  assert.ok(!page.includes('حاجة قديمة'), 'and yesterday is not');
});

test('174: a sale cannot be deleted, only voided with a reason', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // There is no route that removes a sale: the only way out of the books is a
  // void, which keeps the row and the reason.
  const destructive = app.instance.routes.filter(
    (route) => route.method !== 'GET' && /^\/staff\/sales\/[^/]+$/.test(route.pattern) && !/void|cancel/.test(route.pattern),
  );
  assert.deepEqual(destructive.map((r) => `${r.method} ${r.pattern}`), [], 'no route deletes a sale');

  const sale = app.db.prepare('SELECT * FROM LiveSale ORDER BY SaleID LIMIT 1').get();
  const token = csrfFrom(await (await admin.request('/staff/cancellations')).text());
  const response = await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });
  assert.equal(response.status, 303, 'the void went through');
  const after = app.db.prepare('SELECT * FROM Sale WHERE SaleID = ?').get(sale.SaleID);
  assert.ok(after, 'the sale row is still there');
  assert.ok(after.VoidedAt, 'marked as voided');
  assert.equal(after.VoidReason, 'التمويل لم يُوافق', 'with the reason kept');
});

test('the feed can be narrowed to one person, and says whose trail it is', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // Two people act, so a filter that does nothing would still show both.
  const edit = await (await admin.request('/staff/cars/1/edit')).text();
  const token = csrfFrom(edit);
  await admin.request('/staff/cars/1', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: token, brand: 'Toyota', model: 'Corolla', year: '2024', color: 'White', price: '900000', branchId: '1',
    }),
  });
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const salesEdit = await (await sales.request('/staff/cars/1/edit')).text();
  await sales.request('/staff/cars/1', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfFrom(salesEdit), brand: 'Toyota', model: 'Corolla', year: '2024', color: 'White', price: '890000', branchId: '1',
    }),
  });

  // The demo opens in Arabic; this test reads the English wording.
  await admin.request('/language?lang=en&next=%2F');
  const everyone = await (await admin.request('/staff/activity')).text();
  // The branch picker is a select too, so the person picker is read from its own
  // block rather than from the first select on the page.
  const personBlock = /<select class="input input-sm" name="who">([\s\S]*?)<\/select>/.exec(everyone);
  assert.ok(personBlock, 'the activity toolbar carries a person picker');
  const options = [...personBlock[1].matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map((m) => [m[1], m[2]]);
  assert.ok(options.length >= 1, 'the picker offers the people who acted');
  const name = options[0];
  const [value, label] = name;
  const picked = await (await admin.request(`/staff/activity?who=${encodeURIComponent(value)}`)).text();
  assert.match(picked, new RegExp(`Only what <strong>${label}</strong> did`), 'the page says whose trail it is');
  assert.match(picked, new RegExp(`<option value="${value}" selected>`), 'and the picker keeps the choice');
  const whoColumn = [...picked.matchAll(/<td>([^<]*)<div class="muted small">/g)].map((m) => m[1]);
  assert.ok(whoColumn.length, 'the narrowed feed still has rows');
  assert.deepEqual([...new Set(whoColumn)], [label], 'every row is that person');

  const nobody = await (await admin.request('/staff/activity?who=Not%20A%20Person')).text();
  assert.match(nobody, /Nothing recorded for this person in this range\./, 'an empty filter says so instead of looking broken');
});
