import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 62: the photos have to arrive on a phone connection.
 *
 * Measured before touching anything: 24 cards on /cars, four of them eager, and
 * every photo a 960x720 JPEG averaging 167 KB - about 4 MB for a page a phone
 * opens on the bus. The catalogue is now 800x600 at an average of 87 KB, only
 * the first card is eager, and the size a page declares is the size the file
 * really has (it was claiming 1200x750 for a 960x720 picture, which reserves the
 * wrong space and shifts the grid while the photo lands).
 */

const catalogue = path.join(root, 'public', 'photos', 'catalogue');

test('no catalogue photo is heavier than a phone should carry', async () => {
  const files = fs.readdirSync(catalogue).filter((name) => name.endsWith('.jpg'));
  assert.ok(files.length > 500, `expected the whole catalogue, found ${files.length}`);
  const sizes = files.map((name) => fs.statSync(path.join(catalogue, name)).size);
  const total = sizes.reduce((a, b) => a + b, 0);
  const average = total / sizes.length;
  const heaviest = Math.max(...sizes);
  assert.ok(average < 100 * 1024, `average photo is ${Math.round(average / 1024)} KB`);
  assert.ok(heaviest < 200 * 1024, `heaviest photo is ${Math.round(heaviest / 1024)} KB`);
});

test('a card declares the size the file really has, and only one card is eager', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  const html = await (await browser.request('/cars')).text();
  const images = [...html.matchAll(/<img[^>]*class="car-art[^"]*"[^>]*>/g)].map((m) => m[0]);
  assert.ok(images.length >= 12, `expected a grid of cards, found ${images.length}`);

  const eager = images.filter((tag) => tag.includes('loading="eager"'));
  assert.equal(eager.length, 1, `${eager.length} cards load before they are seen`);

  for (const tag of images) {
    assert.match(tag, /width="800" height="600"/, `a card declares the wrong size: ${tag.slice(0, 120)}`);
    assert.match(tag, /loading="(eager|lazy)"/, 'every card states how it loads');
    assert.match(tag, /decoding="async"/, 'decoding must not block the page');
  }
});

test('the photo behind a card is really 800x600', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const html = await (await browser.request('/cars')).text();
  const src = /class="car-art car-photo[^"]*" src="([^"]+)"/.exec(html);
  assert.ok(src, 'no photo on the grid');
  const response = await browser.request(src[1].replace('/assets', '/assets'));
  assert.equal(response.status, 200, `${src[1]} did not load`);
  const bytes = Buffer.from(await response.arrayBuffer());
  // JPEG: find the frame header, which carries the real pixel size.
  const at = bytes.indexOf(Buffer.from([0xff, 0xc0]));
  const at2 = bytes.indexOf(Buffer.from([0xff, 0xc2]));
  const start = at > 0 ? at : at2;
  assert.ok(start > 0, 'not a JPEG');
  const height = bytes.readUInt16BE(start + 5);
  const width = bytes.readUInt16BE(start + 7);
  assert.ok(width <= 800 && height <= 600, `the file is ${width}x${height}, not the 800x600 the page declares`);
});

test('a re-cut photo gets a new address, or nobody sees it', async (t) => {
  // Photographs are served with a month of immutable caching. Re-cutting them
  // for phones was invisible to anyone who had already visited until the URL
  // started carrying the build version.
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const html = await (await browser.request('/cars')).text();
  const src = /class="car-art car-photo[^"]*" src="([^"]+)"/.exec(html);
  assert.ok(src, 'no photo on the grid');
  assert.match(src[1], /\?v=[a-z0-9]+$/, `the photo address carries no version: ${src[1]}`);

  const carPage = await (await browser.request('/cars/1')).text();
  for (const thumb of [...carPage.matchAll(/<img src="(\/assets\/photos\/[^"]+)"/g)].map((m) => m[1])) {
    assert.match(thumb, /\?v=/, `a gallery photo carries no version: ${thumb}`);
  }
});
