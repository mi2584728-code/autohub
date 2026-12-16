import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 285: one colour palette, documented in the CSS.
 *
 * The palette lives in :root. This holds two things: every token there is named
 * in the comment above it, so nobody has to guess what --purple-soft is for, and
 * the number of colours written straight into rules can only fall.
 */

const sheet = () => fs.readFileSync(`${root}/public/styles.css`, 'utf8');

function rootBlock(css) {
  const start = css.indexOf(':root {');
  assert.ok(start >= 0, 'the palette block exists');
  return { block: css.slice(start, css.indexOf('}', start)), rest: css.slice(css.indexOf('}', start)) };
}

test('every palette token is documented above it', () => {
  const css = sheet();
  const { block } = rootBlock(css);
  const tokens = [...block.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(tokens.length >= 20, 'the palette has its tokens');
  const before = css.slice(0, css.indexOf(':root {'));
  const comment = before.slice(before.lastIndexOf('/*'));
  for (const token of tokens) {
    assert.ok(comment.includes(token), `${token} is named in the comment above the palette`);
  }
});

test('no new colours are written straight into rules', () => {
  const css = sheet();
  const { rest } = rootBlock(css);
  const hardcoded = (rest.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length;
  // The count when this test was written. It may fall, never rise: folding one
  // of these into a token is the work, and a new literal is the regression.
  assert.ok(hardcoded <= 248, `colours written outside the palette: ${hardcoded}, was 248 - use a token`);
});
