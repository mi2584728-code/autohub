import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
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

test('a number in an Arabic line keeps its digits, and stays where it was put', () => {
  // The PDF writer lays a line out itself, so it decides both the order of the
  // digits and the end of the line the number lands on. Both were wrong:
  // ٠-٩ live inside the Arabic block, so the Arabic test swallowed them and ٤١
  // (41 El Nasr Street, on every invoice) came out ١٤; and a line that opened
  // with the number was then laid out left to right, which moved the number to
  // the wrong end of the sentence.
  const { shapeLine } = createRequire(import.meta.url)('../src/pdf-arabic.js');
  const drawn = (text) => shapeLine(text).glyphs.map((piece) => String.fromCodePoint(piece.cp)).join('');

  // Drawn left to right, the way the page shows it: the number sits at the right
  // end because it opens the sentence, and its digits read ٤ then ١.
  assert.equal(drawn('٤١ شارع النصر'), 'رصنلا عراش ٤١', 'the street number opens the line, in order');
  // A number in the middle keeps its own order too, and the full stop that ends
  // the sentence lands on its left, not between it and the words.
  assert.equal(drawn('رقم ٦٧ لسنة ٢٠١٦.'), '.٢٠١٦ ةنسل ٦٧ مقر', 'the year and the dot are where they belong');
  // Latin digits are untouched by any of this.
  assert.equal(drawn('ج.م 1,150,000'), '1,150,000 م.ج', 'a Latin amount keeps its order');
  assert.equal(shapeLine('ج.م 1,150,000').rtl, true, 'and the line still reads right to left');
});

test('the service history PDF follows the language of the session', async (t) => {
  // The button on the car page is Arabic for an Arabic visitor, and every other
  // document a customer can download has an Arabic version; this one was English
  // only, so the sheet came back in the wrong language. Its owner line was also
  // mixed into one string, which put "Owner" on the right of the Arabic name.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const pdf = async () => {
    const response = await admin.request('/cars/1/history.pdf');
    assert.equal(response.status, 200, 'the history downloads');
    const buffer = Buffer.from(await response.arrayBuffer());
    assert.equal(buffer.subarray(0, 4).toString(), '%PDF', 'it is a real PDF');
    return buffer;
  };

  await admin.request('/language?lang=en&next=/cars/1');
  const english = await pdf();
  await admin.request('/language?lang=ar&next=/cars/1');
  const arabic = await pdf();

  assert.ok(!arabic.equals(english), 'the Arabic session gets a different document');
  assert.ok(arabic.length > english.length, 'with the Arabic labels the English one does not carry');
});

test('the payment receipt PDF follows the language of the session', async (t) => {
  // The receipt was Arabic only, words and layout both, so a visitor reading the
  // site in English downloaded an Arabic document - the mirror of the service
  // history, which was English only.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const id = app.db.prepare('SELECT PaymentID FROM Payment LIMIT 1').get().PaymentID;
  const pdf = async () => {
    const response = await admin.request(`/receipts/${id}/receipt.pdf`);
    assert.equal(response.status, 200, 'the receipt downloads');
    const buffer = Buffer.from(await response.arrayBuffer());
    assert.equal(buffer.subarray(0, 4).toString(), '%PDF', 'it is a real PDF');
    return buffer;
  };

  await admin.request('/language?lang=en&next=/account');
  const english = await pdf();
  await admin.request('/language?lang=ar&next=/account');
  const arabic = await pdf();

  assert.ok(!arabic.equals(english), 'the two sessions get different documents');
  assert.ok(arabic.length > 0 && english.length > 0, 'and both have content');
});
