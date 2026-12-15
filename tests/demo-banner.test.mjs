import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * Idea 59: the demo says out loud that the data is sample data.
 *
 * The old marker was a small badge next to the logo that was hidden below
 * 1200px - so on a phone, where most visitors arrive, nothing said the cars
 * were made up. The banner is now part of the page itself: on every page, at
 * every width, in the reader's language, and it does not depend on JavaScript.
 */

/* The banner shows only when the deployment is marked as a demo; the flag has
   its own test in demo-banner-flag.test.mjs. These tests are about what it says
   when it is on, so the demo is declared here. */
process.env.AUTOHUB_DEMO = '1';

const banner = /<div class="demo-banner"[^>]*>([\s\S]*?)<\/div>/;

test('every page says the data is sample data, without JavaScript', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  for (const page of ['/', '/cars', '/tour', '/login', '/this-page-does-not-exist']) {
    const html = await (await browser.request(page)).text();
    const found = banner.exec(html);
    assert.ok(found, `${page} has no demo banner`);
    assert.match(found[1], /sample data/, `${page} banner does not say the data is sample data`);
    assert.match(found[1], /href="\/tour"/, `${page} banner should lead to the sheet`);
  }
});

test('a signed-in member of staff sees it too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const html = await (await session.request('/staff')).text();
  assert.ok(banner.test(html), 'the console must say it as well');
});

test('nothing hides the banner at a narrow width', async () => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  // Any rule that hides it inside a media query would repeat the old defect.
  const hiding = /@media[^{]*\{[^@]*?\.demo-banner[^{]*\{[^}]*display:\s*none/g;
  assert.equal(hiding.test(css), false, 'the banner must not be hidden by a media query');
  assert.match(css, /\.demo-banner\s*\{/, 'the banner must be styled');
});

test('the banner is Arabic on the Arabic site, and it prints', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2F');

  const html = await (await browser.request('/cars')).text();
  const found = banner.exec(html);
  assert.ok(found, 'no banner on the Arabic page');
  assert.match(found[1], /بيانات وهمية/, 'the banner must be Arabic');
  assert.ok(!found[1].includes('sample data'), 'no English left in the Arabic banner');

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const print = /@media print \{[\s\S]*?\n\}/.exec(css);
  assert.ok(print, 'a print block must exist');
  assert.doesNotMatch(print[0], /\.demo-banner[^{]*\{[^}]*display:\s*none/, 'a printed page should still say it');
});
