import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 154: a printed receipt for the customer.
 *
 * Shorter than the invoice and the contract: one page that says what was paid,
 * for which car, by which method and when, with a number of its own. Both the
 * showroom and the customer can print it, and nobody else can.
 */

test('the receipt prints in Arabic with its own number and the amount', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const response = await admin.request(`/staff/sales/${sale.SaleID}/receipt`);
  assert.equal(response.status, 200, 'the receipt opens');
  const page = await response.text();

  assert.ok(page.includes('الإيصال') || page.includes('إيصال'), 'it reads in Arabic');
  assert.ok(page.includes(`AH-R-${String(sale.SaleDate).slice(0, 4)}-${String(sale.SaleID).padStart(4, '0')}`), 'with a receipt number of its own');
  assert.ok(page.includes('مستلم من'), 'who paid');
  assert.ok(page.includes('رقم الإيصال'), 'the receipt number label reads in Arabic');
  assert.ok(!page.includes('Receipt no.'), 'with no English label left beside it');
  assert.ok(page.includes('مدفوع بالكامل'), 'and that it is paid in full');
  assert.ok(page.includes('إجمالي المستلم'), 'with the total received');
  assert.ok(page.includes('١,١٥٠,٠٠٠'), 'and the money on it, in Arabic digits');
  assert.ok(!page.includes('EGP'), 'nothing left in English');
});

test('the receipt comes as a PDF too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const response = await admin.request(`/staff/sales/${sale.SaleID}/receipt.pdf`);
  assert.equal(response.status, 200, 'the PDF is served');
  assert.match(String(response.headers.get('content-type')), /application\/pdf/, 'as a PDF');
  assert.match(String(response.headers.get('content-disposition')), /receipt-/, 'named as a receipt');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF', 'and it is a real PDF');
  assert.ok(bytes.length > 1500, 'with something on the page');
});

test('the customer can print their own receipt, and nobody else can', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();

  const owner = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  assert.equal(await owner.request(`/account/sales/${sale.SaleID}/receipt`).then((r) => r.status), 200, 'the buyer prints it');

  const other = app.db.prepare('SELECT * FROM Customer WHERE CustomerID <> ? ORDER BY CustomerID LIMIT 1').get(sale.CustomerID);
  const stranger = await login(app.base, other.Email, 'Customer@123');
  assert.equal(await stranger.request(`/account/sales/${sale.SaleID}/receipt`).then((r) => r.status), 403, 'a different customer cannot');
});
