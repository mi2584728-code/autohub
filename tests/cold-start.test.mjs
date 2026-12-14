import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 61: a note that appears only while the server is waking.
 *
 * A free host puts the app to sleep and the first request waits for the machine
 * to come back. Saying so once, on the pages that land inside that window, is
 * honest; saying it always would be noise. The window is measured from boot, so
 * the note is gone by the time anyone is really using the site.
 */

const note = /<div class="cold-start"[^>]*>([\s\S]*?)<\/div>/;

test('a page that lands while the app is still waking says so', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  const html = await (await browser.request('/cars')).text();
  const found = note.exec(html);
  assert.ok(found, 'the waking note must be there right after boot');
  assert.match(found[1], /just woke up/, 'the note must say what happened');
});

test('the note is gone once the app has been awake a while', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2F');

  // Two minutes of uptime: the app is warm, so nothing on the page mentions it.
  app.instance.startedAt = Date.now() - 2 * 60 * 1000;
  for (const page of ['/', '/cars', '/tour', '/this-page-does-not-exist']) {
    const html = await (await browser.request(page)).text();
    assert.equal(note.test(html), false, `${page} still carries the waking note`);
  }
});

test('the staff console carries it too, and it is Arabic on the Arabic site', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const staff = await (await session.request('/staff')).text();
  assert.ok(note.test(staff), 'the console must say it as well');

  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=%2F');
  const arabic = await (await browser.request('/cars')).text();
  const found = note.exec(arabic);
  assert.ok(found, 'no note on the Arabic page');
  assert.match(found[1], /السيرفر كان لسه صاحي/, 'the note must be Arabic');
  assert.ok(!found[1].includes('just woke up'), 'no English left in the Arabic note');
});
