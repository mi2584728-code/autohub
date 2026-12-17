/**
 * 456: a branch map with pins.
 *
 * The positions come from the branch record, so the test checks the drawing
 * against those numbers rather than against a picture: every branch with a
 * position gets a pin, the pins are numbered in the legend's order, and a branch
 * with no position is named instead of being dropped silently.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { branchMap, BOUNDS } = require('../src/map.js');

test('456: a pin per branch that has a position, numbered in legend order', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fadmin%2Fbranches');

  const placed = app.db.prepare('SELECT COUNT(*) AS n FROM Branch WHERE Latitude IS NOT NULL AND Longitude IS NOT NULL').get().n;
  assert.ok(placed >= 2, 'the demo branches have positions');

  const html = await (await admin.request('/admin/branches')).text();
  const card = html.slice(html.indexOf('Where the branches are'), html.indexOf('Add a branch'));
  assert.ok(card.length > 0, 'the map card is on the page');
  const pins = [...card.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="10"><\/circle>\s*<text[^>]*>(\d+)<\/text>/g)];
  assert.equal(pins.length, placed, 'one pin per branch that has a position');
  assert.deepEqual(pins.map((pin) => pin[3]), pins.map((_, index) => String(index + 1)), 'the pins are numbered in order');
  assert.match(card, /<polygon class="map-land"/, 'the country is drawn');
  assert.match(card, /plain outline of Egypt rather than a road map/, 'and the page says what the drawing is');
});

test('456: a pin sits where its coordinates say, on the country, not off it', () => {
  const drawn = branchMap([
    { BranchID: 1, Name: 'North', Latitude: 31.2, Longitude: 29.9, Cars: 2 },
    { BranchID: 2, Name: 'South', Latitude: 24.0, Longitude: 33.0, Cars: 0 },
  ]);
  const [north, south] = drawn.pins;
  assert.ok(north.y < south.y, 'the northern branch is drawn higher up');
  assert.ok(north.x > 0 && north.x < 520, 'and inside the drawing');
  assert.ok(south.y > 0 && south.y < 470);
  assert.ok(BOUNDS.north > 31.2 && BOUNDS.south < 24, 'the window covers both');
});

test('456: a branch with no position is named, not silently dropped', () => {
  const drawn = branchMap([
    { BranchID: 1, Name: 'Known', Latitude: 30, Longitude: 31, Cars: 1 },
    { BranchID: 2, Name: 'Unknown', Latitude: null, Longitude: null, Cars: 1 },
  ]);
  assert.equal(drawn.pins.length, 1);
  assert.equal(drawn.missing.length, 1);
  assert.equal(drawn.missing[0].Name, 'Unknown');
});
