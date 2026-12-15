import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { Form } = require('../src/validate.js');

/**
 * A number in a form is written the way the page writes every other figure.
 *
 * A native number input formats itself from the browser, so an Arabic page showed
 * 12 in Latin digits inside an Arabic form - the same defect as the date field, on
 * the figures a staff member types all day. The field is a text input with a
 * numeric keyboard now, and the server reads Arabic-Indic digits back.
 */

test('the validators read a figure typed in Arabic digits', () => {
  const form = new Form({ quantity: '١٢', unitCost: '١٢٥٬٠٠٠', year: '٢٠٢٦', note: 'دفعة ٢٠٢٦' });
  assert.equal(form.int('quantity', 'Quantity'), 12, 'a whole number in Arabic digits');
  assert.equal(form.money('unitCost', 'Unit cost'), 125000, 'a grouped amount in Arabic digits');
  assert.equal(form.int('year', 'Year'), 2026, 'a year in Arabic digits');
  assert.deepEqual(form.errors, {}, 'and nothing is refused');
  // Free text keeps whatever the person typed: rewriting a sentence is not this
  // file's job, and a description may legitimately quote Arabic digits.
  assert.equal(form.text('note', 'Note'), 'دفعة ٢٠٢٦');
});

test('a staff form shows its figures in the page digits, and still submits them', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await admin.request('/staff/purchase-orders');
  const html = await page.text();
  assert.equal([...html.matchAll(/type="number"/g)].length, 0, 'no native number input is left on the form');
  const fields = [...html.matchAll(/<input[^>]*data-number[^>]*>/g)].map((m) => m[0]);
  assert.ok(fields.length >= 2, 'quantity and unit cost are marked for the page digits');
  assert.ok(fields.every((tag) => tag.includes('inputmode="numeric"')), 'and each opens a numeric keyboard on a phone');

  // The same form, submitted the way the page now writes it.
  const token = /name="_csrf" value="([^"]+)"/.exec(html)[1];
  const posted = await admin.request('/staff/purchase-orders', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      supplierId: '1',
      branchId: '1',
      expectedDate: '2026-12-20',
      description: 'قطع غيار',
      quantity: '١٢',
      unitCost: '١٢٥٬٠٠٠',
      _csrf: token,
    }),
  });
  assert.ok([302, 303].includes(posted.status), `the form answers (got ${posted.status})`);
  const after = await (await admin.request('/staff/purchase-orders')).text();
  assert.ok(/قطع غيار/.test(after), 'and the order it created is on the page');
});
