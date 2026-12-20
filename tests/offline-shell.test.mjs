import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root, startApp, client, useEnglish } from './helpers.mjs';

/**
 * 388: the app opens offline after one visit.
 *
 * The service worker installs by caching the shell, so what matters is that the
 * shell list is complete and that a navigation which fails falls back to it. This
 * reads the worker: every file it promises is one the app serves, and the offline
 * page is in the list and is the fallback.
 */
const worker = () => fs.readFileSync(`${root}/public/sw.js`, 'utf8');

test('the worker precaches the shell, and every file in it exists', () => {
  const sw = worker();
  const shell = /const SHELL = \[([\s\S]*?)\];/.exec(sw);
  assert.ok(shell, 'the worker keeps a shell list');
  const paths = [...shell[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(paths.length >= 6, `the shell has its files (found ${paths.length})`);
  assert.ok(paths.includes('/offline'), 'the offline page is part of it');
  /* /offline is a route the app renders, and /assets/... is a route that serves
     the file beside public/ with a version in the address; the rest are files. */
  const onDisk = (path) => {
    if (path === '/offline') return null;
    const name = path.replace(/^\/assets\//, '');
    return `${root}/public/${name}`;
  };
  for (const path of paths) {
    const file = onDisk(path);
    if (!file) continue;
    assert.ok(fs.existsSync(file), `${path} exists at ${file}`);
  }
});

test('a navigation that fails falls back to the offline page', () => {
  const sw = worker();
  assert.match(sw, /request\.mode === 'navigate'/, 'pages are handled');
  assert.match(sw, /caches\.match\('\/offline'\)/, 'and fall back to the offline page');
  assert.match(sw, /if \(url\.pathname\.startsWith\('\/api\/'\)\) return;/, 'the API is left alone');
});

test('the shell is served with a cacheable header', () => {
  const app = fs.readFileSync(`${root}/src/app.js`, 'utf8');
  assert.match(app, /max-age/, 'the static files carry a cache header');
});

test('the offline page is a page, not a wall of text', async (t) => {
  // The route was written with its tags missing, so the phone that lost its
  // connection got six lines of bare text: no document, no heading, no button
  // and nothing to look at. The words were all in the dictionary, which is how
  // the Arabic copy worked the moment the markup came back.
  const app = await startApp();
  t.after(() => app.close());
  const visitor = client(app.base);

  const response = await visitor.request('/offline');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /^<!doctype html>/i, 'it is a document');
  assert.match(html, /<html lang="ar"/, 'and a new visitor gets the Arabic one');
  assert.match(html, /<title>[^<]+<\/title>/, 'with a title');
  assert.match(html, /<h1[^>]*>[^<]+<\/h1>/, 'and a heading');
  assert.match(html, /<a href="\/"[^>]*>[^<]+<\/a>/, 'and a way back to the showroom');
  assert.match(html, /style=/, 'the styles are in the page, because the phone is offline');
  assert.match(html, /مفيش اتصال/, 'and it says so in Arabic');
});

test('the offline page speaks the language the visitor chose', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = await useEnglish(client(app.base));
  const html = await (await visitor.request('/offline')).text();
  assert.match(html, /<html lang="en" dir="ltr"/, 'the page says which way it reads');
  assert.match(html, /<h1[^>]*>No connection<\/h1>/, 'and the heading is English');
  assert.match(html, />Try again</, 'with the way back in English');
});
