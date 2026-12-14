import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 123: nothing matches, so say which filter is in the way and offer to drop it.
 *
 * An empty page that only says "no cars" leaves the visitor to guess which of
 * six filters did it. Each filter is dropped on its own and the list counted
 * again; the one whose removal brings back the most cars is named, with a link
 * that drops exactly that filter and keeps the rest.
 */

test('the note names the filter in the way, and its link brings cars back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  // A brand and a colour that do not meet, under a price nothing is sold at.
  const html = await (await browser.request('/cars?brand=Kia&color=Bronze&priceMax=100')).text();
  assert.ok(html.includes('لا توجد سيارات مطابقة'), 'the page says nothing matches');
  const note = /<p class="muted">(مفيش عربية بتطابق[^<]*)<\/p>/.exec(html);
  assert.ok(note, 'the note reads in Arabic');
  assert.match(note[1], /من غير حد السعر/, 'the price limit is the one named');

  const link = /<a class="btn btn-primary" href="([^"]+)">شيل حد السعر<\/a>/.exec(html);
  assert.ok(link, 'there is a button that drops it');
  assert.ok(!link[1].includes('priceMax='), 'the link drops the price and nothing else');
  assert.ok(link[1].includes('brand=Kia') && link[1].includes('color=Bronze'), 'the rest of the search stays');

  // Following the link returns cars, which is the whole point of offering it.
  const followed = await (await browser.request(link[1])).text();
  assert.ok(!followed.includes('مفيش عربية بتطابق'), 'the relaxed search finds cars');
});

test('the note is only there when something is actually wrong', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const found = await (await browser.request('/cars?brand=Kia')).text();
  assert.ok(!found.includes('مفيش عربية بتطابق'), 'a search with results says nothing about dropping filters');

  // The whole showroom is never empty in the demo, so an empty page here is a
  // filter problem, not an empty showroom.
  const everything = await (await browser.request('/cars')).text();
  assert.ok(!everything.includes('مفيش عربية بتطابق'), 'no note without filters');
});

test('the note survives a search box that nothing answers', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const html = await (await browser.request('/cars?q=zzzznotacar&brand=Kia')).text();
  const note = /<p class="muted">(مفيش عربية بتطابق[^<]*)<\/p>/.exec(html);
  assert.ok(note, 'the note is there');
  assert.match(note[1], /من غير البحث/, 'the search box is the one named');
});
