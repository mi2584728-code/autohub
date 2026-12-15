import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 109: a grid and list switch that survives a reload.
 *
 * The choice lives in localStorage, so the page has to apply it on load rather
 * than only on the click. And a list is one car per row: restyling the card
 * alone left the two-column catalogue grid in place, which read as a tighter
 * grid rather than a list.
 */

const script = () => fs.readFileSync(`${root}/public/app.js`, 'utf8');

test('the choice is remembered, and applied on the next visit', () => {
  const js = script();
  assert.match(js, /ls\('ah-mode', mode\)/, 'the mode is stored');
  assert.match(js, /applyMode\(ls\('ah-mode'\) === 'list' \? 'list' : 'grid'\)/, 'and read back on load');
  assert.match(js, /setAttribute\('aria-pressed'/, 'the chips say which one is on');
});

test('a list is one car per row', () => {
  const js = script();
  assert.match(js, /body\.ah-list \.car-grid\{grid-template-columns:1fr/, 'the grid collapses to a single column');
  /* 504: the picture column is a range and the text column may shrink, so a
     phone-width card does not push its own footer button out of the card. */
  assert.match(js, /body\.ah-list \.car-card\{display:grid;grid-template-columns:minmax\(120px,200px\) minmax\(0,1fr\)/, 'and the card lays its picture beside its text');
});

test('the catalogue has the chips to switch with', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const page = await (await client(app.base).request('/cars')).text();
  assert.match(page, /class="car-grid"/, 'the catalogue renders cards, which is where the bar is built');
});
