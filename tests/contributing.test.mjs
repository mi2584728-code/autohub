import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * Idea 81: a CONTRIBUTING note, with the team roles.
 *
 * A contributing guide rots the same way a README does: it names a command that
 * no longer exists, or a rule the code stopped following. These tests check the
 * commands it tells a newcomer to run are the ones the project actually has.
 */

const contributing = fs.readFileSync(nodePath.join(root, 'CONTRIBUTING.md'), 'utf8');
const scripts = JSON.parse(fs.readFileSync(nodePath.join(root, 'package.json'), 'utf8')).scripts;

test('every command it tells a newcomer to run exists', () => {
  const used = new Set();
  for (const match of contributing.matchAll(/npm run ([a-z:]+)/g)) used.add(match[1]);
  for (const match of contributing.matchAll(/^npm (test|start)/gm)) used.add(match[1]);
  assert.ok(used.size >= 3, 'the guide should name the commands worth knowing');

  for (const name of used) {
    assert.ok(scripts[name], `CONTRIBUTING.md tells the reader to run "npm run ${name}", which is not a script`);
  }
});

test('it names the team and says where the names live', () => {
  assert.match(contributing, /Automatrix/, 'the guide should name the team');
  assert.match(contributing, /## Team roles/, 'the guide should have a team roles section');
  assert.match(contributing, /team lead/, 'and say plainly that the names come from the team lead, not from the repository');
});

test('the rules it states are the rules the code follows', () => {
  // Each of these has a test elsewhere; this one checks the guide still tells the
  // truth about them, so the document and the gate cannot drift apart.
  assert.match(contributing, /No dependencies/, 'the no-dependency rule is the project\'s central promise');
  assert.match(contributing, /db\/migrations/, 'schema changes ship as migrations');
  assert.match(contributing, /public\/docs/, 'documents are copied into public/docs');
  assert.match(contributing, /\?v=/, 'a changed static file needs a new address');
});

test('the README points at it', () => {
  const readme = fs.readFileSync(nodePath.join(root, 'README.md'), 'utf8');
  assert.match(readme, /CONTRIBUTING\.md/, 'the README should link the contributing guide');
});
