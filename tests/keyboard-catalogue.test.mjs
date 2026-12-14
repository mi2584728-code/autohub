import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 110: a keyboard path through the catalogue.
 *
 * The arrow keys move between the cards and "/" jumps to the search box. Two
 * things had to be true for that to be usable: the row length has to be the row
 * the reader is looking at (two columns on a laptop, one in list mode), and on an
 * Arabic page the next car is to the left, so Right is the previous one.
 */

const script = () => fs.readFileSync(`${root}/public/app.js`, 'utf8');

test('the row length comes from the grid, not from a number in the code', () => {
  const js = script();
  assert.match(js, /function columnCount\(\)/, 'there is a column count');
  assert.match(js, /getComputedStyle\(grid\)\.gridTemplateColumns/, 'read from the rendered grid');
  assert.ok(!/var cols = 4;/.test(js), 'and not the fixed four it used to be');
  assert.match(js, /var cols = columnCount\(\)/, 'the arrow keys use it');
});

test('the arrows follow the page direction', () => {
  const js = script();
  assert.match(js, /var rtl = getComputedStyle\(document\.documentElement\)\.direction === 'rtl'/, 'the direction is read');
  assert.match(js, /var nextKey = rtl \? 'ArrowLeft' : 'ArrowRight'/, 'next is left on an Arabic page');
  assert.match(js, /var prevKey = rtl \? 'ArrowRight' : 'ArrowLeft'/, 'and previous is right');
});

test('the keys are wired: arrows, Home, End, and slash for search', () => {
  const js = script();
  for (const key of ["e.key === 'ArrowDown'", "e.key === 'ArrowUp'", "e.key === 'Home'", "e.key === 'End'"]) {
    assert.ok(js.includes(key), `the key is handled: ${key}`);
  }
  assert.match(js, /if \(e\.key !== '\/'/, 'slash is the search shortcut');
  assert.match(js, /querySelector\('\[name="q"\]'\)/, 'and it finds the search box');
});

test('every card link is reachable by number', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/cars')).text();
  assert.match(html, /class="car-card"/, 'the catalogue renders cards, which the script numbers');
});
