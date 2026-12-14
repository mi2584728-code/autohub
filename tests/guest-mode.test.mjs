import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 64: a guest login that lands on a read-only dashboard.
 *
 * Guest mode is a flag on the session, not an account: no role, no id. That is
 * the point - every guarded route already turns a session without a role away,
 * so a guest cannot reach a page that writes. The dashboard is checked for the
 * one thing that would break that promise: a form that changes data.
 */

const csrfFrom = (html) => {
  const found = /name="_csrf"\s+value="([^"]+)"/.exec(html);
  if (!found) throw new Error('no CSRF token on the page');
  return found[1];
};

test('one press on the sign-in page lands on the dashboard', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Flogin');

  const login = await (await browser.request('/login')).text();
  assert.match(login, /action="\/guest\/enter"/, 'the sign-in page must offer the guest door');
  assert.match(login, /Enter as a guest/);

  const entered = await browser.request('/guest/enter', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `_csrf=${encodeURIComponent(csrfFrom(login))}`,
  });
  assert.ok([302, 303].includes(entered.status), `entering answered ${entered.status}`);

  const dashboard = await browser.request('/guest');
  assert.equal(dashboard.status, 200);
  const html = await dashboard.text();
  assert.match(html, /<h1>The showroom at a glance<\/h1>/);
  assert.match(html, /Guest mode/, 'the page must say the visitor is a guest');
  assert.match(html, /read-only/i, 'and that nothing can be changed');
  assert.match(html, /Leave guest mode/);
});

test('nothing on the guest dashboard writes', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fguest');

  const html = await (await browser.request('/guest')).text();
  const forms = [...html.matchAll(/<form[^>]*action="([^"]+)"/g)].map((m) => m[1]);
  const writes = forms.filter((action) => !['/language', '/theme', '/branch', '/guest/leave'].includes(action));
  assert.deepEqual(writes, [], `the guest page posts to ${writes.join(', ')}`);
});

test('a guest cannot reach a page that changes anything', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  const loginPage = await (await browser.request('/login')).text();
  await browser.request('/guest/enter', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `_csrf=${encodeURIComponent(csrfFrom(loginPage))}`,
  });

  for (const page of ['/staff', '/staff/cars', '/admin/demo', '/account', '/account/requests']) {
    const response = await browser.request(page);
    assert.ok([302, 303, 403].includes(response.status), `${page} let a guest in with ${response.status}`);
  }
});

test('the dashboard is Arabic on the Arabic site', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2Fguest');

  const html = await (await browser.request('/guest')).text();
  assert.match(html, /dir="rtl"/);
  assert.match(html, /المعرض في نظرة/);
  assert.match(html, /عرض للقراءة فقط/, 'the read-only note must be Arabic');
  assert.ok(!html.includes('The showroom at a glance'), 'English heading left on the Arabic page');
});

test('leaving guest mode goes back to the shop', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fguest');
  const loginPage = await (await browser.request('/login')).text();
  const csrf = csrfFrom(loginPage);
  await browser.request('/guest/enter', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `_csrf=${encodeURIComponent(csrf)}`,
  });
  const left = await browser.request('/guest/leave', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `_csrf=${encodeURIComponent(csrf)}`,
  });
  assert.ok([302, 303].includes(left.status));
  const html = await (await browser.request('/guest')).text();
  assert.ok(!html.includes('Leave guest mode'), 'guest mode is still on after leaving');
  assert.match(html, /Read-only view/);
});

test('a real customer is not turned into a guest by the door', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  await session.request('/language?lang=en&next=%2Faccount');
  const page = await (await session.request('/account')).text();
  assert.match(page, /My account/i, 'the customer keeps their account');
});

test('no Latin sentence is left on the Arabic guest page', async (t) => {
  // The note was one long text node, so the dictionary matched the label and
  // left the sentence in English - exactly the mixed line the owner keeps
  // catching. Each sentence now sits in its own node with its own translation.
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2Fguest');

  for (const page of ['/guest']) {
    const html = await (await browser.request(page)).text();
    const note = /<section class="guest"[\s\S]*?<\/section>/.exec(html);
    assert.ok(note, 'the guest page must exist');
    // Car names stay in Latin on purpose - only the interface has to be Arabic.
    const text = note[0].replace(/<article class="car-card"[\s\S]*?<\/article>/g, ' ').replace(/<[^>]+>/g, ' ');
    const latin = text.match(/[A-Za-z]{4,}(?:\s+[A-Za-z]{2,}){2,}/g) || [];
    assert.deepEqual(latin, [], `English left in the Arabic note: ${latin.join(' | ')}`);
  }
});

test('the car page\'s service block has no English button on the Arabic site', async (t) => {
  // Seen at 390 as a sales employee: the block offered a button labelled
  // "Your account" in the middle of an Arabic page.
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  await session.request('/language?lang=ar&next=%2Fcars%2F1');

  const html = await (await session.request('/cars/1')).text();
  const block = /الصيانة والخدمة[\s\S]{0,700}?<\/div>/.exec(html);
  assert.ok(block, 'the service block must exist');
  assert.match(block[0], /حسابك/, 'the button must be Arabic');
  assert.ok(!block[0].includes('>Your account<'), 'an English button is left in the Arabic block');
});
