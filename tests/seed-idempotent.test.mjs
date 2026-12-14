import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { startApp, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { seed } = require('../src/seed');
const { DatabaseSync } = require('node:sqlite');

/**
 * Idea 72: the seed can run twice without duplicating rows.
 *
 * The demo data is written inside one transaction, so a database either has all
 * of it or none; seeding again must be a no-op rather than a second copy of
 * every branch, car, sale and log line. `npm run seed:check` shows the same
 * thing from the command line.
 */

function counts(db) {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);
  return new Map(tables.map((table) => [table, db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n]));
}

function emptyDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(fs.readFileSync(nodePath.join(root, 'db', 'schema.sqlite.sql'), 'utf8'));
  return db;
}

test('seeding a database that already has the demo data changes no table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const before = counts(app.db);
  const result = seed(app.db);
  const after = counts(app.db);

  assert.equal(result.seeded, false, 'a second seed must report that it did nothing');
  assert.deepEqual([...after], [...before], 'a second seed changed a row count');
  assert.ok(before.get('Car') > 100, 'the first seed should have written the catalogue');
});

test('seeding an empty database writes the data once', () => {
  const db = emptyDatabase();
  const first = seed(db);
  const once = counts(db);
  const second = seed(db);
  const twice = counts(db);

  assert.equal(first.seeded, true, 'an empty database should be seeded');
  assert.equal(second.seeded, false, 'the second run must not seed again');
  assert.deepEqual([...twice], [...once], 'the second run changed a row count');
  assert.ok(once.get('Branch') >= 3, 'branches should be there');
  assert.ok(once.get('Sale') > 0, 'sales should be there');
  db.close();
});

test('the seed is one transaction, so a failure leaves an empty database', () => {
  const db = emptyDatabase();
  // A trigger that refuses one of the later inserts makes the seed fail midway.
  db.exec("CREATE TRIGGER refuse_sale BEFORE INSERT ON Sale BEGIN SELECT RAISE(ABORT, 'no sales today'); END");
  assert.throws(() => seed(db), /no sales today/);
  const after = counts(db);
  assert.equal(after.get('Branch'), 0, 'a failed seed must not leave half the demo data behind');
  assert.equal(after.get('Car'), 0, 'a failed seed must not leave half the demo data behind');
  db.close();
});

test('the command-line check exists and is wired into the package scripts', () => {
  const scripts = JSON.parse(fs.readFileSync(nodePath.join(root, 'package.json'), 'utf8')).scripts;
  assert.equal(scripts['seed:check'], 'node scripts/seed-twice.mjs');
  assert.ok(fs.existsSync(nodePath.join(root, 'scripts', 'seed-twice.mjs')));
});
