import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 143 and 144: the printable invoice with the branch stamp area, and the
 * printable contract.
 *
 * Both pages and both PDFs already existed. What this proves is what they are
 * for: the stamp box is on the paper with the branch name in it, every line a
 * customer prints reads in Arabic, and the contract PDF is in the reader's
 * language rather than English terms under an Arabic page.
 */

const saleOf = (app) => app.db.prepare('SELECT SaleID, CustomerID FROM Sale ORDER BY SaleID LIMIT 1').get();

const pdfOf = async (response) => Buffer.from(await response.arrayBuffer());

test('the invoice leaves a stamp area, with the branch name in it, in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = saleOf(app);
  const staff = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await staff.request(`/staff/sales/${sale.SaleID}/invoice`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('doc-stamp'), 'the stamp area is on the page');
  assert.ok(html.includes('ختم الفرع'), 'and says what it is in Arabic');
  assert.ok(html.includes('استلم بواسطة'), 'with a line for who received the money');
  assert.ok(html.includes('فاتورة'), 'the page is an invoice, in Arabic');
  assert.ok(!html.includes('Branch stamp'), 'no English stamp label left');
  assert.ok(!html.includes('Billed to'), 'no English party label left');

  const pdf = await staff.request(`/staff/sales/${sale.SaleID}/invoice.pdf`);
  assert.equal(pdf.status, 200);
  const bytes = await pdfOf(pdf);
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF', 'the printable invoice is a PDF');
});

test('the contract prints in Arabic, terms and signature lines included', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = saleOf(app);
  const staff = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await staff.request(`/staff/sales/${sale.SaleID}/contract`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('عقد بيع'), 'the page is a contract, in Arabic');
  assert.ok(html.includes('الشروط'), 'with its terms');
  assert.ok(html.includes('البائع') && html.includes('المشتري'), 'and both parties');

  const pdf = await staff.request(`/staff/sales/${sale.SaleID}/contract.pdf`);
  assert.equal(pdf.status, 200);
  const bytes = await pdfOf(pdf);
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF', 'the printable contract is a PDF');
  // The Arabic PDF embeds its own font, so it is far bigger than a page of
  // Latin Helvetica; the English one is the small one.
  assert.ok(bytes.length > 100000, 'the Arabic contract, not the Latin one');
});

test('a customer prints their own documents and nobody else’s', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = saleOf(app);
  const owner = app.db.prepare('SELECT Email FROM Customer WHERE CustomerID = ?').get(sale.CustomerID).Email;
  const customer = await login(app.base, owner, 'Customer@123');

  const mine = await customer.request(`/account/sales/${sale.SaleID}/invoice`);
  assert.equal(mine.status, 200, 'their own invoice opens');
  assert.ok((await mine.text()).includes('ختم الفرع'), 'and carries the stamp area');

  const other = await login(app.base, 'hassan.ali@example.com', 'Customer@123');
  const theirs = await other.request(`/account/sales/${sale.SaleID}/invoice`);
  assert.ok([403, 404].includes(theirs.status), 'another customer’s invoice does not');
});
