import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { startApp, client } from './helpers.mjs';

/**
 * The first test of the batch: a visitor who has never been here.
 *
 * A page that is blank for a new browser while working for the developer's own
 * browser is the worst kind of defect - the tests pass, the demo looks broken,
 * and only the person seeing it for the first time knows. Every request below
 * carries no cookie and no stored state.
 */

const PAGES = [
  ['/', 'cars'],
  ['/cars', 'cars'],
  ['/cars/3', 'cars/3'],
  ['/login', 'form'],
  ['/register', 'form'],
];

test('a visitor with no cookies and no stored state gets a drawn page, not a blank one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = client(app.base);

  for (const [path, marker] of PAGES) {
    const response = await visitor.request(path);
    assert.ok([200, 301, 302].includes(response.status), `${path} answers (${response.status})`);
    if (response.status !== 200) continue;
    const html = await response.text();
    assert.ok(html.length > 2000, `${path} returns a whole page`);
    assert.ok(html.includes('<body'), `${path} has a body`);
    assert.ok(!/Cannot access|is not defined|ReferenceError/i.test(html), `${path} shows no script error`);
    assert.ok(html.toLowerCase().includes(marker), `${path} renders its content`);
  }
});

test('the scripts the page loads are valid JavaScript', async () => {
  const app = await startApp();
  const visitor = client(app.base);
  const home = await (await visitor.request('/')).text();
  const sources = [...home.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sources.length, 'the page loads at least one script');
  for (const src of sources) {
    const response = await visitor.request(src);
    assert.equal(response.status, 200, `${src} is served`);
    const code = await response.text();
    assert.doesNotThrow(() => new vm.Script(code, { filename: src }), `${src} parses`);
  }
  await app.close();
});
