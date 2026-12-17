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
