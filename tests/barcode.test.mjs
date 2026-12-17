import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { bars, canEncode, svg, PATTERNS } from '../src/barcode.js';

/**
 * 444: a barcode on the printed job card.
 *
 * Code 39, so a hand scanner reads it without being configured. A barcode is
 * either right or it is noise: a single wrong element is a code that scans as a
 * different number, which on a job card is the wrong car's parts. So the table
 * is checked here element by element, and the sheet is checked to carry it.
 */

test('every character is nine elements with three of them wide', () => {
  for (const [char, pattern] of Object.entries(PATTERNS)) {
    assert.match(pattern, /^[nw]{9}$/, `${JSON.stringify(char)} is nine elements of n and w`);
    assert.equal((pattern.match(/w/g) || []).length, 3, `${JSON.stringify(char)} has exactly three wide elements`);
  }
  assert.equal(Object.keys(PATTERNS).length, 44, 'the whole Code 39 character set is here');
});

test('a code starts and stops with the star, and the bars are where they should be', () => {
  const { bars: rects, width } = bars('JOB-00001');
  /* Nine characters of text plus the two stars, five bars each. */
  assert.equal(rects.length, 11 * 5, 'five bars per character, stars included');
  assert.equal(rects[0].x, 0, 'the first bar starts at the left edge');
  assert.equal(rects[rects.length - 1].x + rects[rects.length - 1].w, width, 'and the last one ends at the right edge');
  for (let i = 1; i < rects.length; i += 1) {
    assert.ok(rects[i].x > rects[i - 1].x, 'bars run left to right and never overlap');
  }
  for (const bar of rects) assert.ok([1, 3].includes(bar.w), `a bar is one module or three, not ${bar.w}`);
  /* Each character is 15 modules wide - three of them three modules, six of them
     one - with one module between characters. Eleven characters, minus the gap
     after the last one. */
  assert.equal(width, 11 * 16 - 1, 'the code is as wide as its characters add up to');
});

test('a character it cannot draw is refused rather than skipped', () => {
  assert.equal(canEncode('JOB-00001'), true);
  assert.equal(canEncode('lower case'), true, 'lower case is folded up');
  assert.equal(canEncode('a@b'), false, '@ is not in Code 39');
  assert.throws(() => bars('a@b'), /cannot draw/);
  assert.throws(() => bars(''), /something to encode/);
});

test('the picture says what it is, and it is black on white', () => {
  const picture = svg('JOB-00001', { label: false });
  assert.match(picture, /<svg class="barcode"/, 'it is an svg with the class the print rule uses');
  assert.match(picture, /role="img" aria-label="Barcode JOB-00001"/, 'and a name for a screen reader');
  assert.match(picture, /<g fill="#000">/, 'black bars, whatever the theme');
  assert.doesNotMatch(picture, /<text/, 'no caption when the sheet already prints the number');
  assert.match(svg('JOB-1'), /<text[^>]*>JOB-1<\/text>/, 'and a caption when it is asked for');
});

test('the printed job card carries it beside the job number', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db.prepare('SELECT MaintenanceID FROM Maintenance ORDER BY MaintenanceID LIMIT 1').get();
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  const number = `JOB-${String(job.MaintenanceID).padStart(5, '0')}`;
  assert.ok(html.includes(number), 'the sheet prints the number');
  assert.ok(html.includes(`aria-label="Barcode ${number}"`), 'and draws the same number as a barcode');
  assert.ok(html.indexOf('aria-label="Barcode') > html.indexOf('class="sheet-stock"'), 'in the header, beside the number');
});

test('the table matches an independent implementation, character for character', () => {
  /* Nayuki's 1D barcode generator, which is what most of the web copies from:
     https://www.nayuki.io/res/1d-barcode-generator-javascript/1d-barcode-generator.ts
     A barcode is either right or it is noise, so the table is pinned here rather
     than trusted - a single flipped element scans as a different character. */
  const REFERENCE = {
    '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn',
    '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', '0': 'nnnwwnwnn',
    A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
    F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
    K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
    P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
    U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
    Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
    '+': 'nwnnnwnwn', '/': 'nwnwnnnwn', $: 'nwnwnwnnn', '%': 'nnnwnwnwn',
  };
  for (const [char, pattern] of Object.entries(REFERENCE)) {
    assert.equal(PATTERNS[char], pattern, `${JSON.stringify(char)} is ${pattern}`);
  }
  assert.equal(Object.keys(PATTERNS).length, Object.keys(REFERENCE).length, 'and there are no others');
});
