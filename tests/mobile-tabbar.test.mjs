import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, login, useEnglish, root, ACCOUNTS } from './helpers.mjs';

/**
 * 390 and 384: the four pages a phone visitor moves between, within a thumb's
 * reach, and clear of the phone's own gesture area.
 *
 * The bar is in the page at every width and the stylesheet decides where it
 * shows; the guest's fourth tab is the way in, the customer's is their account,
 * and staff get the console.
 */
const bar = (html) => /<nav class="tabbar"[\s\S]*?<\/nav>/.exec(html);

test('the shop carries a four-tab bar, with the account tab matching who is looking', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const guest = bar(await (await client(app.base).request('/cars')).text());
  assert.ok(guest, 'the bar is on the page');
  for (const href of ['href="/cars"', 'href="/branches"', 'href="/#services"', 'href="/login"']) {
    assert.ok(guest[0].includes(href), `a guest sees ${href}`);
  }

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  await useEnglish(customer);
  const theirs = bar(await (await customer.request('/cars')).text());
  assert.ok(theirs[0].includes('href="/account"'), 'a customer sees their account');
  assert.ok(!theirs[0].includes('href="/login"'), 'and not the way in');

  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const staffBar = bar(await (await staff.request('/cars')).text());
  assert.ok(staffBar[0].includes('href="/staff"'), 'staff see the console');
});

test('the bar clears the phone gesture area and stays off a wide screen', () => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const block = /@media screen and \(max-width: 720px\) \{\s*\.tabbar \{[\s\S]*?\n\}/.exec(css);
  assert.ok(block, 'the bar has its own phone block');
  assert.match(block[0], /env\(safe-area-inset-bottom\)/, 'it clears the home indicator');
  assert.match(css, /\.tabbar \{ display: none; \}/, 'and is hidden by default, so a wide screen never shows it');
  assert.match(css, /body\.site \{ padding-bottom: calc\(64px \+ env\(safe-area-inset-bottom\)\)/, 'the footer is not hidden behind it');
});

/**
 * 390: no label in the bar is ever cut.
 *
 * Measured in a 360-wide viewport, the narrowest phone the demo meets, the four
 * labels need 35, 55, 58 and 62 pixels ("Cars", "Branch", "Service",
 * "Console"), and the bar gives each tab the width its own label asks for. Four
 * equal columns of 56 pixels were why "Branches" ended in an ellipsis before.
 */
test('every tab carries a short label, and none of them is ellipsised', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const label = /\.tab-label \{([^}]*)\}/.exec(css);
  assert.ok(label, 'the label has its own rule');
  assert.ok(!/text-overflow/.test(label[1]), 'a tab label is never ellipsised');
  assert.match(label[1], /white-space: nowrap/, 'and stays on one line');
  const phoneBlock = /@media screen and \(max-width: 720px\) \{\s*\.tabbar \{([^}]*)\}/.exec(css);
  assert.ok(phoneBlock, 'the bar has its phone block');
  assert.ok(!/repeat\(4, 1fr\)/.test(phoneBlock[1]), 'the tabs are not four equal columns that squeeze a long word');
  assert.match(phoneBlock[1], /display: flex/, 'each tab takes the width its own label needs');

  const visitor = client(app.base);
  await useEnglish(visitor);
  const shop = await (await visitor.request('/cars')).text();
  const guest = bar(shop)[0];
  for (const text of ['>Cars<', '>Branch<', '>Service<', '>Log in<']) {
    assert.ok(guest.includes(text), `a guest's bar reads ${text}`);
  }
  for (const text of ['Branches', 'Services']) {
    assert.ok(!guest.includes(`>${text}<`), `${text} is not on the bar: it does not fit a 360-wide phone`);
  }

  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  await useEnglish(customer);
  assert.ok(bar(await (await customer.request('/cars')).text())[0].includes('>Account<'), 'a customer sees Account');

  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  await useEnglish(staff);
  assert.ok(bar(await (await staff.request('/cars')).text())[0].includes('>Console<'), 'staff see Console');
});

test('the Arabic bar carries the short labels too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const guest = bar(await (await client(app.base).request('/cars')).text())[0];
  for (const text of ['السيارات', 'الفرع', 'الخدمة', 'تسجيل الدخول']) {
    assert.ok(guest.includes(text), `the Arabic bar reads ${text}`);
  }
  const staff = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  assert.ok(bar(await (await staff.request('/cars')).text())[0].includes('الكونسول'), 'and the console tab is the short word');
});
