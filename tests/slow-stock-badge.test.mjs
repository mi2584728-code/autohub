import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client } from './helpers.mjs';

const require = createRequire(import.meta.url);
const ui = require('../src/ui');

/**
 * Idea 9: a badge on a car that has sat in stock longer than sixty days.
 *
 * Stock that sits is money that sits, and the showroom page is where someone
 * notices it. The rule is deliberately narrow: only an available car, only past
 * sixty days, and nothing at all when the record has no arrival date.
 */

const day = 86400000;
// The date has to be worked out the same way the badge reads it: the arrival is
// parsed as local midnight, so a UTC-derived date string is a day out whenever
// the clock is on the other side of midnight from UTC, and the test flips
// between 60 and 61 days depending on the hour it is run.
const daysAgo = (days) => {
  const at = new Date();
  at.setHours(0, 0, 0, 0);
  at.setDate(at.getDate() - days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};
const car = (overrides = {}) => ({
  CarID: 7, Brand: 'Fiat', Model: '500', Year: 2021, Price: 400000, Status: 'Available',
  BranchName: 'Auto Hub Alexandria', ArrivalDate: daysAgo(70), ...overrides,
});

test('a car past sixty days carries the badge', () => {
  const card = ui.carCard(car());
  assert.match(card, /60\+ days in stock/);
});

test('sixty days or fewer does not', () => {
  assert.doesNotMatch(ui.carCard(car({ ArrivalDate: daysAgo(60) })), /60\+ days in stock/);
  assert.doesNotMatch(ui.carCard(car({ ArrivalDate: daysAgo(12) })), /60\+ days in stock/);
});

test('a car that is not available does not, and neither does one with no arrival date', () => {
  assert.doesNotMatch(ui.carCard(car({ Status: 'Sold' })), /60\+ days in stock/);
  assert.doesNotMatch(ui.carCard(car({ Status: 'Reserved' })), /60\+ days in stock/);
  assert.doesNotMatch(ui.carCard(car({ ArrivalDate: null })), /60\+ days in stock/);
});

test('the badge reaches the page, and says the same thing in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const browser = client(app.base);
  // The demo defaults to Arabic, so ask for English explicitly before comparing.
  await browser.request('/language?lang=en&next=/cars');

  // Age a car that is actually on the first page of the catalogue, whatever the
  // default sort decides that is.
  const first = await browser.request('/cars');
  const onPage = /href="\/cars\/(\d+)"/.exec(await first.text());
  assert.ok(onPage, 'the catalogue shows no cars at all');
  app.db.prepare('UPDATE Car SET ArrivalDate = ?, Status = ? WHERE CarID = ?')
    .run(daysAgo(75), 'Available', Number(onPage[1]));

  const english = await browser.request('/cars');
  assert.match(await english.text(), /60\+ days in stock/, 'the English catalogue should show the badge');

  await browser.request('/language?lang=ar&next=/cars');
  const arabic = await browser.request('/cars?limit=100');
  const body = await arabic.text();
  assert.match(body, /أكثر من ٦٠ يومًا في المخزن/, 'the Arabic catalogue should show it in Arabic');
  assert.doesNotMatch(body, /60\+ days in stock/, 'no English left on the Arabic page');
});
