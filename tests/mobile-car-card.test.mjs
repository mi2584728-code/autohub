import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 392: three car cards on a phone screen.
 *
 * The card was drawn for a three-across grid, with the picture on top of the
 * words. On a phone that made one card 398px tall, so a screen held one car.
 * The phone rule below turns the card on its side: the picture takes a fixed
 * width at the start of the row and the words fill the rest, which brings the
 * card to 177px and three of them onto a screen.
 */

const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');

function phoneBlock() {
  const match = /@media screen and \(max-width: 720px\) \{\s*\.car-grid \{ gap: 12px; \}[\s\S]*?\n\}/.exec(css);
  assert.ok(match, 'the phone car card rule is missing');
  return match[0];
}

test('on a phone the card is a row, with the picture at a fixed width', () => {
  const rules = phoneBlock();
  assert.match(rules, /\.car-card \{ flex-direction: row;/, 'the card turns on its side');
  assert.match(rules, /\.car-card-media \{ flex: 0 0 128px; \}/, 'the picture takes a fixed width');
  assert.match(rules, /\.car-art \{ height: 100%; aspect-ratio: auto; \}/, 'and fills the row height instead of setting it');
});

test('the picture comes first in the markup, so an Arabic card puts it on the right', () => {
  const ui = fs.readFileSync(nodePath.join(root, 'src', 'ui.js'), 'utf8');
  const card = /<article class="car-card">([\s\S]*?)<div class="car-card-body">/.exec(ui);
  assert.ok(card, 'the card markup is where the rule expects it');
  assert.ok(card[1].includes('car-card-media'), 'the picture is the first child, so the row direction decides its side');
});

test('nothing the card carries is dropped on a phone', () => {
  const rules = phoneBlock();
  assert.match(rules, /\.car-card-notes \{[^}]*text-overflow: ellipsis/, 'the notes stay on one line instead of being hidden');
  // 503 changed this one: the age chip was kept on one line by dropping to 11px,
  // and a count a person reads cannot go below the 14px floor. It keeps its size
  // and wraps to two lines instead - still on the picture, still nothing hidden.
  assert.match(rules, /\.car-card-age \{[^}]*font-size: 14px/, 'the age chip keeps its figure at the floor');
  assert.doesNotMatch(rules, /\.car-card-age \{[^}]*text-overflow: ellipsis/, 'and it wraps rather than cutting the count off');
  assert.doesNotMatch(rules, /display: none/, 'the phone rule hides nothing');
});

test('the rule is a phone rule, not a rule for every screen', () => {
  const wide = /\.car-card \{ flex-direction: row/.test(css.slice(0, css.indexOf('@media screen and (max-width: 720px) {\n  .car-grid { gap: 12px;')));
  assert.equal(wide, false, 'a wide screen keeps the picture on top');
});
