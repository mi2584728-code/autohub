import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

const csrfFrom = (html) => /name="_csrf"\s+value="([^"]+)"/.exec(html)[1];

/**
 * Changing a password. The screen is small, but a bug here locks a customer out
 * of their own account or leaves the old password working, so every branch is
 * exercised: wrong current password, mismatch, too short, and the happy path
 * that actually signs in again with the new one.
 */

test('a signed-in customer changes their password and signs in with the new one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const form = await session.request('/password');
  assert.equal(form.status, 200, 'the screen opens');
  const token = csrfFrom(await form.text());

  const wrong = await session.request('/password', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, current: 'not-my-password', next: 'newpass123', confirm: 'newpass123' }),
  });
  assert.equal(wrong.status, 200, 'a wrong current password is refused');
  assert.ok((await wrong.text()).includes('field-error'), 'the field says what is wrong');

  const mismatch = await session.request('/password', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, current: ACCOUNTS.customer.password, next: 'newpass123', confirm: 'newpass124' }),
  });
  assert.equal(mismatch.status, 200, 'two different new passwords are refused');

  const short = await session.request('/password', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, current: ACCOUNTS.customer.password, next: 'short', confirm: 'short' }),
  });
  assert.equal(short.status, 200, 'a short password is refused');

  const ok = await session.request('/password', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, current: ACCOUNTS.customer.password, next: 'newpass123', confirm: 'newpass123' }),
  });
  assert.equal(ok.status, 303, 'the change is accepted');

  const again = await login(app.base, ACCOUNTS.customer.email, 'newpass123');
  const account = await again.request('/account');
  assert.equal(account.status, 200, 'the new password signs in');

  // The old password must stop working. The login helper throws on a refused
  // sign-in, which is exactly the answer here, so this goes through the form.
  const stale = client(app.base);
  const loginPage = await (await stale.request('/login')).text();
  const stalePost = await stale.request('/login', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfFrom(loginPage),
      email: ACCOUNTS.customer.email,
      password: ACCOUNTS.customer.password,
    }),
  });
  assert.equal(stalePost.status, 200, 'the old password is refused');
  assert.equal((await stale.request('/account')).status, 303, 'and it does not sign anyone in');
});

test('staff change their password on the same screen, and a visitor cannot open it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const anonymous = client(app.base);
  assert.equal((await anonymous.request('/password')).status, 303, 'a visitor is sent to the login page');

  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const form = await staff.request('/password');
  assert.equal(form.status, 200, 'a sales employee gets the screen too');
  const token = csrfFrom(await form.text());
  const ok = await staff.request('/password', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: token, current: ACCOUNTS.sales.password, next: 'sales-pass-9', confirm: 'sales-pass-9' }),
  });
  assert.equal(ok.status, 303);
  const again = await login(app.base, ACCOUNTS.sales.email, 'sales-pass-9');
  assert.equal((await again.request('/staff')).status, 200, 'the new staff password works');
});
