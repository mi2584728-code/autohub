import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { startApp, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const reports = require('../src/reports');

/**
 * Idea 73: the reports page does not sort the sales table in memory.
 *
 * These tests hold the finding of the index review in docs/index-review.md:
 * the three date-ordered reports walk an index instead of reading the whole
 * table and sorting it, and the review itself stays in the repo.
 */

/** Capture the SQL a report really prepares, then read its query plan. */
function planFor(db, key) {
  const seen = [];
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    seen.push(sql);
    return prepare(sql);
  };
  try {
    reports.getReport(db, key);
  } finally {
    db.prepare = prepare;
  }
  return seen.map((sql) => prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((row) => row.detail));
}

test('the date-ordered reports walk an index instead of sorting in memory', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  for (const key of ['sales', 'profit', 'testdrives']) {
    const plans = planFor(app.db, key);
    assert.ok(plans.length > 0, `${key} prepared no statement`);
    for (const plan of plans) {
      const bareScan = plan.filter((line) => /^SCAN (s|t)\b/.test(line) && !/USING/.test(line));
      assert.deepEqual(bareScan, [], `${key} still reads the whole table: ${bareScan.join(', ')}`);
      const usesIndex = plan.some((line) => /^SCAN (s|t) USING (COVERING )?INDEX idx_(sale|testdrive)_date/.test(line));
      assert.ok(usesIndex, `${key} does not walk the date index: ${plan.join(' | ')}`);
      const tempSort = plan.filter((line) => /TEMP B-TREE FOR ORDER BY/.test(line));
      assert.deepEqual(tempSort, [], `${key} still sorts in a temporary b-tree`);
    }
  }
});

test('both indexes exist in the database and in the schema files', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const names = app.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((row) => row.name);
  for (const index of ['idx_sale_date', 'idx_testdrive_date']) {
    assert.ok(names.includes(index), `${index} is missing from the database`);
    assert.match(fs.readFileSync(nodePath.join(root, 'db', 'schema.sqlite.sql'), 'utf8'), new RegExp(index), `${index} is missing from db/schema.sqlite.sql`);
    assert.match(fs.readFileSync(nodePath.join(root, 'db', 'schema.sql'), 'utf8'), new RegExp(index), `${index} is missing from db/schema.sql`);
  }
});

test('the review is written down, with its numbers', () => {
  const review = fs.readFileSync(nodePath.join(root, 'docs', 'index-review.md'), 'utf8');
  for (const index of ['idx_sale_date', 'idx_testdrive_date']) {
    assert.match(review, new RegExp(index), `the review does not mention ${index}`);
  }
  assert.match(review, /20,011 sales/, 'the review should carry the measurement it decided on');
  assert.match(review, /What would change the answer/, 'the review should say when the decision would be revisited');
});

test('asking whether a car has sold walks the sale-by-car index', async (t) => {
  // 251: measured at 6,046 cars and 20,013 sales, the stock ageing page took 1.6
  // seconds because this question read the whole sale table once per car. The
  // index is what makes it a lookup, so the plan is what the test holds.
  const app = await startApp();
  t.after(() => app.close());
  const plan = app.db
    .prepare(
      `EXPLAIN QUERY PLAN
       SELECT c.CarID FROM Car c
       WHERE c.DeletedAt IS NULL AND c.Status = 'Available'
         AND NOT EXISTS (SELECT 1 FROM LiveSale s WHERE s.CarID = c.CarID)`,
    )
    .all()
    .map((row) => row.detail);
  assert.ok(
    plan.some((line) => /idx_sale_car/.test(line)),
    `the sale lookup should use idx_sale_car, got: ${plan.join(' | ')}`,
  );
  const schema = fs.readFileSync(nodePath.join(root, 'db', 'schema.sqlite.sql'), 'utf8');
  assert.match(schema, /CREATE INDEX idx_sale_car\s+ON Sale \(CarID\)/, 'and a fresh database gets the same index');
});
