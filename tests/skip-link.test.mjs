import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, root } from './helpers.mjs';

/**
 * 275: a skip link to the main content.
 *
 * It is the first thing a keyboard user meets, so it must be in the page before
 * anything else, point at the main region, and stay out of sight until it takes
 * focus. It is hidden by clipping rather than by being parked off-screen: in a
 * right-to-left page an element at left:-9999px widens the page.
 */

const css = () => fs.readFileSync(`${root}/public/styles.css`, 'utf8');

test('every page starts with a skip link into the main region', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = client(app.base);
  const html = await (await visitor.request('/')).text();
  assert.match(html, /<a class="skip-link" href="#main">/, 'the link is on the page');
  assert.match(html, /<main[^>]*id="main"/, 'and the main region it points at exists');
  const linkAt = html.indexOf('class="skip-link"');
  const navAt = html.indexOf('<nav');
  assert.ok(navAt === -1 || linkAt < navAt, 'the link comes before the navigation');
});

test('the link is hidden until it takes focus, and shown when it does', () => {
  const sheet = css();
  const base = /^\.skip-link \{[^}]*\}/m.exec(sheet);
  assert.ok(base, 'the link has a rule');
  assert.match(base[0], /clip-path:\s*inset\(50%\)/, 'hidden by clipping, not by being moved off the page');
  assert.doesNotMatch(base[0], /left:\s*-\d{3,}/, 'and never parked off-screen');
  const focus = /\.skip-link:focus\s*\{[^}]*\}/.exec(sheet);
  assert.ok(focus, 'and a rule for when it takes focus');
  assert.match(focus[0], /clip-path:\s*none/, 'which shows it again');
});
