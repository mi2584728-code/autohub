import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 419: the demo accounts on paper.
 *
 * A sheet you print before a presentation has to be the accounts the demo
 * really has, read from the database rather than typed beside it, and it must
 * not print a password hash - what is stored is a hash, and a hash on paper is
 * no use to anybody. It says how to sign in instead.
 */

test('the sheet lists every staff login the database holds', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const page = await (await admin.request('/admin/demo')).text();

  assert.ok(page.includes('The demo accounts on paper'), 'the card is on the demo page');
  const emails = app.db.prepare('SELECT Email FROM StaffAccount ORDER BY Email').all().map((row) => row.Email);
  assert.ok(emails.length >= 5, `the demo has ${emails.length} staff logins`);
  for (const email of emails) assert.ok(page.includes(email), `${email} is on the sheet`);

  assert.ok(page.includes('How to sign in'), 'the sheet says how to get in');
  assert.doesNotMatch(page, /scrypt\$/, 'and never prints a stored hash');
  assert.ok(page.includes('docs/test-accounts.md'), 'it points at the file that holds the passwords');
});

test('it carries a print button, and the button is not printed on the paper', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const page = await (await admin.request('/admin/demo')).text();
  assert.match(page, /<p class="no-print"><button[^>]*data-print[^>]*>Print this page<\/button><\/p>/, 'a print button that the print view hides');
  const css = (await import('node:fs')).readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.no-print, \.topbar, \.footer, \.sidebar, \.nav \{ display: none !important; \}/, 'and print styles that hide the console around it');
});
