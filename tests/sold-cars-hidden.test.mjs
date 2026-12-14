import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client, login, useEnglish, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PUBLIC_STATUSES, CAR_STATUSES } = require('../src/statuses');

/**
 * Idea 97: a sold car stays visible to staff and hides from customers.
 *
 * A sold car is not stock. It should not appear in the catalogue a visitor
 * filters, and the status list a visitor is offered should not include it - but
 * staff still need it, and a link to a sold car must still open so an invoice or
 * an old message does not rot.
 */

test('the customer status list leaves Sold out, and the staff list keeps it', () => {
  assert.ok(!PUBLIC_STATUSES.includes('Sold'), 'Sold must not be a customer filter');
  assert.ok(CAR_STATUSES.includes('Sold'), 'staff still work with Sold');
  assert.deepEqual(PUBLIC_STATUSES, ['Available', 'Reserved', 'In Maintenance']);
});

test('a sold car does not appear in the catalogue, even when asked for by name', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const sold = app.db.prepare("SELECT CarID, Brand, Model FROM Car WHERE Status = 'Sold' LIMIT 1").get();
  assert.ok(sold, 'the demo should hold at least one sold car');
  const marker = `href="/cars/${sold.CarID}"`;

  const browser = await useEnglish(client(app.base));
  const listing = await (await browser.request('/cars?limit=100')).text();
  assert.doesNotMatch(listing, new RegExp(marker), 'a sold car should not be in the catalogue');

  const asked = await (await browser.request(`/cars?status=Sold&limit=100`)).text();
  assert.doesNotMatch(asked, new RegExp(marker), 'asking for Sold must not list it either');
  assert.match(asked, /name="status"/, 'the filter is still on the page');
  assert.doesNotMatch(asked, /<option value="Sold"/, 'and Sold is not one of the choices');

  // "All" is the widest choice a visitor has, and it still stops at the sold shelf.
  const all = await (await browser.request('/cars?status=All&limit=100')).text();
  assert.doesNotMatch(all, new RegExp(marker), 'All must not reach the sold cars');
});

test('a sold car tells a visitor it is gone instead of inviting a purchase', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sold = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Sold' LIMIT 1").get();

  const english = await useEnglish(client(app.base));
  const page = await (await english.request(`/cars/${sold.CarID}`)).text();
  assert.match(page, /This car has been sold\./, 'the page should say the car is gone');
  assert.doesNotMatch(page, /Log in to book a test drive/, 'and must not ask a visitor to log in and buy it');

  // The Arabic page is the one a customer here lands on: same block, in Arabic.
  const arabic = await (await client(app.base).request(`/cars/${sold.CarID}`)).text();
  assert.match(arabic, /السيارة دي اتباعت\./, 'the Arabic page says it too');
  assert.doesNotMatch(arabic, /Log in to book a test drive/, 'with no English line left behind');
});

test('staff still see sold cars in their own list', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sold = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Sold' LIMIT 1").get();

  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const staffList = await (await session.request('/staff/cars?status=Sold')).text();
  assert.match(staffList, new RegExp(`/cars/${sold.CarID}`), 'the console should still list it');
});

test('a link to a sold car still opens, and offers nothing to buy', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sold = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Sold' LIMIT 1").get();

  const browser = await useEnglish(client(app.base));
  const response = await browser.request(`/cars/${sold.CarID}`);
  assert.equal(response.status, 200, 'an old link should not become a 404');
  const body = await response.text();
  assert.match(body, /Sold/, 'the page should say the car is sold');
  assert.doesNotMatch(body, /Request a test drive/, 'and offer no test drive');
});
