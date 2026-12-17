import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client, ACCOUNTS } from './helpers.mjs';

/**
 * 179: five wrong passwords and the door shuts for fifteen minutes.
 *
 * The fifth wrong try locks the email, the sixth try with the right password is
 * refused anyway, and the page says how long the wait is, in Arabic. Once the
 * wait is over the right password works and the count starts from zero again.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function tryLogin(app, email, password) {
  const guest = client(app.base);
  const page = await (await guest.request('/login')).text();
  const response = await guest.request('/login', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), email, password }),
  });
  return { guest, status: response.status, page: await response.text() };
}

test('five wrong passwords lock the email, and the right one waits too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const { page } = await tryLogin(app, ACCOUNTS.admin.email, 'not-the-password');
    if (attempt < 5) {
      assert.ok(page.includes('البريد الإلكتروني أو كلمة السر غلط') || page.includes('not correct'), `attempt ${attempt} is refused`);
    } else {
      assert.ok(page.includes('غلطت في كلمة السر كتير'), 'the fifth try says the email is locked');
      assert.ok(page.includes('بعد ١٥ دقيقة'), 'and says how long the wait is, in Arabic digits');
      assert.ok(!page.includes('Too many wrong passwords'), 'in Arabic, not English');
    }
  }

  const { guest, status, page } = await tryLogin(app, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  assert.equal(status, 200, 'the right password is refused while the lock is on');
  assert.ok(page.includes('غلطت في كلمة السر كتير'), 'and the page still explains the wait');
  const after = await guest.request('/admin/users');
  assert.equal(after.status, 303, 'and no session was opened');
});

test('after the wait the right password works and the count starts over', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  for (let attempt = 1; attempt <= 5; attempt += 1) await tryLogin(app, ACCOUNTS.sales.email, 'wrong-again');

  assert.equal(app.db.prepare('SELECT Fails FROM LoginAttempt WHERE Email = ?').get(ACCOUNTS.sales.email).Fails, 5, 'five fails are on file');
  // The wait runs out: the same thing the clock would do.
  app.db.prepare("UPDATE LoginAttempt SET LockedUntil = '2020-01-01 00:00:00' WHERE Email = ?").run(ACCOUNTS.sales.email);

  const { guest, page } = await tryLogin(app, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  assert.ok(!page.includes('غلطت في كلمة السر كتير'), 'the lock is over');
  const inside = await guest.request('/staff');
  assert.equal(inside.status, 200, 'and the right password signs in');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM LoginAttempt WHERE Email = ?').get(ACCOUNTS.sales.email).n, 0, 'the count is cleared');
});

test('the login page states the rule before anyone hits it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  const html = await (await browser.request('/login')).text();
  // 495: the numbers in the sentence are the guard's own, so the page cannot
  // promise a limit the code does not keep.
  const require = createRequire(import.meta.url);
  const { MAX_FAILS, LOCK_MINUTES } = require('../src/login-guard');
  assert.match(
    html,
    new RegExp(`${MAX_FAILS} wrong passwords on one address lock it for ${LOCK_MINUTES} minutes`),
    'the login page must say how many tries and how long',
  );

  // And in Arabic too, since the sentence is a live-value pattern.
  await browser.request('/language?lang=ar&next=%2F');
  const arabic = await (await browser.request('/login')).text();
  assert.match(arabic, /كلمات سر غلط/, 'the rule must be in Arabic for an Arabic visitor');
});
