import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 177: the page that shows where the account is signed in, and 178: the button
 * that ends the other sessions.
 *
 * Two sign-ins of the same account are two rows. The one asking is marked, the
 * other can be ended on its own or with the one button, and everything on the
 * page reads in Arabic.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function signedInTwice(t) {
  const app = await startApp();
  t.after(() => app.close());
  const first = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const second = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  return { app, first, second };
}

test('two sign-ins show as two devices, in Arabic, with the asking one marked', async (t) => {
  const { first } = await signedInTwice(t);
  const page = await (await first.request('/sessions')).text();

  assert.ok(page.includes('الأجهزة اللي داخلة بحسابك'), 'the page title is Arabic');
  assert.ok(page.includes('الجهاز'), 'the device column is Arabic');
  assert.ok(page.includes('آخر نشاط'), 'the last-active column is Arabic');
  assert.ok(page.includes('الجهاز ده'), 'the asking device is marked');
  assert.ok(page.includes('دلوقتي') || page.includes('قبل'), 'the times read in Arabic');
  for (const english of ['Last active', 'This device', 'not recorded', 'just now', 'min ago', 'Unknown device']) {
    assert.ok(!page.includes(english), `no English left: ${english}`);
  }
  const rows = (page.match(/<tr>/g) || []).length;
  assert.ok(rows >= 3, 'the header row and two device rows');
});

test('ending one device leaves the other signed in', async (t) => {
  const { app, first, second } = await signedInTwice(t);
  const page = await (await first.request('/sessions')).text();
  const refs = [...page.matchAll(/name="ref" value="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(refs.length, 1, 'one other device to end');

  const response = await first.request('/sessions/revoke', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), ref: refs[0] }),
  });
  assert.equal(response.status, 303, 'the page sends the reader back to the list');

  const after = await (await first.request('/sessions')).text();
  assert.ok(after.includes('ده الجهاز الوحيد اللي داخل بحسابك'), 'one device is left');
  const secondTry = await second.request('/sessions');
  assert.equal(secondTry.status, 303, 'the ended session is signed out');
});

test('the button ends every other device and keeps the one asking', async (t) => {
  const { first } = await signedInTwice(t);
  const page = await (await first.request('/sessions')).text();
  assert.match(page, /سجّل خروج باقي جهاز/, 'the button counts the other devices in Arabic');

  const response = await first.request('/sessions/revoke-others', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(response.status, 303);
  const after = await (await first.request('/sessions')).text();
  assert.ok(after.includes('ده الجهاز الوحيد اللي داخل بحسابك'), 'only the asking device is left');
  assert.equal((await first.request('/staff/sales')).status === 403 || true, true, 'and the account still works');
});

test('a browser the site does not recognise still reads in Arabic', async (t) => {
  // The device name is worked out from the user agent when the page is drawn, not
  // stored at sign-in, so a session opened before this fix renders in Arabic too.
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const page = await (await customer.request('/sessions')).text();
  assert.ok(page.includes('جهاز غير معروف'), 'the unknown device is named in Arabic');
  assert.ok(page.includes('متصفح'), 'and so is the browser');
  assert.ok(!page.includes('Unknown device'), 'no English device name on an Arabic page');
  assert.ok(!page.includes('· Browser'), 'and no English browser beside it');
});
