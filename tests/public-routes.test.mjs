import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, root } from './helpers.mjs';

/**
 * 349 and 350: every route needs a login unless it is public on purpose, and
 * the public ones are written down.
 *
 * The router knows all 235 routes, so this asks it rather than a list somebody
 * remembered to update: each GET route is requested with no session, and it has
 * to answer either as a page anyone may read or as a refusal. A route that
 * quietly becomes readable without a login, or a new public page nobody meant to
 * expose, fails here. The README names the public ones so a reviewer can see
 * them without reading the code.
 */

const PUBLIC = [
  '/',
  '/s/:token',
  '/cars',
  '/cars/:id',
  '/cars/:id/instalments',
  '/cars/:id/spec-sheet',
  '/cars/:id/sticker',
  '/cars/:id/qr.svg',
  '/car-art/:file',
  '/car-art/:id/:view',
  '/offline',
  '/tour',
  '/login',
  '/guest',
  '/register',
  '/notify-me',
  '/import-request',
  '/trade-in',
  '/finance',
  '/chat',
  '/branches',
  '/b/:slug',
  '/b/:slug/cars',
  '/models/:brand/:model',
  '/sitemap.xml',
  '/robots.txt',
  '/health',
  '/app',
  '/api',
  '/api/cars',
  '/api/cars/:id',
  '/api/branches',
];

test('a page without a login is either public on purpose or refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const shop = client(app.base);
  const routes = (app.instance || app.app).routes.filter((route) => route.method === 'GET');
  assert.ok(routes.length > 100, `the router lists its routes (found ${routes.length})`);

  const leaked = [];
  for (const route of routes) {
    const isPublic = PUBLIC.includes(route.pattern);
    const path = route.pattern.replace(/:[a-zA-Z]+/g, '1');
    const response = await shop.request(path);
    const status = response.status;
    if (isPublic) {
      if (status !== 200 && status !== 404) leaked.push(`${route.pattern} is listed public but answered ${status}`);
      continue;
    }
    const refused = status === 303 || status === 302 || status === 401 || status === 403;
    if (!refused) leaked.push(`${route.pattern} answered ${status} without a login`);
  }
  assert.deepEqual(leaked, [], leaked.join('; '));
});

test('the showroom tools page is reachable from the navigation, and answers', async (t) => {
  /* The tools page is a plain file in public/, so it is not in the router's list
     and nothing caught the fact that no page linked it: it existed and could only
     be reached by typing the address. */
  const app = await startApp();
  t.after(() => app.close());
  const shop = client(app.base);
  for (const path of ['/', '/cars', '/branches']) {
    const html = await (await shop.request(path)).text();
    assert.ok(html.includes('href="/tools.html"'), `${path} links to the tools page`);
  }
  const page = await shop.request('/tools.html');
  assert.equal(page.status, 200, 'the tools page answers without a login');
  const body = await page.text();
  assert.ok(body.includes('أدوات المعرض'), 'and it is the tools page');
  assert.ok(body.includes('href="/"'), 'and it carries a way back to the showroom');
  /* Served as application/octet-stream the browser downloads the file instead of
     showing it, which is how a page can answer 200 and still be unusable. */
  assert.match(String(page.headers.get('content-type')), /^text\/html/, 'and it is served as a page, not as a download');
  for (const asset of ['/assets/tools.js', '/assets/styles.css']) {
    const res = await shop.request(asset);
    assert.equal(res.status, 200, `${asset} answers, so the page is not bare`);
  }
});

test('the README names the public routes', () => {
  const readme = fs.readFileSync(`${root}/README.md`, 'utf8');
  const start = readme.indexOf('### What is public');
  assert.ok(start > 0, 'the README has a section saying what is public');
  const block = readme.slice(start, readme.indexOf('##', start + 4));
  for (const path of ['/cars', '/branches', '/tour', '/health', '/api/cars']) {
    assert.ok(block.includes(path), `the README names ${path} as public`);
  }
});
