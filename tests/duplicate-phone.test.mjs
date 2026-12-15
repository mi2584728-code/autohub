import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client } from './helpers.mjs';

/**
 * 152: a duplicate customer check on the phone number.
 *
 * One person, one file. Registering a second time with another email would
 * split their sales, services and notes in two, so the phone number is checked
 * the same way the email already was - in any shape the number arrives in.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function register(app, fields) {
  const guest = client(app.base);
  const page = await (await guest.request('/register')).text();
  return guest.request('/register', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), password: 'Customer@123', confirm: 'Customer@123', ...fields }),
  });
}

test('a phone number that is already on file is refused, in any shape', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const existing = app.db.prepare('SELECT * FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const digits = String(existing.Phone).replace(/[^0-9]/g, '');
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n;

  for (const shape of [existing.Phone, digits, `+${digits}`, digits.replace(/^20/, '0')]) {
    const response = await register(app, { name: 'سمير فؤاد', phone: shape, email: `new-${digits.length}-${shape.length}@example.com` });
    assert.equal(response.status, 200, `"${shape}" is refused and the form comes back`);
    const page = await response.text();
    assert.ok(page.includes('في عميل بالرقم ده بالفعل'), `"${shape}" says the number is taken, in Arabic`);
    assert.ok(!page.includes('A customer with this phone number'), 'and not in English');
  }
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n, before, 'no customer was created');
});

test('a new phone number registers as before', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n;

  const response = await register(app, { name: 'سمير فؤاد', phone: '+20 155 999 8877', email: 'samir.fouad@example.com' });
  assert.equal(response.status, 303, 'the account is created');

  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Customer').get().n, before + 1, 'one customer was added');
  const added = app.db.prepare('SELECT * FROM Customer WHERE lower(Email) = ?').get('samir.fouad@example.com');
  assert.ok(added, 'with the number as typed');
  assert.equal(added.Phone, '+20 155 999 8877');
});

test('a taken email still says so, now in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const existing = app.db.prepare('SELECT * FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const response = await register(app, { name: 'سمير فؤاد', phone: '+20 155 111 2233', email: existing.Email });
  assert.equal(response.status, 200, 'the registration is refused and the form comes back');
  const page = await response.text();
  assert.ok(page.includes('في حساب بالإيميل ده بالفعل'), 'the email message reads in Arabic');
});
