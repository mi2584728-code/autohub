import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * Idea 58: the one-page "what do I click?" sheet.
 *
 * A visitor who lands on a demo needs five clicks in order, not a README. The
 * sheet is checked for what actually matters: five steps, each linking to a
 * page that really answers, and a page that prints without the site's chrome.
 */

test('the tour is five steps, each one a real page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  const response = await browser.request('/tour');
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /<h1>Five minutes in Auto Hub<\/h1>/);
  const list = /<ol class="tour-steps">([\s\S]*?)<\/ol>/.exec(html);
  assert.ok(list, 'the steps must be an ordered list');
  const steps = list[1].match(/<li>/g) || [];
  assert.equal(steps.length, 5, 'five clicks, no more and no fewer');

  // Every link in the steps must lead somewhere a guest can land: a page, or
  // the sign-in the step names.
  const hrefs = [...list[1].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(hrefs.length, 5, 'one link per step');
  for (const href of hrefs) {
    const landed = await browser.request(href);
    assert.ok([200, 302, 303].includes(landed.status), `${href} answered ${landed.status}`);
  }

  // The demo accounts are on the sheet, or the sheet is not usable.
  assert.match(html, /customer@autohub\.eg/);
  assert.match(html, /karim@autohub\.eg/);

  // Printing: the chrome steps out of the way, the sheet stays.
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const print = /@media print \{[\s\S]*?\n\}/.exec(css);
  assert.ok(print, 'a print block must exist');
  assert.match(print[0], /\.topbar[^{]*\{[^}]*display: none/, 'the header must not print');
  assert.match(print[0], /\.footer[^{]*\{[^}]*display: none/, 'the footer must not print');
});

test('the tour is linked from the top of every page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  for (const page of ['/', '/cars', '/tour']) {
    const html = await (await browser.request(page)).text();
    const nav = /<nav class="nav"[^>]*>([\s\S]*?)<\/nav>/.exec(html);
    assert.ok(nav, `no menu on ${page}`);
    assert.match(nav[1], /href="\/tour"/, `the tour is not in the menu on ${page}`);
  }
});

test('the tour is fully Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2F');

  const html = await (await browser.request('/tour')).text();
  assert.match(html, /dir="rtl"/);
  assert.match(html, /خمس دقايق في أوتو هب/);
  assert.match(html, /خمس ضغطات/, 'the kicker must be Arabic');
  for (const english of ['Five minutes', 'Browse the catalogue', 'Open the catalogue', 'Sample data', 'Print this page', 'Sign in as the customer']) {
    assert.ok(!html.includes(english), `"${english}" was left in English`);
  }
});

test('a signed-in customer sees the same sheet', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const response = await session.request('/tour');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<ol class="tour-steps">/, 'the menu changes for a customer, the sheet does not');
});
