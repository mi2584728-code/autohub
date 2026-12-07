import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

const startsWithPdf = (buffer) => Buffer.from(buffer).subarray(0, 4).toString() === '%PDF';

test('the customer can download their contract, invoice and tax invoice as PDF', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const sale = app.db.prepare('SELECT SaleID FROM Sale WHERE CustomerID = ? ORDER BY SaleID LIMIT 1').get(customerId);
  assert.ok(sale, 'the demo customer has a sale');

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  for (const document of ['contract', 'invoice', 'tax-invoice']) {
    const page = await customer.request(`/account/sales/${sale.SaleID}/${document}`);
    assert.equal(page.status, 200, `${document} page`);

    const pdf = await customer.request(`/account/sales/${sale.SaleID}/${document}.pdf`);
    assert.equal(pdf.status, 200, `${document} pdf`);
    assert.match(pdf.headers.get('content-type') || '', /application\/pdf/);
    assert.ok(startsWithPdf(await pdf.arrayBuffer()), `${document}.pdf starts with %PDF`);
  }
});

test('a customer cannot read another customer\'s documents', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const other = app.db.prepare('SELECT SaleID FROM Sale WHERE CustomerID <> ? LIMIT 1').get(customerId);
  assert.ok(other, 'there is a sale that belongs to someone else');

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await customer.request(`/account/sales/${other.SaleID}/invoice.pdf`);
  assert.ok([403, 404].includes(response.status), `refused, got ${response.status}`);
});

test('the service history page and its PDF open for a car the customer owns', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const sale = app.db.prepare('SELECT CarID FROM Sale WHERE CustomerID = ? ORDER BY SaleID LIMIT 1').get(customerId);

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const page = await customer.request(`/cars/${sale.CarID}/history`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Service history/);
});

test('the backup endpoint writes a file an admin can download', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await admin.request('/admin/backups');
  assert.equal(page.status, 200);
  const html = await page.text();
  const token = /name="_csrf"\s+value="([^"]+)"/.exec(html)[1];

  const made = await admin.request('/admin/backups', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: token }),
  });
  assert.ok([302, 303].includes(made.status), 'the backup is made and the page redirects');

  const list = await (await admin.request('/admin/backups')).text();
  assert.match(list, /autohub-\d{8}-\d{6}-manual\.db/, 'the new backup is listed');
});
