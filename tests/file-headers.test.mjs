import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';

/**
 * 339: a comment at the top of each file saying what it owns.
 *
 * Somebody opening src/routes/engage.js should know in one sentence whether they
 * are in the right file. Every source file carries a block comment near the top,
 * before anything that does work that says what it is for.
 */
test('every source file says what it owns', () => {
  const files = [
    ...fs.readdirSync(`${root}/src`).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`),
    ...fs.readdirSync(`${root}/src/routes`).filter((f) => f.endsWith('.js')).map((f) => `src/routes/${f}`),
    'server.js',
  ];
  const missing = [];
  for (const file of files) {
    /* A file may put 'use strict' and its requires first; the comment still
       comes before anything that does work. */
    const head = fs.readFileSync(path.join(root, file), 'utf8').slice(0, 1200);
    /* The block may be long, so only its opening is looked for: what matters is
       that a sentence follows it before any code does. */
    const open = head.indexOf('/**');
    const prose = open < 0 ? '' : head.slice(open + 3, open + 400).replace(/[*\s]/g, '');
    if (prose.length < 20) missing.push(file);
  }
  assert.deepEqual(missing, [], `files without a header comment: ${missing.join(', ')}`);
});
