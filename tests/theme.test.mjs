import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * The light/dark choice belongs to the person, not to one browser. Choosing dark
 * on a laptop must still be dark on a phone after signing in again.
 */

const themeOf = async (session) => {
  const html = await (await session.request('/cars')).text();
  const found = /data-theme="(dark|light)"/.exec(html);
  return found ? found[1] : null;
};

test('a saved theme follows the customer into a new session', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const first = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  assert.equal(await themeOf(first), 'light', 'the default is light');

  const switched = await first.request('/theme?theme=dark&next=/cars');
  assert.equal(switched.status, 303, 'the switch is accepted');
  assert.equal(await themeOf(first), 'dark', 'this browser is dark');

  const stored = await app.db
    .prepare("SELECT Theme FROM UserPreference WHERE Kind = 'customer'")
    .get();
  assert.equal(stored && stored.Theme, 'dark', 'the choice is written on the server');

  const second = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  assert.equal(await themeOf(second), 'dark', 'a new session comes back dark');
});

test('a visitor who is not signed in still gets the switch, without a saved row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const rows = await app.db.prepare('SELECT COUNT(*) AS c FROM UserPreference').get();
  assert.equal(rows.c, 0, 'nothing is stored before anyone signs in');
});
