import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './helpers.mjs';

/**
 * 340: the lint pass stays clean.
 *
 * scripts/lint.mjs checks that every file parses and that nothing is imported
 * and then never used - the way a require outlives the code that needed it.
 * This holds the answer at zero, so a new unused import fails the suite instead
 * of sitting in the tree.
 */
test('no file fails to parse and nothing is imported and unused', () => {
  const run = () => {
    try {
      return { ok: true, out: execFileSync('node', [path.join(root, 'scripts/lint.mjs')], { cwd: root, encoding: 'utf8', timeout: 60000 }) };
    } catch (error) {
      return { ok: false, out: `${error.stdout || ''}${error.stderr || ''}` };
    }
  };
  const result = run();
  assert.ok(result.ok, `lint found problems:\n${result.out}`);
  assert.match(result.out, /No unused imports/, 'and says so');
});
