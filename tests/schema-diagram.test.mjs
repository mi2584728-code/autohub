import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './helpers.mjs';

/**
 * Idea 69: the published diagram is the schema, not a drawing of it.
 *
 * The SVGs are generated from db/schema.sql by scripts/er-diagram.mjs, so they
 * match by construction - as long as the generator is run after every schema
 * change. These tests hold that: regenerating must change nothing, every table
 * must be drawn, and the diagram must not invent a column the schema does not
 * have. The last one failed for real: a trailing SQL comment carrying a comma
 * became a column called "on cleared" on the published car table.
 */

const read = (relative) => fs.readFileSync(nodePath.join(root, relative), 'utf8');

function schemaTables() {
  const sql = read('db/schema.sql').replace(/--[^\n]*/g, ' ');
  const tables = new Map();
  const re = /CREATE TABLE (\w+)\s*\(([\s\S]*?)\n\)\s*ENGINE/g;
  let match;
  while ((match = re.exec(sql))) {
    const columns = new Set();
    for (const raw of match[2].split(',')) {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!line || /^(PRIMARY KEY|UNIQUE|KEY|INDEX|CONSTRAINT|CHECK|FOREIGN)\b/.test(line)) continue;
      const column = /^(\w+)\s+[A-Za-z]/.exec(line);
      if (column) columns.add(column[1]);
    }
    tables.set(match[1], columns);
  }
  return tables;
}

test('regenerating the diagram changes nothing', () => {
  const files = ['docs/er-diagram.svg', 'docs/er-supporting.svg', 'docs/er-diagram.mmd'];
  const before = new Map(files.map((file) => [file, read(file)]));

  execFileSync('node', [nodePath.join(root, 'scripts', 'er-diagram.mjs')], { cwd: root });

  for (const file of files) {
    const after = read(file);
    if (after !== before.get(file)) fs.writeFileSync(nodePath.join(root, file), before.get(file));
    assert.equal(after, before.get(file), `${file} is stale: run \`node scripts/er-diagram.mjs\``);
  }
});

test('every table in the schema is drawn somewhere', () => {
  const diagram = read('docs/er-diagram.svg') + read('docs/er-supporting.svg');
  const missing = [...schemaTables().keys()].filter((name) => !diagram.includes(`>${name}<`) && !diagram.includes(name));
  assert.deepEqual(missing, [], 'these tables are in db/schema.sql but not on either diagram');
});

test('the diagram draws no column the schema does not have', () => {
  const tables = schemaTables();
  const mmd = read('docs/er-diagram.mmd');

  const invented = [];
  let current = null;
  for (const line of mmd.split('\n')) {
    const start = /^ {2}(\w+) \{$/.exec(line);
    if (start) { current = start[1]; continue; }
    if (/^ {2}\}$/.test(line)) { current = null; continue; }
    const column = /^ {4}(\S+) (\w+)( PK| FK)?$/.exec(line);
    if (!column || !current) continue;
    const columns = tables.get(current);
    assert.ok(columns, `the diagram draws a table that is not in the schema: ${current}`);
    if (!columns.has(column[2])) invented.push(`${current}.${column[2]}`);
  }
  assert.deepEqual(invented, [], 'the diagram names columns the schema does not have');
});

test('the two schema files describe the same tables', () => {
  const mysql = [...schemaTables().keys()].sort();
  const sqlite = [...read('db/schema.sqlite.sql').matchAll(/CREATE TABLE (\w+)/g)].map((match) => match[1]).sort();
  assert.deepEqual(sqlite, mysql, 'db/schema.sql and db/schema.sqlite.sql have drifted apart');
});
