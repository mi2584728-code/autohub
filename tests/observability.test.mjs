import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 325, 326, 327: the app says what it did, in a shape a machine can read.
 *
 * Every request carries an id in a header and in the log, the log line is one
 * JSON object with the method, the path, the status and the time, and in
 * development a statement that takes too long prints itself with the time it
 * took.
 */

test('every response carries a request id, and two requests get different ones', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  const first = await browser.request('/health');
  const second = await browser.request('/health');
  const one = first.headers.get('x-request-id');
  const two = second.headers.get('x-request-id');
  assert.ok(one && two, 'both answers carry an id');
  assert.notEqual(one, two, 'and they are not the same id');
  assert.match(one, /^[0-9a-f-]{36}$/, 'the id looks like a uuid');
});

test('the log line is one JSON object per request', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const lines = [];
  const original = console.log;
  console.log = (line) => lines.push(String(line));
  try {
    await client(app.base).request('/health');
  } finally {
    console.log = original;
  }
  const line = lines.find((text) => text.startsWith('{'));
  assert.ok(line, 'a JSON line was written');
  const parsed = JSON.parse(line);
  assert.equal(parsed.method, 'GET');
  assert.equal(parsed.path, '/health');
  assert.equal(parsed.status, 200);
  assert.ok(parsed.id, 'the line carries the request id');
  assert.ok(typeof parsed.ms === 'number', 'and how long it took');
});

test('a slow statement names itself in development', () => {
  const { openDatabase, instrumentSlowQueries } = require('../src/db.js');
  const db = openDatabase({ quiet: true });
  try {
    const warnings = [];
    const original = console.warn;
    console.warn = (line) => warnings.push(String(line));
    try {
      instrumentSlowQueries(db, 0);
      db.prepare('SELECT COUNT(*) AS n FROM Car').get();
    } finally {
      console.warn = original;
    }
    assert.ok(warnings.length > 0, 'a statement over the limit is reported');
    const parsed = JSON.parse(warnings[0]);
    assert.ok(parsed.slowQueryMs >= 0, 'with the time it took');
    assert.match(parsed.sql, /SELECT COUNT/, 'and the statement');

    /* A second connection, because instrumenting twice would wrap the wrapper
       that is already reporting. */
    const quietDb = openDatabase({ quiet: true });
    const quiet = [];
    console.warn = (line) => quiet.push(String(line));
    try {
      instrumentSlowQueries(quietDb, 60000);
      quietDb.prepare('SELECT COUNT(*) AS n FROM Car').get();
    } finally {
      console.warn = original;
      quietDb.close();
    }
    assert.equal(quiet.length, 0, 'a fast one is not reported');
  } finally {
    db.close();
  }
});
