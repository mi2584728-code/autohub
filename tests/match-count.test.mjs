import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, useEnglish, root } from './helpers.mjs';

/**
 * Idea 106: a count of matching cars next to the filters.
 *
 * The count has to be the number the search found, not the number of cards on
 * the page: a filtered catalogue shows twenty-four cards out of thousands, and
 * "24 cars match" would be a lie about the search.
 */

test('the page carries the total the server counted', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/cars')).text();
  const grid = /<div class="car-grid" data-total="(\d+)"/.exec(html);
  assert.ok(grid, 'the grid carries the total');
  const total = Number(grid[1]);
  assert.ok(total > 24, 'and the demo has more cars than one page');
  assert.match(html, new RegExp(`${total.toLocaleString('en-US')} car`), 'the same number the page prints');
});

test('the bar reads that total instead of counting cards', () => {
  const js = fs.readFileSync(`${root}/public/app.js`, 'utf8');
  assert.match(js, /querySelector\('\[data-total\]'\)/, 'the bar looks for the server total');
  assert.match(js, /total\.toLocaleString\('en-US'\)/, 'and prints it with thousands separators');
  assert.ok(!/setInterval\(paintCount/.test(js), 'no timer keeps counting the cards');
});
