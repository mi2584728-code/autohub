import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import reports from '../src/reports.js';
import { translateText } from '../src/i18n.js';

/**
 * 161/162: a file that leaves the page.
 *
 * The page translator never sees a CSV or an Excel sheet, so a heading that is
 * missing from the dictionary comes out English over Arabic customer names -
 * the print view showed "Sale #" above «التاريخ» and «العميل». Every heading of
 * every report is checked here, and the Arabic export is read as Arabic.
 */

const LATIN = /[A-Za-z]{2}/;

test('every report heading has an Arabic word', () => {
  const missing = [];
  for (const report of Object.values(reports.REPORTS)) {
    for (const column of report.columns) {
      const arabic = translateText(column);
      if (LATIN.test(arabic)) missing.push(`${report.key}: ${column} -> ${arabic}`);
    }
    if (LATIN.test(translateText(report.title))) missing.push(`${report.key} title -> ${translateText(report.title)}`);
  }
  assert.deepEqual(missing, [], 'no report heading is left in English');
});

test('the sales CSV opens with Arabic headings', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const response = await admin.request('/staff/export/sales.csv');
  assert.equal(response.status, 200, 'the file is served');
  const text = Buffer.from(await response.arrayBuffer()).toString('utf8').replace(/^\uFEFF/, '');
  const head = text.split('\r\n')[0];
  assert.ok(head.includes('رقم البيع'), 'the first heading is Arabic');
  assert.ok(head.includes('عميل'), 'and so is the customer column');
  assert.ok(!LATIN.test(head), `no English heading is left: ${head}`);
});

test('every report prints its headings in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  for (const [key, report] of Object.entries(reports.REPORTS)) {
    const html = await (await admin.request(`/staff/reports/${key}/print`)).text();
    const heads = [...html.matchAll(/<th>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    assert.ok(heads.length > 0, `${key} prints a table`);
    const english = heads.filter((head) => LATIN.test(head));
    assert.deepEqual(english, [], `${key} prints no English heading`);
  }
});
