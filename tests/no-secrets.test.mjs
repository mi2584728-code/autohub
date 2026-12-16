import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';

/**
 * 331: no secret is in the repository.
 *
 * The app holds no keys of its own, and this keeps it that way: a private key, a
 * cloud access key, a payment key or a personal access token pasted into a file
 * fails the suite. The demo logins are not secrets - they are in the README on
 * purpose - so they are not what this looks for.
 */

const PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\bsk_live_[0-9a-zA-Z]{10,}/, 'a live payment key'],
  [/\bghp_[0-9A-Za-z]{30,}/, 'a GitHub token'],
  [/\bxox[baprs]-[0-9A-Za-z-]{10,}/, 'a Slack token'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'a Google API key'],
];

const SKIP = new Set(['.git', 'node_modules', 'data', 'docs/screenshots', 'tests/fixtures']);

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full);
    if (SKIP.has(rel) || SKIP.has(entry.name)) continue;
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(js|mjs|cjs|json|md|sql|yml|yaml|env|example|txt)$/.test(entry.name) || entry.name === '.env.example') yield full;
  }
}

test('no file in the repository carries a key or a token', () => {
  const found = [];
  for (const file of walk(root)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [pattern, what] of PATTERNS) {
      if (pattern.test(text)) found.push(`${path.relative(root, file)}: ${what}`);
    }
  }
  assert.deepEqual(found, [], `secrets found: ${found.join('; ')}`);
});

test('the environment example carries no value that looks like a secret', () => {
  const example = fs.readFileSync(`${root}/.env.example`, 'utf8');
  for (const line of example.split('\n')) {
    if (!line.includes('=') || line.trim().startsWith('#')) continue;
    const value = line.split('=').slice(1).join('=').trim();
    assert.ok(!/^[A-Za-z0-9+/=_-]{32,}$/.test(value), `a long value in ${line}`);
  }
});
