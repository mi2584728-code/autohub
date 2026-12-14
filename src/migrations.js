'use strict';
/**
 * Schema migrations.
 *
 * db/schema.sqlite.sql builds a fresh database, and db/migrations/*.sql carries
 * the changes made after the first release, one file per change, in order. A
 * file runs once: its name goes into SchemaMigration when it succeeds, and the
 * next start skips it.
 *
 * Each statement is applied on its own and "duplicate column name" or "already
 * exists" counts as done, because the schema file already creates what a fresh
 * database needs: the same file has to be a no-op there and do the work on a
 * database built before the change.
 */
const fs = require('node:fs');
const path = require('node:path');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');

/** Split a file into statements on semicolons outside quotes and comments. */
function statements(sql) {
  const withoutComments = sql.replace(/--[^\n]*/g, '');
  const parts = [];
  let current = '';
  let quote = null;
  for (const char of withoutComments) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === ';') {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function ensureLedger(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS SchemaMigration (Name TEXT PRIMARY KEY, AppliedAt TEXT NOT NULL)',
  );
}

function pending(db, dir) {
  ensureLedger(db);
  const done = new Set(db.prepare('SELECT Name FROM SchemaMigration').all().map((row) => row.Name));
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .filter((file) => !done.has(file));
}

/**
 * Apply every migration that has not run yet. Returns the names applied, so a
 * caller (and a test) can see that a second run did nothing.
 */
function applyMigrations(db, { dir = MIGRATIONS_DIR, now = () => new Date().toISOString() } = {}) {
  if (!fs.existsSync(dir)) return [];
  const applied = [];
  for (const file of pending(db, dir)) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    // A savepoint, not BEGIN: a reset runs the schema (and these migrations)
    // inside its own transaction, and BEGIN inside BEGIN is a hard error.
    const savepoint = `migration_${file.replace(/[^A-Za-z0-9]/g, '_')}`;
    db.exec(`SAVEPOINT ${savepoint}`);
    try {
      for (const statement of statements(sql)) {
        try {
          db.exec(statement);
        } catch (err) {
          const message = String((err && err.message) || err);
          if (/duplicate column name|already exists/i.test(message)) continue;
          throw err;
        }
      }
      db.prepare('INSERT INTO SchemaMigration (Name, AppliedAt) VALUES (?, ?)').run(file, now());
      db.exec(`RELEASE ${savepoint}`);
      applied.push(file);
    } catch (err) {
      // A half-applied change is worse than none: leave the file for the next start.
      try {
        db.exec(`ROLLBACK TO ${savepoint}`);
        db.exec(`RELEASE ${savepoint}`);
      } catch (ignored) {
        /* the failing statement may already have closed the savepoint */
      }
      throw err;
    }
  }
  return applied;
}

function appliedMigrations(db) {
  try {
    return db.prepare('SELECT Name, AppliedAt FROM SchemaMigration ORDER BY Name').all();
  } catch (err) {
    return [];
  }
}

module.exports = { applyMigrations, appliedMigrations, statements, MIGRATIONS_DIR };
