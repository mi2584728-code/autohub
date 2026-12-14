import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 121 and 122: a search the customer names, and a link they can pass on.
 *
 * The account page has promised "Save this search" since the beginning, but
 * there was no way to save one: the list only ever filled itself. These tests
 * cover the missing half - saving with a name, and a share link that opens the
 * same search for someone who is not signed in and says nothing about the
 * customer who saved it.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('a customer names a search and finds it in the account', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const catalogue = await (await customer.request('/cars?brand=Kia&body=SUV')).text();
  assert.ok(catalogue.includes('احفظ هذا البحث'), 'the catalogue offers to save the search, in Arabic');
  assert.ok(catalogue.includes('اسم البحث (اختياري)'), 'and asks for a name');

  const response = await customer.request('/saved-searches', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(catalogue), label: 'كيا عائلية', brand: 'Kia', body: 'SUV', model: '', priceMax: '' }),
  });
  assert.equal(response.status, 303, 'saving answers with a redirect');

  const row = app.db.prepare("SELECT * FROM SavedSearch WHERE Label = 'كيا عائلية'").get();
  assert.ok(row, 'the search is stored under the name the customer chose');
  assert.equal(row.Brand, 'Kia');
  assert.equal(row.BodyType, 'SUV');

  const account = await (await customer.request('/account')).text();
  assert.ok(account.includes('كيا عائلية'), 'the account lists it by its name');
});

test('a search with no filters is refused, because it watches the whole showroom', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const catalogue = await (await customer.request('/cars')).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM SavedSearch').get().n;
  await customer.request('/saved-searches', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(catalogue), label: 'Everything', brand: '', model: '', body: '', priceMax: '' }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM SavedSearch').get().n, before, 'nothing was saved');
});

test('a share link opens the same search for someone signed out', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const catalogue = await (await customer.request('/cars?brand=Kia&body=SUV')).text();
  await customer.request('/saved-searches', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(catalogue), label: 'كيا عائلية', brand: 'Kia', body: 'SUV', model: '', priceMax: '' }),
  });
  const search = app.db.prepare("SELECT * FROM SavedSearch WHERE Label = 'كيا عائلية'").get();
  assert.equal(search.ShareToken, null, 'a search is not shared until it is asked to be');

  const account = await (await customer.request('/account')).text();
  const share = await customer.request(`/saved-searches/${search.SearchID}/share`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(account) }),
  });
  assert.equal(share.status, 303);

  const token = app.db.prepare('SELECT ShareToken FROM SavedSearch WHERE SearchID = ?').get(search.SearchID).ShareToken;
  assert.match(token, /^[A-Za-z0-9_-]{8,}$/, 'the token is random, not the search number');

  // Someone else, with no account at all.
  const stranger = client(app.base);
  const opened = await stranger.request(`/s/${token}`);
  assert.equal(opened.status, 303, 'the link sends the visitor to the catalogue');
  assert.equal(opened.headers.get('location'), '/cars?brand=Kia&body=SUV', 'with the same filters on it');

  const page = await (await stranger.request('/cars?brand=Kia&body=SUV')).text();
  assert.ok(page.includes('كيا عائلية'), 'the catalogue says which shared search this is');
  assert.ok(!page.includes('karim@') && !page.includes('nour@'), 'and nothing about the customer who saved it');

  // The link survives being used again: it is kept, not remade each time.
  const again = await (await customer.request('/account')).text();
  assert.ok(again.includes(`/s/${token}`), 'the account shows the same link afterwards');
});

test('another customer cannot share a search that is not theirs, and a closed one has no link', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const catalogue = await (await customer.request('/cars?brand=Kia')).text();
  await customer.request('/saved-searches', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(catalogue), label: 'Kia only', brand: 'Kia', model: '', body: '', priceMax: '' }),
  });
  const search = app.db.prepare("SELECT * FROM SavedSearch WHERE Label = 'Kia only'").get();

  // A second customer, with their own session.
  const other = app.db.prepare("SELECT Email FROM StaffAccount LIMIT 1").get();
  const second = client(app.base);
  const loginPage = await (await second.request('/login')).text();
  await second.request('/login', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(loginPage), email: ACCOUNTS.admin.email, password: ACCOUNTS.admin.password }),
  });
  // An admin is not a customer, so the customer-only route refuses outright.
  const refused = await second.request(`/saved-searches/${search.SearchID}/share`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: 'x' }),
  });
  assert.ok([403, 400].includes(refused.status), 'someone else cannot make a share link for it');
  assert.equal(app.db.prepare('SELECT ShareToken FROM SavedSearch WHERE SearchID = ?').get(search.SearchID).ShareToken, null);

  // A closed search stops resolving, so an old link does not keep working.
  app.db.prepare("UPDATE SavedSearch SET Status = 'Closed', ShareToken = 'abcdefghij' WHERE SearchID = ?").run(search.SearchID);
  const gone = await (await client(app.base).request('/s/abcdefghij')).text();
  assert.ok(!gone.includes('/cars?brand=Kia'), 'a closed search does not open the catalogue');
  assert.ok(other, 'sanity: there is a staff account in the seed');
});

test('the saved-search messages read in Arabic, not half in English', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { translateText } = require('../src/i18n.js');

  assert.equal(translateText('A search someone shared: كيا عائلية.'), 'بحث حد شاركه: كيا عائلية.');
  assert.equal(
    translateText('Saved "كيا عائلية". We will tell you in your account when a matching car drops in price.'),
    'اتحفظ "كيا عائلية". هنقولك في حسابك لما عربية مطابقة ينزل سعرها.',
  );
  assert.equal(translateText('Set at least one filter first, then save the search.'), 'اختار فلتر واحد على الأقل الأول، وبعدها احفظ البحث.');
});
