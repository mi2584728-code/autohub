import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client, useEnglish } from './helpers.mjs';

const require = createRequire(import.meta.url);

/** The digits an Arabic page writes. */
const toArabicDigits = (text) => String(text).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/**
 * 141 and 142: the instalment plan written out, and the total the term costs.
 *
 * 142's calculator was already on the car page; 141 is the page behind it. Both
 * run the same arithmetic (src/instalments.js), so the monthly figure on the car
 * page and the figure in the written plan can never disagree - and the plan is
 * what a customer actually signs up to: every month, what of it is the price of
 * borrowing, and what is left after each one.
 */

const egp = (value) => `ج.م ${Number(value).toLocaleString('en-US')}`;

const carOf = (app) =>
  app.db.prepare("SELECT CarID, Price FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();

test('the plan writes out every month, and the last one clears the balance', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = carOf(app);

  const response = await fetch(`${app.base}/cars/${car.CarID}/instalments?down=20&years=5`);
  assert.equal(response.status, 200);
  const html = await response.text();

  // Five years is sixty instalments, one row each.
  const rows = (html.match(/<tbody>([\s\S]*?)<\/tbody>/g) || [])[0] || '';
  assert.equal((rows.match(/<tr>/g) || []).length, 60, 'sixty rows for sixty months');

  const plan = require('../src/instalments').plan({ price: car.Price, downPercent: 20, years: 5 });
  assert.ok(html.includes(toArabicDigits(egp(Math.round(plan.deposit)))), 'the deposit is the fifth of the price, in Arabic digits');
  assert.ok(html.includes(toArabicDigits(egp(Math.round(plan.monthly)))), 'the monthly instalment is on the page, in Arabic digits');
  assert.ok(html.includes(toArabicDigits(egp(Math.round(plan.total)))), 'and so is the total over the term, in Arabic digits');
  assert.ok(plan.total > plan.price, 'the term costs more than the cash price');
  assert.ok(plan.rows[plan.rows.length - 1].remaining < 1, 'the last instalment leaves nothing owed');
  assert.ok(plan.rows[0].interest > plan.rows[plan.rows.length - 1].interest, 'the interest falls as the balance does');
});

test('the plan reads in Arabic and the term can be changed', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = carOf(app);

  const html = await (await fetch(`${app.base}/cars/${car.CarID}/instalments?down=40&years=3`)).text();
  assert.ok(html.includes('جدول التقسيط'), 'the page title is Arabic');
  assert.ok(html.includes('الجدول شهر بشهر'), 'and so is the table heading');
  assert.ok(html.includes('المقدم'), 'the down payment label is Arabic');
  assert.ok(html.includes('٣٦ قسط.'), 'three years is thirty-six instalments, in Arabic');
  assert.ok(html.includes('القسط</th>'), 'the column heading is Arabic');
  assert.ok(!html.includes('Instalment plan'), 'no English title left');
  assert.ok(!html.includes('month by month</h2>'), 'no English heading left');

  const rows = (html.match(/<tbody>([\s\S]*?)<\/tbody>/g) || [])[0] || '';
  assert.equal((rows.match(/<tr>/g) || []).length, 36, 'and thirty-six rows');
});

test('the car page offers the plan, and its calculator carries the same total line', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = carOf(app);

  const html = await (await fetch(`${app.base}/cars/${car.CarID}`)).text();
  assert.ok(html.includes(`/cars/${car.CarID}/instalments`), 'the car page links to the plan');
  assert.ok(html.includes('data-total'), 'the calculator shows a total over the term');
  assert.ok(html.includes('data-extra'), 'and what of it is the cost of borrowing');
  assert.ok(html.includes('حاسبة التقسيط'), 'the calculator heading is Arabic');
  assert.ok(html.includes('إجمالي المدفوع على المدة'), 'and so is the total line');
});

test('the printed plan adds up: deposit plus every instalment is the total line', async (t) => {
  // The plan used to be computed in fractions and printed rounded, so the total
  // under the column was not the sum of the column: sixty instalments of 27,335
  // plus a deposit of 250,000 came to 1,890,100 under a total line of 1,890,123.
  const app = await startApp();
  t.after(() => app.close());
  const car = carOf(app);

  for (const [down, years] of [[20, 5], [0, 1], [40, 3], [60, 7]]) {
    const plan = require('../src/instalments').plan({ price: car.Price, downPercent: down, years });
    assert.equal(plan.deposit + plan.monthly * plan.months, plan.total, `${down}% over ${years} years adds up`);
    assert.equal(plan.rows.reduce((sum, row) => sum + row.amount, 0) + plan.deposit, plan.total, 'the column sums to the total');
    assert.equal(plan.rows.reduce((sum, row) => sum + row.interest, 0), plan.total - plan.price, 'the interest column is what the term costs');
    assert.equal(plan.rows[plan.rows.length - 1].remaining, 0, 'the last instalment leaves nothing owed');
    assert.ok(plan.rows.every((row) => row.interest > 0), 'no instalment has negative interest');
    assert.ok(plan.rows.every((row) => Number.isInteger(row.amount) && Number.isInteger(row.interest)), 'every figure is a whole pound');
  }
});

test('the compare table quotes the same monthly figure as the plan', async (t) => {
  // It used to run its own flat-rate arithmetic: a 21.5% flat rate over five
  // years gave a much larger figure than the plan on the car page.
  const app = await startApp();
  t.after(() => app.close());
  const cars = app.db.prepare("SELECT CarID, Price FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 2").all();
  const guest = client(app.base);
  await useEnglish(guest);
  const html = await (await guest.request(`/compare-cars?ids=${cars[0].CarID},${cars[1].CarID}`)).text();
  assert.ok(html.includes('Estimated monthly, 5 years'), 'the row is there');

  const row = html.slice(html.indexOf('Estimated monthly, 5 years'));
  const cells = row.slice(0, 1200).match(/ج\.م [0-9,]+|EGP [0-9,]+/g) || [];
  for (const car of cars) {
    const monthly = require('../src/instalments').plan({ price: car.Price, downPercent: 20, years: 5 }).monthly;
    const written = String(monthly).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    assert.ok(cells.some((cell) => cell.includes(written)), `car ${car.CarID} quotes ${written} a month`);
  }
});
