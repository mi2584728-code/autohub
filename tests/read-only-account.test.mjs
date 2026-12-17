import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { startApp, login, client, ACCOUNTS, toNumber } from './helpers.mjs';
import { isWriteTarget } from '../src/read-only-view.js';

/**
 * 186: a demo account that cannot change data.
 *
 * The link to this build goes to strangers, so one login is for looking: every
 * page opens, every form is refused by the server (not hidden and hoped for),
 * and the data is exactly as the next visitor finds it.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function viewer(t) {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  /* The login page's own button, the way a visitor arrives. */
  const page = await (await browser.request('/login')).text();
  await browser.request('/demo-login/viewer', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page) }) });
  return { app, browser };
}

test('the read-only login opens the console and says what it is', async (t) => {
  const { browser } = await viewer(t);
  const home = await (await browser.request('/staff')).text();
  assert.ok(home.includes('جولة للقراءة بس'), 'the console says it is a read-only tour');
  assert.ok(home.includes('لوحة التحكم'), 'and it really is the console');

  /* Every page a manager would open is readable. */
  for (const path of ['/staff/reports', '/staff/inventory', '/staff/test-drives', '/staff/shift-note', '/admin/users']) {
    const response = await browser.request(path);
    assert.equal(response.status, 200, `${path} opens for the read-only tour`);
  }
});

test('a write is refused by the server, and nothing is written', async (t) => {
  const { app, browser } = await viewer(t);
  const notePage = await (await browser.request('/staff/shift-note')).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n;
  const response = await browser.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(notePage), note: 'محاولة تعديل من حساب العرض' }),
  });
  assert.equal(response.status, 303, 'the server sends the reader back');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n, before, 'and writes nothing');

  const home = await (await browser.request('/staff')).text();
  assert.ok(home.includes('دي نسخة العرض للقراءة بس'), 'with an Arabic line saying why');
});

test('the refusal covers a form on another page too, not just one route', async (t) => {
  const { app, browser } = await viewer(t);
  const usersPage = await (await browser.request('/admin/users')).text();
  const target = app.db.prepare("SELECT EmployeeID FROM Employee WHERE Name = ?").get('كريم عادل').EmployeeID;
  const before = app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(target).DeactivatedAt;
  const response = await browser.request(`/admin/users/${target}/deactivate`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(usersPage) }),
  });
  assert.equal(response.status, 303, 'the switch-off is refused');
  assert.equal(
    app.db.prepare('SELECT DeactivatedAt FROM StaffAccount WHERE EmployeeID = ?').get(target).DeactivatedAt,
    before,
    'and the account is untouched',
  );
});

test('an ordinary admin account still writes', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/shift-note')).text();
  const response = await admin.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), note: 'ملاحظة من المدير' }),
  });
  assert.equal(response.status, 303);
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM ShiftNote WHERE Note = 'ملاحظة من المدير'").get().n, 1, 'the note was saved');
});

/* --- 198: the pages hide what the role cannot use --------------------------- */

const STAFF_PAGES = [
  '/staff',
  '/staff/cars',
  '/staff/inventory',
  '/staff/inventory/count',
  '/staff/sales',
  '/staff/reports',
  '/staff/test-drives',
  '/staff/cancellations',
  '/staff/profile',
  '/staff/activity',
  '/staff/customers',
  '/staff/payments',
  '/staff/guide',
];

/** The actions of the POST forms a page carries. */
function postForms(html) {
  return [...html.matchAll(/<form[^>]*>/g)]
    .map((match) => match[0])
    .filter((tag) => /method="post"/i.test(tag))
    .map((tag) => {
      const action = /action="([^"]*)"/.exec(tag);
      return action ? action[1].split('?')[0] : '';
    });
}

test('a read-only login is shown no write form on any console page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  for (const account of [{ email: 'demo@autohub.eg', password: 'Demo@123', label: 'the tour login' }, { ...ACCOUNTS.manager, label: 'the manager' }]) {
    const session = await login(app.base, account.email, account.password);
    for (const path of STAFF_PAGES) {
      const response = await session.request(path);
      if (response.status !== 200) continue;
      const html = await response.text();
      const writes = postForms(html).filter((action) => action !== '/logout');
      assert.deepEqual(writes, [], `${account.label} is offered no write form on ${path}`);
    }
  }
});

test('a read-only login still gets the content the form was wrapping', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const sheet = await (await session.request('/staff/inventory/count')).text();
  assert.ok(sheet.includes('ورقة الجرد'), 'the count sheet still reads');
  assert.ok(sheet.includes('tick-box'), 'with a box beside every car');
  assert.ok(sheet.includes('اطبع الورقة'), 'and the print button, which changes nothing');

  const cars = await (await session.request('/staff/cars')).text();
  assert.ok(cars.includes('السيارات'), 'the car list still reads');
  assert.ok((cars.match(/<tr>/g) || []).length > 10, 'and still has its rows');
});

test('a role that may write still gets its buttons', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const cars = await (await sales.request('/staff/cars')).text();
  const actions = postForms(cars);
  assert.ok(actions.some((action) => /\/delete$/.test(action)), 'the salesperson still sees the delete forms');
  assert.ok(actions.some((action) => /\/feature$/.test(action)), 'and the feature forms');
});

test('a read-only login is offered no link to a page whose job is to write', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  for (const account of [{ ...ACCOUNTS.manager, label: 'the manager' }, { email: 'demo@autohub.eg', password: 'Demo@123', label: 'the tour login' }]) {
    const session = await login(app.base, account.email, account.password);
    for (const path of ['/staff', '/staff/cars', '/staff/sales', '/staff/inventory']) {
      const response = await session.request(path);
      if (response.status !== 200) continue;
      const html = await response.text();
      const writeLinks = [...html.matchAll(/href="(\/staff\/[^"]*)"/g)]
        .map((match) => match[1])
        .filter((href) => isWriteTarget(href));
      assert.deepEqual(writeLinks, [], `${account.label} is offered no write-page link on ${path}`);
    }
  }
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const adminCars = await (await admin.request('/staff/cars')).text();
  assert.ok(/href="\/staff\/cars\/new"/.test(adminCars), 'an admin still gets the add-a-car link');
  assert.ok(/href="\/staff\/cars\/import"/.test(adminCars), 'and the import link');
});

/* --- the count beside the filter row ---------------------------------------- */

test('the car count is readable in full, at every width', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  /* 198 follow-up: the count sat in the muted small text, where the Arabic zero
     is a dot and ٣٠٤٦ read as ٣٤٦ on the screen. It now has its own size, and
     the digits on the page are the digits in the database. */
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/cars')).text();
  const total = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL').get().n;
  /* 251: the count carries its thousands separator now ("٣,٠٤٦ عربية"), so the
     digits are read past the comma; nothing else about the check changes. */
  const shown = /<span class="toolbar-count">([٠-٩,]+)\s*\S*<\/span>/.exec(page);
  assert.ok(shown, 'the count has its own element');
  const digits = shown[1].replace(/,/g, '');
  assert.equal(toNumber(digits), total, 'and the number on the page is the number in the database');
  assert.equal(digits.length, String(total).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]).length, 'no digit is dropped');

  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const branchPage = await (await manager.request('/staff/cars')).text();
  const branchTotal = app.db
    .prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND BranchID = 1')
    .get().n;
  const branchShown = /<span class="toolbar-count">([٠-٩,]+)\s*\S*<\/span>/.exec(branchPage);
  assert.equal(toNumber(branchShown[1].replace(/,/g, '')), branchTotal, "the manager's count is their own branch");

  /* The text can be complete and still unreadable. The Arabic-Indic zero is a
     dot: at 13.5px the page said ٣٠٤٦ and the screen read ٣٤٦. The chip keeps a
     size of its own, and a disabled button is not left looking pressable. */
  const css = await (await admin.request('/assets/styles.css')).text();
  const chip = /\.toolbar-count\s*\{([^}]*)\}/.exec(css);
  assert.ok(chip, 'the count chip has its own rule');
  const size = Number((/font-size:\s*([\d.]+)px/.exec(chip[1]) || [])[1]);
  assert.ok(size >= 16, `the count is big enough for the zero to read (got ${size}px)`);
  assert.match(css, /\.btn-primary\[disabled\]\s*\{[^}]*background/, 'a disabled primary button stops looking blue');
  assert.match(css, /\.btn\[disabled\]\s*\{[^}]*grayscale/, 'every disabled button loses its colour');
});

/* 199: the buttons the read-only pages hide are refused, one by one, by the
   server. 198 proves the page does not offer them; this proves that hiding
   them is not the only thing standing between the tour login and the data.
   The routes are collected from the pages an admin sees, collapsed to their
   shape (/staff/cars/:id/delete) so a form per car is one check, and each one
   is posted as the read-only login with the page's own token. */
const WRITE_SHAPE = (action) => String(action).replace(/\/\d+(?=\/|$)/g, '/:id');

const CONSOLE_PAGES = [
  '/staff', '/staff/cars', '/staff/inventory', '/staff/sales', '/staff/customers',
  '/staff/test-drives', '/staff/requests', '/staff/suppliers', '/staff/purchase-orders',
  '/staff/maintenance', '/admin/users',
];

const KEPT_FORMS = ['/logout', '/language', '/theme', '/branch', '/staff/branch'];

function dbFingerprint(db) {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);
  const hash = createHash('sha1');
  for (const table of tables) {
    const rows = db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
    hash.update(table).update(JSON.stringify(rows));
  }
  return hash.digest('hex');
}

test('every write the read-only pages hide is refused by the server', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  /* What an admin is offered, by route shape. */
  const shapes = new Map();
  for (const path of CONSOLE_PAGES) {
    const response = await admin.request(path);
    if (response.status !== 200) continue;
    const html = await response.text();
    for (const match of html.matchAll(/<form[^>]*method="post"[^>]*action="([^"]+)"/gi)) {
      const action = match[1];
      if (KEPT_FORMS.includes(action.split('?')[0])) continue;
      const shape = WRITE_SHAPE(action);
      if (!shapes.has(shape)) shapes.set(shape, action);
    }
  }
  assert.ok(shapes.size >= 12, `the console offers real writes to check (found ${shapes.size})`);
  for (const shape of ['/staff/cars/:id/delete', '/staff/cars/bulk', '/staff/inventory/import', '/admin/users/:id/deactivate']) {
    assert.ok(shapes.has(shape), `${shape} is among the writes an admin is offered`);
  }

  /* The same routes, posted as the read-only tour. */
  const tour = client(app.base);
  const loginPage = await (await tour.request('/login')).text();
  await tour.request('/demo-login/viewer', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(loginPage) }) });
  const page = await (await tour.request('/staff/cars')).text();
  const token = csrfOf(page);

  const before = dbFingerprint(app.db);
  for (const [shape, action] of shapes) {
    const response = await tour.request(action, { method: 'POST', body: new URLSearchParams({ _csrf: token }) });
    assert.equal(response.status, 303, `${shape} is refused, not carried out`);
  }
  assert.equal(dbFingerprint(app.db), before, 'and not one row of the database changed');
});
