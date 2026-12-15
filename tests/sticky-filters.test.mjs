import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, useEnglish, root } from './helpers.mjs';

/**
 * Idea 108: sticky filters on wide screens.
 *
 * The filter panel follows the reader down the catalogue, and it is taller than
 * a short window - so it has to scroll inside itself. Without that the Apply
 * button ends up below the fold and the filters cannot be applied at all.
 */

const css = () => fs.readFileSync(`${root}/public/styles.css`, 'utf8');

test('the panel sticks, and stops being taller than the window', () => {
  const sheet = css();
  const rule = /\.filters\s*\{[^}]*\}/.exec(sheet);
  assert.ok(rule, 'the filters panel has a rule');
  assert.match(rule[0], /position:\s*sticky/, 'it sticks');
  assert.match(rule[0], /top:\s*88px/, 'below the header');
  assert.match(rule[0], /max-height:\s*calc\(100vh - 104px\)/, 'and never taller than the window');
  assert.match(rule[0], /overflow-y:\s*auto/, 'so its own fields scroll');
});

test('a phone drops the sticky panel back into the page', () => {
  const sheet = css();
  const narrow = /@media[^{]*max-width:[^{]*\{[\s\S]*?\.filters\s*\{\s*position:\s*static/.test(sheet);
  assert.ok(narrow, 'the narrow layout sets it back to static');
});

test('on a phone the collapse caret sits beside the word, not alone at the far end', () => {
  // The heading spanned the whole width, so its caret was pushed to the far end
  // and read as a stray mark above the breadcrumb with nothing to belong to.
  // The heading is now the control: caret next to the word, drawn as a bar.
  const sheet = css();
  const rule = /\.filters\.js \.filters-title\s*\{([^}]*)\}/.exec(sheet);
  assert.ok(rule, 'the phone heading has its own rule');
  assert.match(rule[1], /gap:\s*8px/, 'the caret keeps its distance from the word');
  assert.doesNotMatch(rule[1], /space-between/, 'nothing pushes the caret to the far edge');
  assert.match(rule[1], /border:\s*1px solid var\(--line\)/, 'and the heading looks like the control it is');
  assert.match(rule[1], /cursor:\s*pointer/, 'with a pointer, since it opens the panel');
});

test('the catalogue still renders the filter form with its Apply button', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/cars')).text();
  assert.match(html, /<form class="filters"/, 'the form is there');
  assert.match(html, /class="filters-actions"/, 'with its actions');
  assert.match(html, /Apply filters/, 'and a way to apply them');
});
