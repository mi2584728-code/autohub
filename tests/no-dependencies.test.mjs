import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 342: a check for outdated packages, without upgrading blindly.
 *
 * The honest check for a project with no packages is to say so and keep it that
 * way. `npm run deps:check` prints that there is nothing to be out of date, and
 * this holds the claim: a dependency added to package.json has to be a decision
 * somebody made, not a quiet `npm install` that slipped in.
 */
test('the project still has no dependencies, so nothing can be out of date', () => {
  const pkg = JSON.parse(fs.readFileSync(`${root}/package.json`, 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies || {}), [], 'no runtime dependencies');
  assert.deepEqual(Object.keys(pkg.devDependencies || {}), [], 'and none for development');
  assert.ok(pkg.scripts['deps:check'], 'the check is a script anybody can run');
  const readme = fs.readFileSync(`${root}/README.md`, 'utf8');
  assert.match(readme, /Dependencies: none/i, 'and the README says so');
  assert.match(readme, /deps:check/, 'with the command to check it');
});
