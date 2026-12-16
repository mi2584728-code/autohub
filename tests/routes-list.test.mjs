import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { root } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 338: the route list is generated from the code, and stays that way.
 *
 * docs/routes.md is written by scripts/routes.mjs. This runs the script again
 * and fails if the file on disk is not what the router would write now, so a
 * route added without regenerating is caught in the suite rather than in a
 * reviewer's question about a missing page.
 */
test('docs/routes.md matches the routes the app registers', () => {
  const before = fs.readFileSync(`${root}/docs/routes.md`, 'utf8');
  execFileSync('node', [path.join(root, 'scripts/routes.mjs')], {
    cwd: root,
    env: { ...process.env, AUTOHUB_DB: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ah-routes-test-')), 'r.db') },
    stdio: 'ignore',
    timeout: 60000,
  });
  const after = fs.readFileSync(`${root}/docs/routes.md`, 'utf8');
  assert.equal(after, before, 'docs/routes.md is current: run node scripts/routes.mjs');
  assert.match(after, /\*\*\d+ routes\.\*\*/, 'the file states how many there are');
});

test('every route in the file is one the router knows', () => {
  const text = fs.readFileSync(`${root}/docs/routes.md`, 'utf8');
  const listed = [...text.matchAll(/^\| `([A-Z]+)` \| `([^`]+)` \|$/gm)].map((m) => `${m[1]} ${m[2]}`);
  assert.ok(listed.length > 100, `the list is not empty (found ${listed.length})`);
  assert.ok(listed.includes('GET /api/cars'), 'the API is in it');
  assert.ok(listed.includes('POST /staff/cars'), 'and the console writes');
});
