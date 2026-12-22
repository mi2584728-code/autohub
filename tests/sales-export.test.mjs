import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import csvModule from '../src/csv.js';

const { csvCell } = csvModule;

/**
 * 161/162: the sales list leaves as a file.
 *
 * The report registry already turns each report into Excel, CSV and a print
 * view, so what these tests check is the behaviour a person relies on: the CSV
 * opens in Excel with Arabic intact, it carries every live sale and no voided
 * one, and the print view is offered for the PDF.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('the sales CSV carries every live sale, with a BOM for Excel', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const live = app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale').get().n;
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const response = await admin.request('/staff/export/sales.csv');
  assert.equal(response.status, 200, 'the file is served');
  assert.match(String(response.headers.get('content-type')), /text\/csv/, 'as CSV');
  assert.match(String(response.headers.get('content-disposition')), /\.csv"/, 'named as a CSV');

  const bytes = Buffer.from(await response.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'it starts with a byte-order mark so Excel reads Arabic');
  const lines = bytes.toString('utf8').replace(/^\uFEFF/, '').trim().split('\r\n');
  assert.equal(lines.length, live + 1, 'a header and one line per live sale');
  assert.equal(lines[0], 'رقم البيع,التاريخ,السيارة,عميل,موظف مبيعات,الفرع,المبلغ (ج.م),الدفع', 'the columns are named in Arabic');
});

test('a voided sale is not in the export', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sale = app.db.prepare('SELECT * FROM LiveSale ORDER BY SaleID LIMIT 1').get();

  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());
  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });

  const text = await (await admin.request('/staff/export/sales.csv')).text();
  const lines = text.replace(/^\uFEFF/, '').trim().split('\r\n');
  assert.ok(!lines.some((line) => line.startsWith(`${sale.SaleID},`)), 'the voided sale is gone from the file');
});

test('the PDF button opens the print view for the sales report', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const response = await admin.request('/staff/export/sales.pdf');
  assert.equal(response.status, 303, 'the PDF button redirects');
  assert.equal(response.headers.get('location'), '/staff/reports/sales/print', 'to the printable page');

  const print = await (await admin.request('/staff/reports/sales/print')).text();
  assert.ok(print.includes('طباعة أو حفظ PDF'), 'which offers to print or save as PDF, in Arabic');
  assert.ok(print.includes('سلمى يوسف') || print.includes('كريم عادل'), 'with the sales on it');
});

test('a customer name that looks like a spreadsheet formula is exported as text', async (t) => {
  // Excel, Sheets and LibreOffice run a cell that starts with = + - or @. A
  // customer typing =HYPERLINK("http://elsewhere","click") into a name field
  // would write a live link into every export a staff member opens.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sale = app.db.prepare('SELECT CustomerID FROM LiveSale ORDER BY SaleID LIMIT 1').get();
  app.db.prepare('UPDATE Customer SET Name = ? WHERE CustomerID = ?').run('=1+1 customer', sale.CustomerID);

  const response = await admin.request('/staff/export/sales.csv');
  assert.equal(response.status, 200);
  const body = (await response.text()).replace(/^\uFEFF/, '');
  const line = body.split('\r\n').find((row) => row.includes('customer'));
  assert.ok(line, 'the renamed customer is in the export');
  const cells = line.split(',');
  assert.ok(cells.includes("'=1+1 customer"), 'the formula carries a leading quote so the sheet shows text');
  assert.ok(!cells.some((cell) => cell.startsWith('=')), 'no cell begins as a formula');
});

test('csvCell quotes what has to be quoted, defuses formulas, and leaves numbers alone', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('two\nlines'), '"two\nlines"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(-150), '-150', 'a negative adjustment stays a number');
  assert.equal(csvCell('-150.50'), '-150.50');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+201001234567'), "'+201001234567");
  assert.equal(csvCell('@here'), "'@here");
  assert.equal(csvCell('\tx'), "'\tx");
});
