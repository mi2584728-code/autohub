import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client } from './helpers.mjs';

/**
 * Idea 56: an error page in the site's own style.
 *
 * A dead link used to land on a box on an empty screen: no logo, no menu, no
 * way to search the showroom, and no Arabic. The page is now built on the same
 * shell as every other page, so a visitor who hits it can still find a car.
 */

const require = createRequire(import.meta.url);

test('a missing page keeps the site around it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  // The demo opens in Arabic; this test is about the English wording.
  await browser.request('/language?lang=en&next=%2F');

  const response = await browser.request('/this-page-does-not-exist');
  assert.equal(response.status, 404);
  const html = await response.text();

  // The shell: header, menu, footer, the stylesheet the site actually uses.
  assert.match(html, /<header class="topbar">/, 'the header must be there');
  assert.match(html, /<nav class="nav"/, 'the menu must be there');
  assert.match(html, /<footer class="footer">/, 'the footer must be there');
  assert.match(html, /\/assets\/styles\.css/, 'the design system must load');

  // The message: structure, not a wall of words.
  assert.match(html, /<p class="error-code">404<\/p>/);
  assert.match(html, /<h1>Page not found<\/h1>/);

  // A way forward: search the showroom, or step back into the site.
  assert.match(html, /<form class="error-search" method="get" action="\/cars"/, 'a search box must lead to the catalogue');
  assert.match(html, /name="q"/, 'the search box must use the catalogue parameter');
  assert.match(html, /href="\/cars"/, 'a link to the catalogue must be there');
  assert.match(html, /<code>\/this-page-does-not-exist<\/code>/, 'the page must say which address was asked for');

  // And it must not spill the machinery.
  assert.doesNotMatch(html, /stack trace|at Object\.|node_modules/i, 'no internals on a public page');
});

test('the error page is fully Arabic, shell and all', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2F');

  const response = await browser.request('/this-page-does-not-exist');
  assert.equal(response.status, 404);
  const html = await response.text();

  assert.match(html, /dir="rtl"/, 'the Arabic page must be right to left');
  assert.match(html, /الصفحة غير موجودة/, 'the heading must be Arabic');
  assert.match(html, /ابحث في المعرض/, 'the search label must be Arabic');
  assert.match(html, /تصفح السيارات/, 'the catalogue link must be Arabic');

  // Nothing of the error block may stay English.
  for (const english of ['Page not found', 'Search the showroom', 'Search cars', 'Back to Auto Hub', 'You asked for', 'Try this page again']) {
    assert.ok(!html.includes(english), `"${english}" was left in English on the Arabic page`);
  }
});

test('a crash says so in the site style without the stack trace', async () => {
  const ui = require('../src/ui');
  const ctx = {
    user: null,
    path: '/cars/7',
    csrf: 'token',
    session: { lang: 'en', theme: 'dark' },
    req: { method: 'GET' },
    takeFlash: () => null,
  };

  const html = ui.serverErrorPage(ctx);
  assert.match(html, /<p class="error-code">500<\/p>/);
  assert.match(html, /<h1>Something went wrong<\/h1>/);
  assert.match(html, /data-theme="dark"/, 'the reader keeps their own theme');
  assert.match(html, /href="\/cars\/7"/, 'the same page can be tried again');
  assert.doesNotMatch(html, /Error:|stack|node_modules/, 'no internals');
});

test('a shared link card is Arabic too, not half English', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2F');

  const html = await (await browser.request('/this-page-does-not-exist')).text();
  const card = /<meta property="og:title" content="([^"]*)"/.exec(html);
  assert.ok(card, 'the card title must exist');
  assert.match(card[1], /أوتو هب/, `the card title stayed English: ${card[1]}`);
  const description = /<meta property="og:description" content="([^"]*)"/.exec(html);
  assert.ok(description && !/[A-Za-z]{4,}/.test(description[1].replace(/Auto Hub/g, '')), `the card description stayed English: ${description && description[1]}`);
});

test('the breadcrumb script leaves an error page alone', async () => {
  // The trail is built in the browser from the address. On a dead address it
  // spelled the slug out ("this page does not exist") under an Arabic page.
  const script = (await import('node:fs')).readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const block = script.slice(script.indexOf('292: a breadcrumb built from the path'), script.indexOf('309: the audit'));
  assert.ok(block.length > 200, 'the breadcrumb block must still be there');
  assert.match(block, /querySelector\('\.error-page'\)/, 'an error page must skip the trail');
  assert.match(block, /var label = PAGES\[p\]/, 'a known page must use its own name');
  assert.doesNotMatch(block, /PAGES\[p\] \|\| p/, 'the slug must not win over the page name');
});

test('the catalogue scripts keep off the error page', async () => {
  // The error page has a search box named "q" like the catalogue, so the filter
  // row and the "newest first" chip were being built on top of it.
  const script = (await import('node:fs')).readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const line = /var qInput = [^\n]*/.exec(script);
  assert.ok(line, 'the catalogue search input lookup must exist');
  assert.match(line[0], /querySelector\('\.error-page'\) \? null/, 'the catalogue scripts must skip an error page');
});

test('a page that throws answers 500 and leaves the server running', async (t) => {
  // The catch in the request handler used to read a const declared inside the
  // try, so the first exception in any page crashed the process instead of
  // showing the error page: one broken report would take the showroom down.
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  // A route that throws, added for this test only, exactly as a broken handler
  // would.
  app.instance.get('/this-page-throws', () => {
    throw new Error('boom');
  });

  const response = await browser.request('/this-page-throws');
  assert.equal(response.status, 500, 'the visitor gets the error page');
  const html = await response.text();
  assert.match(html, /<header class="topbar">/, 'the error page still wears the site');

  // 497: a page that crashed leaves a person someone to call. The number is a
  // branch's own phone from the database, dialable, not a dead end.
  const tel = html.match(/href="tel:([0-9+]+)">[^<]*<bdi dir="ltr">([^<]+)<\/bdi>/);
  assert.ok(tel, 'a crash must offer a phone number to call, isolated left to right so the plus cannot jump to the end of the run');
  assert.ok(tel[1].length >= 8, `the number must be dialable: ${tel && tel[1]}`);
  assert.match(html, /If it keeps happening, call the showroom:/, 'the line must say what the number is for');
  // A missing page is not a crash, so it does not ask anyone to phone.
  const missing = await (await browser.request('/no-such-page')).text();
  assert.doesNotMatch(missing, /href="tel:/, 'a dead link must not ask the visitor to phone');

  // The next request is answered normally: the server did not go down.
  const after = await browser.request('/cars');
  assert.equal(after.status, 200, 'the server keeps serving');
});
