/**
 * 450: seeding a demo database from a JSON file.
 *
 * The point of the script is that somebody else's showroom can go into the app
 * without editing src/seed.js. These tests run it for real, against a throwaway
 * database, and check the three things a person would check by hand: the cars
 * arrive, running it twice does not double them, and a bad file writes nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const script = path.join(root, 'scripts', 'seed-json.mjs');

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-seed-json-'));
  const db = path.join(dir, 'demo.db');
  const file = path.join(dir, 'showroom.json');
  return { dir, db, file };
}

const run = (file, db, ...extra) =>
  spawnSync(process.execPath, [script, '--file', file, '--db', db, ...extra], { cwd: root, encoding: 'utf8' });

// A fresh database arrives with the demo showroom already in it, so the file
// names a branch of its own and counts only what landed in that branch.
const showroom = {
  branches: [{ name: 'Smouha Annex', location: 'Smouha', phone: '03 425 7788' }],
  cars: [
    { brand: 'Lada', model: 'Niva', year: 2024, price: 780000, color: 'Green', branch: 'Smouha Annex', mileage: 12000 },
    { brand: 'Skoda', model: 'Octavia', year: 2023, price: 1450000, color: 'Grey', branch: 'Smouha Annex' },
  ],
};

/**
 * Read the file the script wrote, without src/db.js: that module fixes its
 * database path when it loads, so a second test in the same process would keep
 * reading the first test's database. Opening the file directly is also what a
 * person would do to check the result.
 */
function open(file) {
  try {
    const { DatabaseSync } = require('node:sqlite');
    return new DatabaseSync(file);
  } catch {
    const Database = require('better-sqlite3');
    return new Database(file, { readonly: true });
  }
}

/** How many cars the file's branch holds, which is the number the tests care about. */
function inBranch(db, name = 'Smouha Annex') {
  return db
    .prepare('SELECT Brand, Model, Year, Mileage FROM Car WHERE BranchID = (SELECT BranchID FROM Branch WHERE Name = ?) ORDER BY Brand')
    .all(name);
}

test('450: a JSON file puts its branches and cars into the database', () => {
  const spot = workspace();
  fs.writeFileSync(spot.file, JSON.stringify(showroom));
  const result = run(spot.file, spot.db);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Added 2 cars and 1 branch/);

  const db = open(spot.db);
  const cars = inBranch(db);
  const branch = db.prepare("SELECT Name, Location, Phone FROM Branch WHERE Name = 'Smouha Annex'").get();
  db.close();
  assert.deepEqual(cars.map((car) => `${car.Brand} ${car.Model} ${car.Year}`), ['Lada Niva 2024', 'Skoda Octavia 2023']);
  assert.equal(cars[0].Mileage, 12000);
  assert.equal(branch.Location, 'Smouha');
  assert.equal(branch.Phone, '03 425 7788');
});

test('450: running it again skips the cars that are already there', () => {
  const spot = workspace();
  fs.writeFileSync(spot.file, JSON.stringify(showroom));
  assert.equal(run(spot.file, spot.db).status, 0);
  const again = run(spot.file, spot.db);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /skipped 2 already there/);

  const db = open(spot.db);
  assert.equal(inBranch(db).length, 2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM Branch WHERE Name = 'Smouha Annex'").get().n, 1);
  db.close();
});

test('450: a bad entry writes nothing and names the entry', () => {
  const spot = workspace();
  fs.writeFileSync(
    spot.file,
    JSON.stringify({
      branches: [{ name: 'Alexandria' }],
      cars: [
        { brand: 'Toyota', model: 'Corolla', year: 2024, price: 1150000, color: 'White', branch: 'Alexandria' },
        { brand: 'Kia', model: 'Sportage', year: 1600, price: 1650000, color: 'Grey' },
      ],
    }),
  );
  const result = run(spot.file, spot.db);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Nothing was written/);
  assert.match(result.stderr, /cars\[1\] has a year of "1600"/);
  assert.equal(fs.existsSync(spot.db) && fs.statSync(spot.db).size > 0, false);
});

test('450: --dry-run reports the count and leaves the database alone', () => {
  const spot = workspace();
  fs.writeFileSync(spot.file, JSON.stringify(showroom));
  const result = run(spot.file, spot.db, '--dry-run');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Would add 2 cars and 1 branch/);

  const db = open(spot.db);
  assert.equal(inBranch(db).length, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM Branch WHERE Name = 'Smouha Annex'").get().n, 0);
  db.close();
});
