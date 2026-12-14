import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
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

test('a car card shows no colour next to a photograph, and the first cards load straight away', async (t) => {
  // The colour and the photograph were assigned independently, so the line under
  // the picture could say "Obsidian Black" under a white car. Measured on the
  // first six cards, a per-photo classifier got four of six right; a colour that
  // is wrong one time in three is worse than no colour, so the card carries the
  // year and the branch instead. The field itself stays in the database: staff
  // edit it, and the catalogue filters on it.
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/cars')).text();

  const card = /<div class="car-card-body">[\s\S]*?<\/div>\s*<\/article>/.exec(html);
  assert.ok(card, 'the page carries a card');
  assert.ok(!/ · [A-Z][a-z]+ · /.test(card[0]), 'no colour between the year and the branch');

  const cards = [...html.matchAll(/<article class="car-card">[\s\S]*?<\/article>/g)].map((m) => m[0]);
  const eager = cards.filter((c) => /loading="eager"/.test(c));
  const lazy = cards.filter((c) => /loading="lazy"/.test(c));
  // Idea 62: on a phone one card is on screen, so one picture is worth fetching
  // before the scroll; the other three would have been downloaded blind.
  assert.equal(eager.length, 1, 'only the picture on screen loads at once');
  assert.ok(lazy.length >= 1, 'the rest wait for the scroll');
  assert.ok(/width="800" height="600"/.test(cards[0]), 'the picture reserves the space it really needs');
});

test('every control is at least 40px tall, at every width', async () => {
  // Measured on the live site: 65 of 79 controls on /cars were 29-39px tall,
  // because the 40px rule lived inside the phone media query.
  const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
  const rule = /\.btn, \.menu-btn, \.pref-btn, \.btn-link, \.side-link, \.ah-chip, \.flash-action, \.page-btn,[\s\S]{0,200}?min-height: 40px/;
  const found = rule.exec(css);
  assert.ok(found, 'the 40px rule is in the stylesheet');
  const before = css.slice(0, found.index);
  const depth = (before.match(/\{/g) || []).length - (before.match(/\}/g) || []).length;
  assert.equal(depth, 0, 'and it is not nested inside a media query');
});
