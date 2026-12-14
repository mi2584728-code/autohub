import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * Idea 107: an empty state that offers to clear the filters in one tap.
 *
 * The reset button lives at the top of the filter form, which on a phone is a
 * scroll away from the message saying nothing matched. When the search carried
 * filters, the empty state carries its own way back to the whole showroom.
 */

test('an empty search offers one tap back to the whole showroom', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/cars?brand=NoSuchBrand')).text();

  assert.match(html, /No cars match these filters/, 'the message says what happened');
  const empty = /<div class="empty">([\s\S]*?)<\/div>/.exec(html);
  assert.ok(empty, 'there is an empty state');
  assert.match(empty[1], /<a class="btn btn-primary" href="\/cars">Clear the filters<\/a>/, 'with a one-tap way out');
});

test('the way out is Arabic on the Arabic page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/cars?brand=NoSuchBrand')).text();
  assert.match(html, /href="\/cars">امسح الفلاتر</, 'the button is Arabic');
  assert.ok(!html.includes('Clear the filters'), 'with no English left behind');
});

test('a showroom with nothing in it gets a different sentence, not a dead button', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // Sell the lot, so the unfiltered catalogue is empty and there is nothing to clear.
  app.db.prepare("DELETE FROM PurchaseRequest").run();
  app.db.prepare("DELETE FROM TestDrive").run();
  app.db.prepare('UPDATE Car SET Status = ?, HoldUntil = NULL, HoldCustomerID = NULL').run('Sold');

  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/cars')).text();
  assert.match(html, /Nothing in stock right now/, 'the message is about stock, not filters');
  assert.ok(!html.includes('Clear the filters'), 'and there is nothing to clear');
});
