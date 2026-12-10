import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * The showroom opens in Arabic, so an Arabic screen with an English label in the
 * middle of it is the bug a visitor actually sees. These tests keep the two
 * screens that used to leak English (the service record and the price history)
 * fully Arabic, and keep the Arabic translator from mangling sentences that
 * only happen to end in a word it knows.
 */

test('the service record of a car reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const response = await customer.request('/cars/1/history');
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const label of ['الزيارات', 'إجمالي المصروف', 'الشغل اللي اتعمل', 'رجوع للعربية', 'تحميل PDF']) {
    assert.ok(html.includes(label), `the service record shows "${label}"`);
  }
  for (const leftover of ['Visits', 'Total spent', 'Work done', 'Back to the car', 'Download PDF']) {
    assert.ok(!html.includes(`>${leftover}<`), `the service record no longer shows "${leftover}"`);
  }
});

test('the price history screen reads in Arabic, including its empty state', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const html = await (await admin.request('/staff/cars/1/price-history')).text();
  assert.ok(html.includes('سجل السعر'), 'the title is Arabic');
  assert.ok(html.includes('السعر القديم'), 'the old price column is Arabic');
  // The empty state is one sentence. It ends in "added.", which used to match
  // the "X added." confirmation and come out as "تم إضافة This car has not
  // changed price since it was."
  assert.ok(html.includes('سعر العربية دي ما اتغيرش من ساعة ما اتضافت.'), 'the empty state is translated as a whole');
  assert.ok(!/تم إضافة This car/.test(html), 'the sentence is not cut in half');
});

test('the translator keeps a sentence whole, and an action name in the audit log too', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { translateText } = require('../src/i18n.js');

  // "Saved search" is the name of an action in the audit log, not a saved
  // search with a name, so the word after "Saved" must not be translated.
  assert.equal(translateText('Saved search'), 'بحث محفوظ');
  assert.equal(translateText('Saved Toyota Corolla'), 'محفوظ Toyota Corolla');

  // A sentence that only ends in "added." is not a confirmation, so it is
  // translated as a whole sentence and never cut in half.
  assert.equal(
    translateText('This car has not changed price since it was added.'),
    'سعر العربية دي ما اتغيرش من ساعة ما اتضافت.',
  );
  assert.equal(translateText('Toyota Corolla 2024 added.'), 'تم إضافة Toyota Corolla 2024.');
});

test('the service form opens on a slot that is still ahead', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const page = await customer.request('/cars/1');
  const html = await page.text();
  const form = /<form method="post" action="\/maintenance"[\s\S]*?<\/form>/.exec(html);
  assert.ok(form, 'the car page offers the service form to its owner');
  const date = /name="date" value="([^"]*)"/.exec(form[0])[1];
  const time = /name="time" value="([^"]*)"/.exec(form[0])[1];
  const csrf = /name="_csrf" value="([^"]+)"/.exec(html)[1];

  // Submitting the form exactly as it opens has to work: the defaults are a
  // real appointment, not one that has already passed.
  const response = await customer.request('/maintenance', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: csrf, carId: '1', date, time, description: 'Periodic check' }),
  });
  assert.equal(response.status, 303, 'the booking is accepted');

  const booked = await (await customer.request('/account')).text();
  assert.ok(booked.includes('Periodic check'), 'the appointment shows in the account');
});
