import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 387: the splash screen and the address bar match the app's own colours.
 *
 * A phone draws the splash from the manifest's background colour and the address
 * bar from theme_color. When those are typed in separately from the stylesheet
 * they drift, and the app opens with a flash of a colour it does not use. This
 * reads the tokens out of the CSS and holds the manifest and the meta tag to
 * them.
 */
const token = (name) => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const match = new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css);
  assert.ok(match, `the stylesheet defines --${name}`);
  return match[1].toLowerCase();
};

test('the manifest uses the page background and the ink colour', () => {
  const manifest = JSON.parse(fs.readFileSync(`${root}/public/manifest.webmanifest`, 'utf8'));
  assert.equal(String(manifest.background_color).toLowerCase(), token('bg'), 'the splash background is the page background');
  assert.equal(String(manifest.theme_color).toLowerCase(), token('ink'), 'the theme colour is the ink the header uses');
});

test('every page declares the same theme colour as the manifest', () => {
  const manifest = JSON.parse(fs.readFileSync(`${root}/public/manifest.webmanifest`, 'utf8'));
  const ui = fs.readFileSync(`${root}/src/ui.js`, 'utf8');
  const metas = [...ui.matchAll(/<meta name="theme-color" content="(#[0-9a-f]{6})">/gi)].map((m) => m[1].toLowerCase());
  assert.ok(metas.length >= 2, 'both shells declare a theme colour');
  for (const colour of metas) assert.equal(colour, String(manifest.theme_color).toLowerCase(), 'the meta tag matches the manifest');
});
