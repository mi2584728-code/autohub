import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { read, VARIABLES } = require('../src/config');

/**
 * 332, 333, 334: one place reads the environment, a wrong value says its own
 * name, and .env.example lists every setting the code looks for.
 *
 * The last part is the one that rots: a new variable added to the code and not
 * to the example is a deployment that works on the machine it was written on.
 */

test('the defaults are the ones the app documents', () => {
  const config = read({});
  assert.equal(config.port, 3000);
  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.nodeEnv, 'development');
  assert.equal(config.slowQueryMs, 50);
  assert.equal(config.logRequests, true);
  assert.equal(config.demo, false);
});

test('a wrong value names itself instead of failing somewhere else', () => {
  assert.throws(() => read({ PORT: 'eighty' }), /PORT is set to "eighty"/);
  assert.throws(() => read({ PORT: '70000' }), /PORT/);
  assert.throws(() => read({ NODE_ENV: 'staging' }), /NODE_ENV is set to "staging"/);
  assert.throws(() => read({ AUTOHUB_SLOW_QUERY_MS: 'fast' }), /AUTOHUB_SLOW_QUERY_MS/);
});

test('production turns the slow-query report off by itself', () => {
  assert.equal(read({ NODE_ENV: 'production' }).slowQueries, false);
  assert.equal(read({}).slowQueries, true);
  assert.equal(read({ AUTOHUB_SLOW_QUERIES: 'off' }).slowQueries, false);
});

test('.env.example names every variable the code reads', () => {
  const example = fs.readFileSync(`${root}/.env.example`, 'utf8');
  for (const name of VARIABLES) {
    assert.match(example, new RegExp(`^${name}=`, 'm'), `.env.example lists ${name}`);
  }
  // And nothing outside config.js reads the environment directly.
  const files = ['src/app.js', 'src/db.js', 'src/ui.js', 'src/public-url.js', 'server.js'];
  for (const file of files) {
    const text = fs.readFileSync(`${root}/${file}`, 'utf8');
    assert.ok(!text.includes('process.env'), `${file} reads the environment through src/config.js only`);
  }
});
