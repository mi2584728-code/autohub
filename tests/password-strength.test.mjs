import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, client, ACCOUNTS } from './helpers.mjs';
import { checkPassword } from '../src/passwords.js';

/**
 * 176: a strength check that says what to change.
 *
 * The rule used to be length alone, so "12345678" and "aaaaaaaa" were fine. Now
 * each weak password is refused with the one thing that is wrong with it, and
 * the screen shows that sentence instead of a generic "choose a stronger one".
 */

const csrfOf = (html) => /name="_csrf"\s+value="([^"]+)"/.exec(html)[1];

test('each weak password is refused with the reason it is weak', () => {
  const cases = [
    ['short1', /at least 8 characters/],
    ['aaaaaaaa', /same character over and over/],
    ['12345678', /runs straight along/],
    ['password', /first passwords anyone tries/],
    ['letmein1', /first passwords anyone tries/],
    ['abcdefgh', /runs straight along/],
    ['mohamed123', /your own name or email/],
  ];
  for (const [password, message] of cases) {
    const verdict = checkPassword(password, { name: 'Mohamed Ibrahem', email: 'mohamed@example.com' });
    assert.equal(verdict.ok, false, `${password} is refused`);
    assert.match(verdict.message, message, `${password} says why`);
  }
});

test('a password made of letters only, or digits only, is refused', () => {
  const letters = checkPassword('quietriver', { name: 'Sara', email: 'sara@example.com' });
  assert.equal(letters.ok, false);
  assert.match(letters.message, /Mix letters with numbers or a symbol/);
});

test('a password built from the account email is refused', () => {
  const verdict = checkPassword('mona2024!', { name: 'Someone Else', email: 'mona.khaled@example.com' });
  assert.equal(verdict.ok, false, 'mona is the email handle');
  assert.match(verdict.message, /your own name or email/);
});

test('a good password is accepted', () => {
  for (const password of ['Harbour-42', 'quietRiver9', 'Cairo!2026']) {
    assert.deepEqual(checkPassword(password, { name: 'Mohamed Ibrahem', email: 'mohamed@example.com' }), { ok: true }, password);
  }
});

test('the screen shows the sentence, not a generic complaint', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const token = csrfOf(await (await customer.request('/password')).text());
  const page = await (await customer.request('/password', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: token,
      current: ACCOUNTS.customer.password,
      next: '12345678',
      confirm: '12345678',
    }),
  })).text();

  // The site answers in Arabic, so the sentence arrives in Arabic, not half-English.
  assert.ok(page.includes('على التوالي على الكيبورد'), 'the page names the problem in Arabic');
  assert.ok(!page.includes('runs straight along'), 'and no English copy of it leaks through');
  assert.ok(!page.includes('Your password has been changed'), 'and the password was not changed');
});

test('registration refuses a weak password at the front door', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const guest = client(app.base);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n;

  const token = csrfOf(await (await guest.request('/register')).text());
  const response = await guest.request('/register', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: token,
      name: 'Nour Adel',
      phone: '01000000176',
      email: 'nour.176@example.com',
      password: '12345678',
      confirm: '12345678',
    }),
  });
  const page = await response.text();
  assert.equal(response.status, 200, 'the form comes back');
  assert.ok(page.includes('على التوالي على الكيبورد'), 'the page names the problem in Arabic');
  assert.ok(!page.includes('runs straight along'), 'and no English copy of it leaks through');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n, before, 'no account was created');
});

test('an administrator cannot set a weak password for a new employee', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID LIMIT 1').get();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM StaffAccount').get().n;

  const token = csrfOf(await (await admin.request('/admin/users')).text());
  const page = await (await admin.request('/admin/users', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: token,
      name: 'Hala Fathy',
      email: 'hala.176@autohub.eg',
      phone: '01000000177',
      role: 'Sales Employee',
      salary: '9000',
      branchId: String(branch.BranchID),
      password: 'hala1234',
    }),
  })).text();

  assert.ok(page.includes('فيها اسمك أو إيميلك'), 'the page names the problem in Arabic');
  assert.ok(!page.includes('your own name or email'), 'and no English copy of it leaks through');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM StaffAccount').get().n, before, 'no account was created');
});
