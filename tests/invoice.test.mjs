import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * An Egyptian customer should not be handed an English invoice. The PDF follows
 * the language of the session, the way the page does.
 */

const pdfOf = async (session) => {
  const response = await session.request('/account/sales/1/invoice.pdf');
  assert.equal(response.status, 200, 'the invoice downloads');
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.equal(buffer.subarray(0, 4).toString(), '%PDF', 'it is a real PDF');
  return buffer;
};

test('the invoice PDF follows the language of the session', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  // The showroom opens in Arabic, so English is the change here, not the default.
  assert.equal((await customer.request('/language?lang=en&next=/account')).status, 303);
  const english = await pdfOf(customer);

  const switched = await customer.request('/language?lang=ar&next=/account');
  assert.equal(switched.status, 303);
  const arabic = await pdfOf(customer);

  assert.notEqual(english.length, 0);
  assert.ok(!arabic.equals(english), 'the Arabic session gets a different document, not the English one');
  // The Arabic invoice carries more text (labels and the branch address in Arabic).
  assert.ok(arabic.length > 1000, 'the Arabic document has content');
});

test('the tax invoice PDF follows the language of the session too', async (t) => {
  // The page this PDF belongs to is bilingual on purpose, but the PDF was
  // English only: the Arabic session downloaded a document with no Arabic on it
  // while the invoice, the receipt and the contract beside it were Arabic.
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const pdfOfTax = async () => {
    const response = await customer.request('/account/sales/1/tax-invoice.pdf');
    assert.equal(response.status, 200, 'the tax invoice downloads');
    const buffer = Buffer.from(await response.arrayBuffer());
    assert.equal(buffer.subarray(0, 4).toString(), '%PDF', 'it is a real PDF');
    return buffer;
  };

  assert.equal((await customer.request('/language?lang=en&next=/account')).status, 303);
  const english = await pdfOfTax();
  assert.equal((await customer.request('/language?lang=ar&next=/account')).status, 303);
  const arabic = await pdfOfTax();

  assert.ok(!arabic.equals(english), 'the Arabic session gets a different document');
  assert.ok(arabic.length > english.length, 'with the Arabic lines the English one does not carry');
});
