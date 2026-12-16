import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 284: one spacing scale.
 *
 * Space is counted in steps of two, with 1px allowed for a hairline and a
 * negative even value for a nudge. The odd numbers are the ones typed to make a
 * single page look right; they may be folded into the even step beside them, and
 * no new one may be added.
 */

const sheet = () => fs.readFileSync(`${root}/public/styles.css`, 'utf8');

function spacingValues(css) {
  const values = [];
  const declarations = /(?:margin|padding|gap|row-gap|column-gap)(?:-[a-z]+)?\s*:\s*([^;}]+)/g;
  let match;
  while ((match = declarations.exec(css)) !== null) {
    for (const number of match[1].matchAll(/(-?\d+(?:\.\d+)?)px/g)) values.push(Number(number[1]));
  }
  return values;
}

test('the scale is written down where the spacing lives', () => {
  const css = sheet();
  const comment = css.slice(0, css.indexOf(':root {'));
  assert.match(comment, /The spacing scale \(284\)/, 'the scale is documented');
  assert.match(comment, /steps of two/, 'and says what the step is');
  assert.match(comment, /tests\/spacing\.test\.mjs/, 'and points at the test that holds it');
});

test('no new odd spacing is typed in', () => {
  const values = spacingValues(sheet());
  assert.ok(values.length > 300, 'the stylesheet has spacing to count');
  const odd = values.filter((value) => Math.abs(value) % 2 === 1 && Math.abs(value) !== 1);
  // 34 when the scale was written down. It may fall, never rise.
  assert.ok(odd.length <= 34, `odd spacing values: ${odd.length}, was 34 - use the even step beside it`);
});
