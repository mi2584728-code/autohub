import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 412 and 416: two notes on the demo page that have to be measurements, not
 * claims.
 *
 * 412 says when the demo data was last put back - not only how long the reset
 * took - because the row that holds the measurement carries the time it was
 * written. 416 says how long the first request after the server started took,
 * which is the figure behind the strip that says the server just woke up.
 */

const csrfOf = (html) => (/name="_csrf" value="([^"]+)"/.exec(html) || [])[1];

test('the demo page says when the data was last put back, and says so honestly before the first reset', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');

  const before = await (await admin.request('/admin/demo')).text();
  assert.match(
    before,
    /The demo data has not been put back since this database was made\.|The demo data was last put back on /,
    'the page says when, or says plainly that it has not been put back',
  );
  assert.doesNotMatch(before, /The demo data was last put back on \./, 'and never prints an empty date');

  const page = await (await admin.request('/admin/demo')).text();
  const token = csrfOf(page);
  const response = await admin.request('/admin/reset-demo', { method: 'POST', body: new URLSearchParams({ _csrf: token }) });
  assert.equal(response.status, 303, 'the reset runs');

  const after = await (await admin.request('/admin/demo')).text();
  const when = /The demo data was last put back on (.+?)\./.exec(after);
  assert.ok(when, 'after a reset the page carries the moment');
  assert.match(when[1], /\d{4}/, 'with a year in it');
  assert.match(after, /The last reset on this server took [\d.]+ seconds?\./, 'and the duration is still there');
});

test('the cold start is measured, and the page says so before it has a figure', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const page = await (await admin.request('/admin/demo')).text();
  assert.match(
    page,
    /The first request after (this server started took [\d.]+ seconds?|the server starts is timed, and the figure appears here afterwards)\./,
    'the cold start is a measurement with a fallback sentence',
  );

  /* A request that arrives in a millisecond is a server that was already awake,
     so nothing is written over a real figure. */
  const written = app.db.prepare("SELECT Value FROM Setting WHERE Key = 'demo.coldStartMs'").get();
  assert.equal(written, undefined, 'the test server never claims it was asleep');
});

test('both notes are in Arabic on the Arabic page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/admin/demo')).text();
  assert.ok(page.includes('بيانات العرض'), 'the page is Arabic');
  assert.ok(
    page.includes('آخر مرة اترجعت') || page.includes('ما اترجعتش من ساعة'),
    'the reset note is Arabic, or says plainly that it has not been put back',
  );
  assert.ok(page.includes('أول طلب بعد ما السيرفر') , 'and so is the cold-start note');
});
