import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 252: every figure says how it was worked out.
 *
 * A number a manager cannot explain to his partner is not worth showing, so the
 * reports cards carry one plain sentence each saying what is counted. The test
 * reads the English page and looks for the sentence under each figure.
 */

const NOTES = [
  'Each month counts the sales dated inside it',
  'as a share of last month',
  'A voided sale is not counted',
  "Average days in stock: the days from each car's arrival",
  'Average sale price: the mean of every live sale',
  'Test drives per sale: completed test drives divided by live sales',
];

test('each figure carries a note saying how it is calculated', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/reports')).text();
  for (const note of NOTES) {
    assert.ok(html.includes(note), `the page explains: ${note}`);
  }
});

test('the notes are translated too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/reports')).text();
  assert.ok(html.includes('كل شهر بيعدّ البيعات'), 'the month note is in Arabic');
  assert.ok(html.includes('متوسط سعر البيع: متوسط كل بيعة سارية'), 'and the averages notes');
});

/**
 * 266: the reports page says what the data is not. A page that looks like a
 * showroom's own figures has to say plainly that the showroom is invented, that
 * no money moves, and that the workshop's rates are sample values.
 */
test('the reports page says what the data is not, in both languages', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const html = await (await admin.request('/staff/reports')).text();
  assert.match(html, /What this data is not/, 'the card is on the page');
  assert.match(html, /generated for the demo/, 'and says the data is invented');
  assert.match(html, /never moves money/, 'that no money moves');
  assert.match(html, /sample values, not a manufacturer/, 'and that the rates are samples');

  const arabic = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const arHtml = await (await arabic.request('/staff/reports')).text();
  assert.match(arHtml, /البيانات دي مش إيه/, 'the card is in Arabic on the Arabic console');
  assert.doesNotMatch(arHtml, /What this data is not/, 'with no English heading left');
});

test('the reports page carries a refresh button and says when it last ran', async (t) => {
  // 260: the numbers are counted on every request, so the refresh is a reload,
  // and the "Data as of" line under the header is the time they were counted.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // The language is remembered per account, and an earlier test in this file
  // leaves it in Arabic, so this one asks for English first.
  await admin.request('/language?lang=en&next=/staff/reports');
  const html = await (await admin.request('/staff/reports')).text();
  assert.match(html, /data-refresh/, 'the page offers a refresh');
  assert.match(html, />Refresh</, 'with a word on it');
  assert.match(html, /Data as of/, 'and says when the numbers were counted');
});
