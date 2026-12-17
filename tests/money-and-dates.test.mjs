import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';

/**
 * 343, 344, 345: one date format and one currency format, from the helpers.
 *
 * An amount written by hand is how "EGP 1,150,000" and "١,١٥٠,٠٠٠ ج.م" end up
 * on the same page, and how a date ends up as 12/17/2026 in one place and
 * "17 Dec 2026" in another. The helpers in src/ui.js own both; this fails when a
 * route builds either one itself.
 */

const routeFiles = fs
  .readdirSync(`${root}/src/routes`)
  .filter((file) => file.endsWith('.js'))
  .map((file) => `src/routes/${file}`);

test('no route writes a money amount into a message by hand', () => {
  const offenders = [];
  for (const file of routeFiles) {
    const lines = fs.readFileSync(path.join(root, file), 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (!/details:|logUserActivity|logActivity/.test(line)) return;
      if (/toLocaleString\('en-US'/.test(line) || /EGP \$\{/.test(line)) {
        offenders.push(`${file}:${index + 1}`);
      }
    });
  }
  assert.deepEqual(offenders, [], `money written by hand: ${offenders.join(', ')}`);
});

/* One exception, with its reason: a chart axis wants "Mon 15", a short label
   that is not a date on a page and has no place in the helpers. */
const AXIS_LABEL_FILES = new Set(['src/routes/insights.js']);

test('dates go through the helpers, never through the Date object', () => {
  const offenders = [];
  for (const file of routeFiles) {
    if (AXIS_LABEL_FILES.has(file)) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const pattern of [/toLocaleDateString\(/, /toLocaleTimeString\(/]) {
      if (pattern.test(text)) offenders.push(`${file}: ${pattern}`);
    }
  }
  assert.deepEqual(offenders, [], `dates formatted by hand: ${offenders.join(', ')}`);
});

test('the two helpers exist and the app uses them everywhere', () => {
  const ui = fs.readFileSync(`${root}/src/ui.js`, 'utf8');
  assert.match(ui, /function money\(value\)/, 'ui.money formats an amount');
  assert.match(ui, /function fmtDate\(/, 'ui.fmtDate formats a day');
  assert.match(ui, /function fmtDateTime\(/, 'ui.fmtDateTime formats a moment');
  const uses = routeFiles.reduce((total, file) => {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    return total + (text.match(/\b(money|fmtDate|fmtDateTime|fmtWallDate|fmtWallDateTime)\(/g) || []).length;
  }, 0);
  assert.ok(uses > 100, `the routes use the helpers (found ${uses} calls)`);
});
