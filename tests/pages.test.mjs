import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, useEnglish, ACCOUNTS } from './helpers.mjs';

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
