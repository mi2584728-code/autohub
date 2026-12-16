import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './helpers.mjs';

/**
 * 337: the diagram matches the SQL.
 *
 * docs/er-diagram.mmd and the SVGs are drawn from db/schema.sql by
 * scripts/er-diagram.mjs. This runs that script again and fails when the files
 * on disk are not what the schema would draw now, so a column added to the SQL
 * cannot leave the picture behind.
 */
const FILES = ['docs/er-diagram.mmd', 'docs/er-diagram.svg', 'docs/er-supporting.svg'];

test('the ER diagram is what the schema would draw now', () => {
  const before = new Map(FILES.map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
  execFileSync('node', [path.join(root, 'scripts/er-diagram.mjs')], { cwd: root, stdio: 'ignore', timeout: 60000 });
  for (const file of FILES) {
    const after = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(after, before.get(file), `${file} is stale: run node scripts/er-diagram.mjs`);
  }
});

test('every table in the schema appears in the diagram', () => {
  const schema = fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf8');
  const diagram = fs.readFileSync(path.join(root, 'docs/er-diagram.mmd'), 'utf8');
  const tables = [...schema.matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]);
  assert.ok(tables.length > 20, `the schema has its tables (found ${tables.length})`);
  const missing = tables.filter((name) => !diagram.includes(name));
  assert.deepEqual(missing, [], `tables missing from the diagram: ${missing.join(', ')}`);
});
