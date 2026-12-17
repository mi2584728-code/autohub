/**
 * 441: a second showroom look for a partner brand.
 *
 * A partner showroom is about colour, not about a different app: the layout, the
 * spacing and the wording stay the ones staff already know, and the accent takes
 * the partner's teal. So the theme is a third value of the same switch the
 * visitor already has, and the stylesheet only repoints --accent at three
 * palette tokens.
 *
 * The test checks the three things that could drift: the switch reaches the
 * theme, the page wears it, and the stylesheet's partner block uses tokens
 * instead of new hard-coded colours.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

test('441: the switch reaches the partner theme and the page wears it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const before = await (await admin.request('/staff/reports')).text();
  assert.match(before, /href="\/theme\?theme=(dark|partner)&next=/, 'the switch offers the next theme');

  await admin.request('/theme?theme=partner&next=%2Fstaff%2Freports');
  const after = await (await admin.request('/staff/reports')).text();
  assert.match(after, /<html lang="[a-z]+" dir="[a-z]+" data-theme="partner">/, 'the page wears the partner theme');
  // The switch now offers the way back, and names it.
  assert.match(after, /href="\/theme\?theme=light&next=/, 'and the switch cycles on to light');
});

test('441: a theme that does not exist falls back to light', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/theme?theme=pink&next=%2Fstaff%2Freports');
  const html = await (await admin.request('/staff/reports')).text();
  assert.match(html, /data-theme="light"/, 'an invented theme is not worn');
});

test('441: the partner block uses palette tokens, not new colours', () => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const block = /\[data-theme="partner"\] \{[\s\S]*?\}/.exec(css);
  assert.ok(block, 'the partner theme block exists');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block[0]), 'no colour written into the theme block');
  assert.match(block[0], /--accent: var\(--partner-accent\)/, 'it points the accent at the partner teal');
  assert.match(block[0], /--accent-dark: var\(--partner-accent-dark\)/);
  assert.match(block[0], /--accent-soft: var\(--partner-accent-soft\)/);
  const palette = /:root \{[\s\S]*?\n\}/.exec(css)[0];
  for (const token of ['--partner-accent', '--partner-accent-dark', '--partner-accent-soft']) {
    assert.ok(palette.includes(`${token}:`), `${token} is declared in the palette`);
  }
});

test('441: the theme is named in Arabic in the switch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fstaff%2Freports');
  await admin.request('/theme?theme=dark&next=%2Fstaff%2Freports');
  const html = await (await admin.request('/staff/reports')).text();
  assert.match(html, /class="pref-btn"[^>]*>شريك</, 'the next theme is named in Arabic');
});
