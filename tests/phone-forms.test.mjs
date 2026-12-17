import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 395: a form a thumb can fill.
 *
 * The forms fold to one column on a phone already. What they kept from the
 * desktop was the height of their controls, and a control shorter than 44px is
 * a miss waiting to happen under a thumb.
 */

const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');

test('on a phone the controls a person taps are a thumb high', () => {
  const block = /@media screen and \(max-width: 720px\) \{\s*\.btn:not\(\.btn-sm\), \.field \.input, \.field select, \.field textarea \{ min-height: 44px; \}/.exec(css);
  assert.ok(block, 'the thumb-height rule is missing');
  assert.match(css, /\.nav a \{ min-height: 44px;/, 'the menu links are a thumb high too');
});

test('a small button inside a table row keeps its size', () => {
  const block = /@media screen and \(max-width: 720px\) \{\s*\.btn:not\(\.btn-sm\)[\s\S]*?\n\}/.exec(css)[0];
  assert.match(block, /:not\(\.btn-sm\)/, 'the small button is left out of the rule');
});

test('the forms are one column on a phone', () => {
  assert.match(css, /\.form-grid, \.field-row, \.doc-two, \.doc-signatures \{ grid-template-columns: 1fr; \}/, 'two fields side by side on a phone leaves neither of them wide enough');
});
