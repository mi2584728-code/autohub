import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 105: a share button that copies a clean link with no filter state.
 *
 * The address bar carries every filter, so a shared URL is a search the other
 * person never asked for. The chip on the catalogue copies the page without the
 * query - and says so honestly when the browser refuses the clipboard, instead
 * of answering "Copied" and leaving the person with nothing.
 */

const script = () => fs.readFileSync(`${root}/public/app.js`, 'utf8');

test('the clean link is the page, not the address bar', () => {
  const js = script();
  assert.match(js, /var clean = location\.origin \+ location\.pathname;/, 'the link is built without the query');
  assert.ok(!/clean = location\.href/.test(js), 'and never from the full address');
  assert.match(js, /id = 'ah-share'|'ah-share'/, 'the chip exists on the catalogue');
});

test('a refused clipboard is reported, not celebrated', () => {
  const js = script();
  assert.match(js, /legacyCopy/, 'there is a fallback for a browser without the clipboard API');
  assert.match(js, /execCommand\('copy'\)/, 'which uses the old selection trick');
  assert.match(js, /T\.copyFailed/, 'and a label for the case where nothing was copied');
  assert.match(js, /data-copied/, 'the outcome is recorded on the chip');
});

test('the chip speaks both languages', () => {
  const js = script();
  for (const words of ['انسخ لينك نضيف', 'اتنسخ', 'اللينك النضيف']) {
    assert.ok(js.includes(words), `the Arabic label is there: ${words}`);
  }
  for (const words of ['Copy a clean link', 'Copied', 'The clean link']) {
    assert.ok(js.includes(words), `and the English one: ${words}`);
  }
});

test('the catalogue is the page that carries it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const page = await (await client(app.base).request('/cars?brand=Toyota&sort=price-asc')).text();
  assert.match(page, /class="car-grid"|car-card/, 'the catalogue has cars, which is where the bar is built');
});
