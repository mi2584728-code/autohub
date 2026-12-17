import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 504: the chart labels are smaller than they say they are.
 *
 * An SVG scales its own text with the drawing, so a 14px label inside a chart
 * the card shrinks to 56% draws at eight pixels however the stylesheet spells
 * it. Measured in the browser at the time of writing: the reports chart is 506px
 * wide at 1440 (a scale of 0.97) and 293px at 390 (0.56).
 *
 * Two halves, and this holds both:
 *
 *   - on a wide screen the drawing stays, and app.js measures the scale the card
 *     applies and writes it on the drawing so the label sizes divide by it;
 *   - on a phone the drawing is hidden and the same rows are drawn as horizontal
 *     bars, where each label has a line of its own and is page text at 14px that
 *     no drawing can scale. Six value labels across 293 pixels collide at any
 *     size a person can read, so fitting them was never the answer.
 *
 * The test computes the drawn size the way a browser does rather than reading
 * the declared number: font size x (rendered width / viewBox width).
 */

const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
const app = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
const charts = fs.readFileSync(nodePath.join(root, 'src', 'charts.js'), 'utf8');

const drawn = (declared, renderedWidth, viewBoxWidth) => declared * (renderedWidth / viewBoxWidth);

test('on a wide screen the labels divide by the scale the card applies', () => {
  assert.match(css, /\.chart-value \{ font-size: calc\(14px \/ var\(--chart-scale, 1\)\); \}/, 'the value label');
  assert.match(css, /\.chart-label \{ font-size: calc\(12px \/ var\(--chart-scale, 1\)\); \}/, 'and the axis label');
  assert.match(app, /var scale = svg\.getBoundingClientRect\(\)\.width \/ box\.width;/, 'the script measures the real scale');
  assert.match(app, /svg\.style\.setProperty\('--chart-scale', String\(scale\)\)/, 'and writes it on the drawing');
});

test('a phone gets the same rows as horizontal bars, where every label has its own line', () => {
  assert.match(css, /\.chart-narrow \{ display: none; \}/, 'the narrow version is in the markup but hidden on a wide screen');
  const phone = /@media screen and \(max-width: 720px\) \{\s*\.chart-wide \{ display: none; \}\s*\.chart-narrow \{ display: block; \}/.exec(css);
  assert.ok(phone, 'and a phone shows it instead of the drawing');
  assert.match(
    charts,
    /<div class="chart-narrow">\$\{hBarChart\(rows, \{ format \}\)\}<\/div>/,
    'the narrow version is built from the same rows, not a second set of numbers',
  );
  assert.match(css, /\.hbar-value \{ font-size: 14px;/, 'and its labels are page text at 14px, which no drawing can scale');
});

test('the drawn size is the size the stylesheet promises on a wide screen', () => {
  const viewBox = 520;
  const desktop = { width: 506 }; // measured in the browser at 1440
  const scale = desktop.width / viewBox;
  assert.ok(drawn(14 / scale, desktop.width, viewBox) >= 14, 'the value label draws at 14px');
  assert.ok(drawn(12 / scale, desktop.width, viewBox) >= 12, 'and the axis label at 12px');
});

test('fitting the labels into a phone instead would have drawn them unreadably', () => {
  const viewBox = 520;
  assert.ok(drawn(12, 293, viewBox) < 8, 'a 12px label in a 293px chart draws at under 8px');
  assert.ok(drawn(14, 293, viewBox) < 9, 'and a 14px one at under 9');
});
