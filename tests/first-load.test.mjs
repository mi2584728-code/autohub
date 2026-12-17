import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startApp, client } from './helpers.mjs';

/**
 * 415: the first load on a phone connection.
 *
 * Measured over the wire, as a browser asks for it: the page, the stylesheet,
 * the script, the icon and the one picture the first screen shows. Text goes out
 * gzipped, and the other pictures on the page are lazy, so they are not part of
 * this - that is the whole point of measuring it this way.
 *
 * At the time of writing: 6.6 KB of HTML, 26.1 KB of CSS, 25.8 KB of script,
 * 11.3 KB of icon and 0.6 KB of car art, about 70 KB in all. The budget below is
 * set a little above that so it may grow with care, and a change that doubles it
 * fails here instead of on somebody's phone.
 */

const BUDGET = 120 * 1024;

function wireBytes(base, path) {
  return new Promise((resolve, reject) => {
    const url = new URL(base + path);
    const req = http.request(
      { hostname: url.hostname, port: url.port, path: url.pathname + url.search, headers: { 'accept-encoding': 'gzip' } },
      (res) => {
        let bytes = 0;
        res.on('data', (chunk) => {
          bytes += chunk.length;
        });
        res.on('end', () => resolve({ path, bytes, encoding: res.headers['content-encoding'] || '', status: res.statusCode }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

test('the first screen a phone opens weighs less than the budget', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/')).text();
  const eager = [...html.matchAll(/<img[^>]*loading="eager"[^>]*>/g)]
    .map((m) => (/src="([^"]+)"/.exec(m[0]) || [])[1])
    .filter(Boolean)
    .map((src) => src.replace(/&amp;/g, '&'));

  const paths = ['/', '/assets/styles.css', '/assets/app.js', '/icons/icon-192.png', ...eager];
  const measured = [];
  for (const path of paths) measured.push(await wireBytes(app.base, path));
  const total = measured.reduce((sum, row) => sum + row.bytes, 0);

  assert.ok(
    total <= BUDGET,
    `the first load is ${Math.round(total / 1024)} KB over the wire: ${measured.map((r) => `${r.path} ${r.bytes}`).join(', ')}`,
  );
  for (const row of measured.filter((r) => /\.(css|js|svg)$|\/$/.test(r.path) && r.status === 200)) {
    assert.equal(row.encoding, 'gzip', `${row.path} goes out gzipped when the browser asks`);
  }
});

test('only the picture on the first screen is fetched at once', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/')).text();
  const images = [...html.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
  assert.ok(images.length >= 4, `the home page shows ${images.length} pictures`);
  const eager = images.filter((tag) => /loading="eager"/.test(tag));
  const lazy = images.filter((tag) => /loading="lazy"/.test(tag));
  assert.ok(eager.length <= 1, `${eager.length} pictures are eager; only the first screen should be`);
  assert.equal(lazy.length, images.length - eager.length, 'every other picture is lazy');
});
