#!/usr/bin/env node
/**
 * Proves the seed can run twice without duplicating rows.
 *
 *   node scripts/seed-twice.mjs
 *
 * Builds a throwaway database, counts every table, seeds it again, counts
 * again, and exits non-zero if anything grew. This is the check a reviewer can
 * run instead of taking the claim on trust.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-seed-twice-'));
process.env.AUTOHUB_DB = path.join(dir, 'twice.db');

const { openDatabase } = require('../src/db');
const { seed } = require('../src/seed');

const db = openDatabase({ quiet: true });

function counts() {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);
  const out = new Map();
  for (const table of tables) {
    out.set(table, db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n);
  }
  return out;
}

const before = counts();
const result = seed(db);
const after = counts();

const grown = [...after].filter(([table, n]) => n !== (before.get(table) || 0));

console.log('tables:', before.size);
console.log('rows before:', [...before.values()].reduce((sum, n) => sum + n, 0));
console.log('second seed:', result.seeded ? 'wrote data' : `did nothing (${result.reason})`);
console.log('rows after:', [...after.values()].reduce((sum, n) => sum + n, 0));

db.close();
fs.rmSync(dir, { recursive: true, force: true });

if (grown.length) {
  console.error('duplicated rows:', grown.map(([table, n]) => `${table} ${before.get(table)} -> ${n}`).join(', '));
  process.exit(1);
}
console.log('no table grew: the seed is idempotent');
