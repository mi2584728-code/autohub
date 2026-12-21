import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * The console's menu is thirty links deep. On a phone it took the whole first
 * screen and pushed the page the person opened below the fold, so below 900px
 * the links live behind one button and the page starts at the top.
 */

test('the console menu is a disclosure, not a wall', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  await session.request('/language?lang=en&next=%2Fstaff');

  const html = await (await session.request('/staff/maintenance')).text();
  assert.match(html, /<button class="side-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="side-nav"/, 'the menu button must exist and start closed');
  // 180 turned the account block under the menu into a link to the profile, so
  // the container ends at either a div or an anchor.
  const nav = /<div class="side-nav" id="side-nav">([\s\S]*?)<\/div>\s*<(?:div|a) class="side-user"/.exec(html);
  assert.ok(nav, 'the links must sit in one container');
  assert.match(nav[1], /side-link/, 'the links must still be there, just inside the disclosure');

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const block = /@media screen and \(max-width: 900px\) \{[\s\S]*?\n\}/.exec(css);
  assert.ok(block, 'a 900px block must exist');
  assert.match(block[0], /\.side-nav \{ display: none/, 'closed by default on a phone');
  assert.match(block[0], /\.side-nav\.open \{ display: flex/, 'and opens on a tap');
  assert.match(block[0], /\.side-toggle \{[^}]*display: inline-flex/, 'the button shows on a phone');
  // and nothing later in the sheet may hide it again
  const after = css.slice(css.indexOf('@media screen and (min-width: 901px)'));
  assert.doesNotMatch(after, /\.side-toggle \{[^}]*display: none/, 'a later rule hides the menu button');

  const script = fs.readFileSync(`${root}/public/app.js`, 'utf8');
  assert.match(script, /data-side-toggle/, 'the button must do something');
  assert.match(script, /aria-expanded/, 'and must report its state');
});

test('a wide screen still shows the menu without a tap', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const html = await (await session.request('/staff')).text();
  // The disclosure container is only hidden inside the phone block.
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const wide = /@media screen and \(min-width: 901px\) and \(max-width: 1080px\) \{[\s\S]*?\n\}/.exec(css);
  assert.ok(wide, 'a tablet band must exist');
  assert.match(wide[0], /\.side-nav \{ display: contents/, 'on a tablet the links flow as before');
  assert.match(html, /id="side-nav"/);
});

test('every link in the menu opens a page, and the wall screen is one of them', async (t) => {
  // A page nothing links to is a page that does not exist: the showroom's wall
  // screen and the service reminders were both built, both worked, and neither
  // could be reached from the console. The menu is also the one list that has to
  // be right, so a link that goes nowhere fails here rather than in front of a
  // customer.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const page = await (await admin.request('/staff')).text();
  const links = [...page.matchAll(/class="side-link[^"]*"\s+href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(links.length > 20, `the menu has its links (found ${links.length})`);
  assert.ok(links.includes('/staff/wall'), 'the wall screen is reachable');
  assert.ok(links.includes('/staff/reminders'), 'and so are the service reminders');

  for (const href of links) {
    const response = await admin.request(href);
    assert.equal(response.status, 200, `${href} answers`);
  }
});
