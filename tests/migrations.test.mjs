import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { applyMigrations, appliedMigrations, statements, MIGRATIONS_DIR } = require('../src/migrations');
const { DatabaseSync } = require('node:sqlite');

/**
 * Idea 71: one migration file per schema change, applied once.
 *
 * A demo database is a file that outlives a code change, so the app has to add
 * what it needs to an older file instead of asking the owner to throw the demo
 * data away. These tests prove the runner does that, records it, and does not
 * run the same change twice.
 */

const memory = () => new DatabaseSync(':memory:');

/** A database built the way the app builds one, from the schema file. */
function schemaDatabase() {
  const db = memory();
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(fs.readFileSync(nodePath.join(root, 'db', 'schema.sqlite.sql'), 'utf8'));
  return db;
}

function migrationFiles() {
  return fs.readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith('.sql')).sort();
}

test('a fresh database records every migration as applied', () => {
  const db = schemaDatabase();
  const applied = applyMigrations(db);
  assert.deepEqual(applied, migrationFiles(), 'every file should be recorded on a fresh database');
  assert.deepEqual(appliedMigrations(db).map((row) => row.Name), migrationFiles());
  db.close();
});

test('running the migrations a second time applies nothing', () => {
  const db = schemaDatabase();
  applyMigrations(db);
  const again = applyMigrations(db);
  assert.deepEqual(again, [], 'a second run must be a no-op');
  db.close();
});

test('an older database gains the columns and keeps its rows', () => {
  const db = schemaDatabase();
  // The shape of the database before the change: the columns are not there yet.
  for (const column of ['DeletedAt', 'HoldUntil', 'HoldCustomerID']) {
    db.exec(`ALTER TABLE Car DROP COLUMN ${column}`);
  }
  const branch = Number(
    db.prepare('INSERT INTO Branch (Name, Location, Phone) VALUES (?, ?, ?)').run('Test Branch', 'Somewhere', '+20 100 000 0000').lastInsertRowid,
  );
  db.prepare('INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('Fiat', '500', 2020, 'White', 300000, 'Available', branch);

  const applied = applyMigrations(db);
  assert.ok(applied.includes('001-car-hold-and-soft-delete.sql'), 'the change should have run');

  const columns = db.prepare('PRAGMA table_info(Car)').all().map((row) => row.name);
  for (const column of ['DeletedAt', 'HoldUntil', 'HoldCustomerID']) {
    assert.ok(columns.includes(column), `Car is missing ${column}`);
  }
  assert.ok(db.prepare("SELECT 1 FROM Car WHERE Brand = 'Fiat'").get(), 'the data must survive');
  db.close();
});

test('a database that predates waiting-for-parts keeps its statuses and gains the new one', () => {
  const db = schemaDatabase();
  // The shape before 207: the status list did not include the new state.
  db.exec('DROP TABLE ServiceStatus');
  db.exec(`CREATE TABLE ServiceStatus (
    MaintenanceID INTEGER PRIMARY KEY REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
    Status        TEXT NOT NULL DEFAULT 'Scheduled'
                  CHECK (Status IN ('Scheduled', 'In Progress', 'Completed', 'Cancelled')),
    UpdatedAt     TEXT NOT NULL
  )`);
  const branch = Number(
    db.prepare('INSERT INTO Branch (Name, Location, Phone) VALUES (?, ?, ?)').run('Test Branch', 'Somewhere', '+20 100 000 0000').lastInsertRowid,
  );
  const car = Number(
    db.prepare('INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('Fiat', '500', 2020, 'White', 300000, 'Available', branch).lastInsertRowid,
  );
  const customer = Number(
    db.prepare('INSERT INTO Customer (Name, Phone, Email, Password) VALUES (?, ?, ?, ?)')
      .run('Test Customer', '+20 100 000 0001', 'test@example.com', 'not-a-real-hash').lastInsertRowid,
  );
  const job = Number(
    db.prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)')
      .run(car, customer, '2026-12-01T09:00:00Z', 'Oil change', 500).lastInsertRowid,
  );
  db.prepare('INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, ?, ?)').run(job, 'In Progress', '2026-12-01T09:00:00Z');

  applyMigrations(db);

  const kept = db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job);
  assert.equal(kept.Status, 'In Progress', 'the status it had is still there');
  db.prepare('UPDATE ServiceStatus SET Status = ? WHERE MaintenanceID = ?').run('Waiting for parts', job);
  assert.equal(
    db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job).Status,
    'Waiting for parts',
    'and the table accepts the new state',
  );
  db.close();
});

test('a migration that fails leaves nothing behind', () => {
  const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), 'autohub-migrations-'));
  fs.writeFileSync(nodePath.join(dir, '001-good.sql'), 'ALTER TABLE Car ADD COLUMN DeletedAt TEXT;\n');
  fs.writeFileSync(nodePath.join(dir, '002-broken.sql'), 'ALTER TABLE Car ADD COLUMN Fine TEXT;\nTHIS IS NOT SQL;\n');

  const db = memory();
  db.exec('CREATE TABLE Car (CarID INTEGER PRIMARY KEY)');
  assert.throws(() => applyMigrations(db, { dir }));

  const columns = db.prepare('PRAGMA table_info(Car)').all().map((row) => row.name);
  assert.ok(!columns.includes('Fine'), 'the half of a failed migration must be rolled back');
  const names = appliedMigrations(db).map((row) => row.Name);
  assert.deepEqual(names, ['001-good.sql'], 'only the file that succeeded is recorded');
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the schema files carry every column the migrations add', () => {
  // This is the drift the migrations exist to stop: the hold columns were in the
  // code and in no schema file, so a fresh install only worked by accident.
  const sqlite = fs.readFileSync(nodePath.join(root, 'db', 'schema.sqlite.sql'), 'utf8');
  const mysql = fs.readFileSync(nodePath.join(root, 'db', 'schema.sql'), 'utf8');
  const added = new Set();
  for (const file of migrationFiles()) {
    const sql = fs.readFileSync(nodePath.join(MIGRATIONS_DIR, file), 'utf8');
    for (const statement of statements(sql)) {
      const match = /ALTER TABLE (\w+) ADD COLUMN (\w+)/i.exec(statement);
      if (match) added.add(`${match[1]}.${match[2]}`);
    }
  }
  assert.ok(added.size > 0, 'no ALTER statements found to check');
  for (const entry of added) {
    const [table, column] = entry.split('.');
    assert.match(sqlite, new RegExp(`CREATE TABLE ${table} \\([\\s\\S]*?\\b${column}\\b`), `db/schema.sqlite.sql has no ${entry}`);
    assert.match(mysql, new RegExp(`CREATE TABLE ${table} \\([\\s\\S]*?\\b${column}\\b`), `db/schema.sql has no ${entry}`);
  }
});

test('a database made before the catch-up features gains them', () => {
  // Six tables and five columns were added to the schema file and to no
  // migration, so a database created before them never got them: the home page
  // reads Branch.ClosedAt, and an old database answered 500 on the front door.
  // This is that database: built from the schema, then stripped back to the
  // shape it had before those features shipped.
  const db = schemaDatabase();
  db.exec('PRAGMA foreign_keys = OFF');
  for (const table of ['StockCountLine', 'StockCount', 'CarTransfer', 'ShiftDuty', 'UserPreference', 'ExportLog']) {
    db.exec(`DROP TABLE IF EXISTS ${table}`);
  }
  for (const [table, column] of [
    ['Branch', 'ClosedAt'],
    ['Branch', 'CountEveryDays'],
    ['Car', 'ArrivalDate'],
    ['Car', 'Plate'],
    ['StaffAccount', 'ReadOnly'],
  ]) {
    db.exec(`ALTER TABLE ${table} DROP COLUMN ${column}`);
  }
  db.exec('PRAGMA foreign_keys = ON');

  const applied = applyMigrations(db);
  assert.ok(applied.includes('037-old-databases-catch-up.sql'), 'the catch-up migration should run');

  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name);
  for (const table of ['StockCount', 'StockCountLine', 'CarTransfer', 'ShiftDuty', 'UserPreference', 'ExportLog']) {
    assert.ok(tables.includes(table), `the old database is missing ${table}`);
  }
  const columns = (table) => db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
  assert.ok(columns('Branch').includes('ClosedAt'), 'the home page can read Branch.ClosedAt');
  assert.ok(columns('Branch').includes('CountEveryDays'), 'and the counting interval');
  assert.ok(columns('Car').includes('ArrivalDate'), 'Car.ArrivalDate');
  assert.ok(columns('Car').includes('Plate'), 'Car.Plate');
  assert.ok(columns('StaffAccount').includes('ReadOnly'), 'StaffAccount.ReadOnly');

  // And the query the front door runs answers instead of throwing.
  assert.doesNotThrow(() => db.prepare('SELECT b.* FROM Branch b WHERE b.ClosedAt IS NULL').all(), 'the home page query works');
  db.close();
});
