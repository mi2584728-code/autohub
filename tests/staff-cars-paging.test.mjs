import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 251: the staff car list prints a page, not the whole stock.
 *
 * With three thousand cars on the demo floor the page was 8 MB of HTML. The list
 * now carries fifty cars at a time, counts the whole stock above the table so it
 * never looks shorter than it is, and keeps the search and the status filter when
 * the page changes. The CSV download still takes every matching car.
 */

const editIds = (html) => [...new Set([...html.matchAll(/\/staff\/cars\/(\d+)\/edit/g)].map((m) => m[1]))];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // The language is remembered per account, so the numbers below are read in English.
  await admin.request('/language?lang=en&next=/staff/cars');
  return { app, admin };
}

test('the list shows fifty cars a page and counts the whole stock', async (t) => {
  const { app, admin } = await ready(t);
  const total = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL').get().n;
  assert.ok(total > 100, `the demo has more than one page of stock (${total})`);

  const first = await (await admin.request('/staff/cars')).text();
  assert.equal(editIds(first).length, 50, 'fifty rows on the page');
  assert.match(first, new RegExp(`${total.toLocaleString('en-US')} cars`), 'the count above the table is the whole stock');
  const pages = Math.ceil(total / 50);
  assert.match(first, new RegExp(`Page 1 of ${pages}`), 'and the pager says which page this is');

  const second = await (await admin.request('/staff/cars?page=2')).text();
  const firstIds = new Set(editIds(first));
  const secondIds = editIds(second);
  assert.equal(secondIds.length, 50, 'the second page is full too');
  assert.deepEqual(secondIds.filter((id) => firstIds.has(id)), [], 'and carries no car from the first');
});

test('the search and the status filter stay on when the page changes', async (t) => {
  const { app, admin } = await ready(t);
  const brand = app.db
    .prepare("SELECT Brand, COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available' GROUP BY Brand ORDER BY n DESC LIMIT 1")
    .get();
  assert.ok(brand.n > 50, `a brand with more than one page (${brand.Brand}, ${brand.n})`);
  const url = `/staff/cars?q=${encodeURIComponent(brand.Brand)}&status=Available`;
  const html = await (await admin.request(url)).text();
  const next = /<a class="page-btn[^"]*" href="([^"]*page=2[^"]*)"/.exec(html);
  assert.ok(next, 'there is a next page');
  const href = next[1].replace(/&amp;/g, '&');
  assert.match(href, new RegExp(`q=${brand.Brand}`), 'the search rides along');
  assert.match(href, /status=Available/, 'and so does the status');

  const page2 = await (await admin.request(href)).text();
  const cars = editIds(page2);
  assert.ok(cars.length > 0, 'page two of the filtered list has cars');
  for (const id of cars.slice(0, 5)) {
    const row = app.db.prepare('SELECT Brand, Status FROM Car WHERE CarID = ?').get(Number(id));
    assert.equal(row.Brand, brand.Brand, 'every car on the filtered page matches the search');
    assert.equal(row.Status, 'Available', 'and the status');
  }
});

test('a page past the end shows the last page, not an empty table', async (t) => {
  const { app, admin } = await ready(t);
  const total = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL').get().n;
  const pages = Math.ceil(total / 50);
  const beyond = await (await admin.request('/staff/cars?page=999')).text();
  const last = await (await admin.request(`/staff/cars?page=${pages}`)).text();
  assert.deepEqual(editIds(beyond), editIds(last), 'asking for page 999 lands on the last page');
  assert.match(beyond, new RegExp(`Page ${pages} of ${pages}`), 'and says so');
});

test('one car and no cars each read honestly', async (t) => {
  const { app, admin } = await ready(t);
  const one = app.db.prepare("SELECT Model FROM Car WHERE DeletedAt IS NULL AND Plate IS NOT NULL GROUP BY Model HAVING COUNT(*) = 1 LIMIT 1").get();
  if (one) {
    const html = await (await admin.request(`/staff/cars?q=${encodeURIComponent(one.Model)}`)).text();
    assert.equal(editIds(html).length, 1, 'the one car is on the page');
    assert.match(html, /toolbar-count">1 car</, 'and the count says one car, not one cars');
    assert.doesNotMatch(html, /class="pagination"/, 'a single page needs no pager');
  }

  const none = await (await admin.request('/staff/cars?q=zzzznotacarmodel')).text();
  assert.equal(editIds(none).length, 0, 'nothing matches');
  assert.match(none, /No cars match/, 'the table says so');
  assert.match(none, /0 cars/, 'and the count is zero, not blank');
});

test('the CSV download still carries every matching car, not the page', async (t) => {
  const { app, admin } = await ready(t);
  const total = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL').get().n;
  const response = await admin.request('/staff/cars/export.csv');
  assert.equal(response.status, 200, 'the admin takes the file');
  const text = await response.text();
  const lines = text.trim().split(/\r?\n/);
  assert.equal(lines.length - 1, total, 'one line per car in the stock, not fifty');
});
