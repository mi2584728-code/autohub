import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * Idea 88: the console tables work on a phone held sideways.
 *
 * A landscape phone is short rather than narrow, so the table is the part that
 * breaks: the header row scrolls away and two rows fill the screen. The rule
 * below keeps the headings visible and the padding small, and these tests hold
 * it in place - a media query is easy to delete by accident because nothing
 * fails when it goes.
 */

const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');

function block() {
  const match = /@media screen and \(orientation: landscape\) and \(max-height: 560px\) \{([\s\S]*?)\n\}/.exec(css);
  assert.ok(match, 'the landscape rule is missing');
  return match[1];
}

test('the landscape rule targets the console tables', () => {
  const rules = block();
  assert.match(rules, /table\.data th, table\.data td \{[^}]*padding/, 'the rows should tighten up');
  assert.match(rules, /thead th \{[^}]*position:\s*sticky/, 'the headings should stay visible while the rows scroll');
  assert.match(rules, /top:\s*0/, 'sticky to the top of the scrolling box');
});

test('the rule is a landscape one, not another phone-width rule', () => {
  const rules = block();
  assert.match(rules, /max-height/, 'a landscape phone is short, so the rule must key on height');
  assert.doesNotMatch(rules, /max-width:\s*900px/, 'this is not a narrow-screen rule');
});

test('the table wrapper is the thing that scrolls', () => {
  const rules = block();
  assert.match(rules, /\.table-wrap \{[^}]*overflow:\s*auto/, 'the wrapper must own the scroll for a sticky header to work');
  assert.match(rules, /\.table-wrap \{[^}]*max-height/, 'and it needs a height, or there is nothing to scroll inside');
});
