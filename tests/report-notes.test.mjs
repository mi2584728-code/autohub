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
