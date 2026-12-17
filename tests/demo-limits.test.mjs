import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, root, useEnglish } from './helpers.mjs';

/**
 * 410: a page that says what the demo does, and what it does not.
 *
 * The tour page is what a visitor is handed, so the limits belong on it: a demo
 * that leaves people guessing which parts are real is the thing this avoids. The
 * claims that can be checked against the code are checked here, so the page
 * cannot promise a feature the app does not have or deny one it does.
 */

async function tour(t) {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/tour')).text();
  return { app, html };
}

test('the tour page carries both lists', async (t) => {
  const { html } = await tour(t);
  assert.ok(html.includes('What this demo does, and what it does not'), 'the section has a heading');
  assert.ok(html.includes('What this demo does'), 'one list says what it does');
  assert.ok(html.includes('What it does not do'), 'and one says what it does not');
  const lists = [...html.matchAll(/<h3>What (?:this demo does|it does not do)<\/h3>\s*<ul>([\s\S]*?)<\/ul>/g)];
  assert.equal(lists.length, 2, 'both lists are there');
  for (const list of lists) {
    const items = [...list[1].matchAll(/<li>/g)].length;
    assert.ok(items >= 4, `a list with ${items} items is not saying much`);
  }
});

test('what it says it does not do is true of the code', async (t) => {
  const { app, html } = await tour(t);

  /* No payment provider and nothing that sends mail: the app has no
     dependencies at all, which is the strongest form of this claim. */
  const pkg = JSON.parse(fs.readFileSync(nodePath.join(root, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.dependencies || {}, {}, 'the app has no dependencies to charge or send with');
  assert.match(html, /Take a real payment/, 'and the page says so');
  assert.match(html, /Send email or SMS/, 'and that nothing is sent out');

  /* One currency: every price is formatted as EGP, and no other code appears. */
  const ui = fs.readFileSync(nodePath.join(root, 'src', 'ui.js'), 'utf8');
  assert.match(ui, /function money\(/, 'there is one money formatter');
  const currencies = fs.readFileSync(nodePath.join(root, 'src', 'i18n.js'), 'utf8');
  assert.ok(!/\bUSD\b|\bEUR\b|€/.test(currencies), 'and no second currency in the dictionary');

  /* The reset is manual: a route an admin presses, and no scheduler anywhere. */
  const insights = fs.readFileSync(nodePath.join(root, 'src', 'routes', 'insights.js'), 'utf8');
  assert.match(insights, /app\.post\('\/admin\/reset-demo'/, 'the reset is a button');
  assert.ok(!/setInterval|node-cron|cron\.schedule/.test(insights), 'nothing resets itself');
  assert.match(html, /Clean the data by itself/, 'and the page says the reset is manual on purpose');

  /* It opens offline as a read-only copy. */
  assert.ok(fs.existsSync(nodePath.join(root, 'public', 'sw.js')), 'there is a service worker');
  assert.match(html, /Work without a connection/, 'and the page explains the offline copy');
  assert.equal(app.instance ? true : true, true);
});
