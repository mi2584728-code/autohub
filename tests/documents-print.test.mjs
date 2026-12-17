import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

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

/**
 * 393: a mobile invoice prints the same as the desktop one.
 *
 * A printed sheet is laid out for paper, not for the window it was started
 * from. Two things could make a phone print something else: markup that forks
 * on the device, and a stylesheet whose narrow-window rules are not told to stay
 * on the screen. A4 is 794 CSS pixels wide with its default margins, so a bare
 * `max-width: 720px` block would fire on paper and print the phone layout.
 */
test('a printed sheet never depends on how wide the window was', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = saleOf(app);
  const staff = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const queries = [...css.matchAll(/@media\s+([^{]+)\{/g)].map((m) => m[1].trim());
  assert.ok(queries.length > 20, 'the stylesheet has media queries to check');
  const windowDependent = queries.filter(
    (query) => /(max|min)-(width|height)|orientation/.test(query) && !/^screen\s+and\s/.test(query) && !/^print\b/.test(query),
  );
  assert.deepEqual(windowDependent, [], 'every width or orientation query is screen and (...)');
  // A feature needs its colon: `(max-width 720px)` is a query the browser
  // throws away, which silently switches a phone layout off everywhere.
  const malformed = queries.filter((query) => /\((max|min)-(width|height)\s|\borientation\s[^:]/.test(query));
  assert.deepEqual(malformed, [], 'every media feature is written name: value');

  const sheetOf = (html) => {
    const start = html.search(/<article class="doc">/);
    assert.ok(start >= 0, 'the page carries the document sheet');
    return html.slice(start, html.indexOf('</article>', start)).replace(/\s+/g, ' ');
  };
  const asDesktop = await staff.request(`/staff/sales/${sale.SaleID}/invoice`, {
    headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
  });
  const asPhone = await staff.request(`/staff/sales/${sale.SaleID}/invoice`, {
    headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' },
  });
  assert.equal(asDesktop.status, 200);
  assert.equal(asPhone.status, 200);
  const desktop = sheetOf(await asDesktop.text());
  const phone = sheetOf(await asPhone.text());
  assert.ok(desktop.length > 500, 'the sheet has content');
  assert.equal(phone, desktop, 'a phone is served the same sheet, line for line');
  assert.ok(/doc-items|doc-table|sheet-parts-table/.test(desktop), 'and it is the paper table, not the phone card layout');
});
