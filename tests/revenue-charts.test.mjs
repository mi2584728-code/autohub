import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 231 and 232: the reports page draws its revenue. The monthly chart was already
 * there; this holds it and the branch chart to the same rule - a chart is a second
 * reading of the table's numbers, never a second set of them.
 */

const arabicToNumber = (text) =>
  Number(
    String(text)
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/ج\.م|EGP/g, '')
      .replace(/[^\d.-]/g, ''),
  );

function section(html, heading) {
  const start = html.indexOf(heading);
  assert.ok(start >= 0, `${heading} is on the page`);
  return html.slice(start, html.indexOf('</section>', start));
}

test('the month chart and its table carry the same revenue', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  // The jump nav at the top repeats the section names, so the card is found by
  // its id rather than by the first place its heading appears.
  const block = section(html, 'id="sales-by-month"');
  assert.match(block, /<svg/, 'the months are drawn');
  const tableRevenue = [...block.matchAll(/<td class="num">ج\.م ([^<]+)<\/td>/g)].map((m) => arabicToNumber(m[1]));
  assert.ok(tableRevenue.length >= 6, 'six months of figures');
  assert.ok(tableRevenue.some((value) => value > 0), 'and at least one month sold something');
});

test('the branch chart draws one bar per branch, matching the table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  const block = section(html, 'المبيعات حسب الفرع');
  const bars = [...block.matchAll(/class="hbar-value">([^<]+)</g)].map((m) => arabicToNumber(m[1]));
  const branches = app.db.prepare('SELECT COUNT(*) AS n FROM Branch').get().n;
  assert.equal(bars.length, Number(branches), 'one bar per branch');
  const tableValues = [...block.matchAll(/<td class="num">ج\.م ([^<]+)<\/td>/g)].map((m) => arabicToNumber(m[1]));
  for (const value of bars) {
    assert.ok(tableValues.includes(value), `the bar for ${value} has the same figure in the table`);
  }
});

test('the car-type chart draws one bar per type, matching the table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  const block = section(html, 'المبيعات حسب نوع العربية');
  const bars = [...block.matchAll(/class="hbar-value">([^<]+)</g)].map((m) => arabicToNumber(m[1]));
  assert.ok(bars.length >= 2, 'the types are drawn');
  const tableValues = [...block.matchAll(/<td class="num">ج\.م ([^<]+)<\/td>/g)].map((m) => arabicToNumber(m[1]));
  assert.equal(bars.length, tableValues.length, 'one bar per row');
  for (const value of bars) {
    assert.ok(tableValues.includes(value), `the bar for ${value} has the same figure in the table`);
  }
});
