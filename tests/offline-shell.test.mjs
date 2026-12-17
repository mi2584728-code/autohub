import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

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
