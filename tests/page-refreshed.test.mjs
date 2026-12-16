import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, client, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 306: the page says when its figures were read.
 *
 * The console is rendered on the server, so every number on it is exactly as
 * old as the page. A sales employee looking at yesterday's tab should be able
 * to see that without guessing.
 */

const line = (html) => /<p class="page-refreshed[^"]*">([\s\S]*?)<\/p>/.exec(html);

test('every console page says when its data was read', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  for (const page of ['/staff', '/staff/reports', '/staff/cars', '/staff/activity']) {
    const found = line(await (await admin.request(page)).text());
    assert.ok(found, `${page} carries the line`);
    assert.match(found[1], /Data as of/, 'it says what it is');
    assert.match(found[1], /\d{1,2}:\d{2}/, 'and gives the time it was read');
  }
});

test('the shopper catalogue does not claim a refresh time it cannot know', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/cars')).text();
  assert.ok(!line(html), 'the public catalogue carries no such line');
});
