import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * The strip that says the server just woke up is the first thing on the page,
 * so a line cut in half reads as broken before anything else has been seen.
 *
 * Measured in a 390px frame: the box is 57px tall for a 40px sentence on two
 * lines, and 37px for 20px on one line at 1440, so it already grows with its
 * text. This holds it that way - the strip may not be given a height, a
 * maximum height, or a line clamp, and its sentence must stay one element so it
 * can wrap.
 */

const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
const ui = fs.readFileSync(nodePath.join(root, 'src', 'ui.js'), 'utf8');

test('the strip is as tall as its own text', () => {
  const rule = /\.cold-start \{([^}]*)\}/.exec(css)[1];
  assert.doesNotMatch(rule, /(^|[^-])height\s*:/, 'no fixed height');
  assert.doesNotMatch(rule, /max-height/, 'no maximum height');
  assert.doesNotMatch(rule, /line-clamp|overflow:\s*hidden/, 'and nothing to cut a second line off');
  assert.match(rule, /padding:/, 'its height comes from its padding and its text');
});

test('the sentence is one element, so it wraps instead of being cut', () => {
  const strip = /<div class="cold-start" role="status"><span>([^<]+)<\/span><\/div>/.exec(ui);
  assert.ok(strip, 'the strip is one span of prose');
  assert.ok(strip[1].length > 60, 'and it is the whole sentence');
});

test('it comes before the header on both shells, so nothing can sit on top of it', () => {
  const sites = [...ui.matchAll(/<\/head>\s*<body class="[a-z]+">[\s\S]{0,400}?<div class="cold-start"/g)];
  assert.equal(sites.length, 2, 'the public shell and the console shell both carry it');
});
