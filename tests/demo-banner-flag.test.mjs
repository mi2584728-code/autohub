import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';

/**
 * The demo banner is a claim about the data, so it is off unless the deployment
 * says it is a demo. A shop that forgets to set anything must get the honest
 * site, not a banner announcing fake prices.
 */

test('no banner unless the deployment is marked as a demo', async (t) => {
  const before = process.env.AUTOHUB_DEMO;
  delete process.env.AUTOHUB_DEMO;
  const app = await startApp();
  t.after(async () => {
    await app.close();
    if (before === undefined) delete process.env.AUTOHUB_DEMO;
    else process.env.AUTOHUB_DEMO = before;
  });
  const home = await (await fetch(`${app.base}/`)).text();
  assert.ok(!home.includes('demo-banner'), 'the public page carries no demo banner');
  assert.ok(!home.includes('every car, price and name here is sample data'), 'and no demo claim');

  process.env.AUTOHUB_DEMO = '1';
  const marked = await (await fetch(`${app.base}/`)).text();
  assert.ok(marked.includes('demo-banner'), 'with the flag on, the banner is there');
  assert.ok(marked.includes('/tour'), 'and offers the tour link that sits in it');
});
