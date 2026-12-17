'use strict';
/**
 * The environment, read once.
 *
 * Every setting the app takes from outside lives here and nowhere else, so the
 * list of things a deployment has to set is one file, and a value that is wrong
 * fails at start-up with the name of the variable instead of a strange failure
 * three pages later. .env.example carries the same names.
 */

function fail(name, value, expected) {
  throw new Error(`Auto Hub: ${name} is set to "${value}", which is not ${expected}. Fix it in the environment, or unset it to take the default.`);
}

function wholeNumber(name, value, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    fail(name, value, `a whole number between ${min} and ${max}`);
  }
  return parsed;
}

function read(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    fail('NODE_ENV', nodeEnv, 'one of development, test or production');
  }
  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: wholeNumber('PORT', env.PORT, 3000, { min: 1, max: 65535 }),
    host: env.HOST || '0.0.0.0',
    dbPath: env.AUTOHUB_DB || '',
    publicUrl: String(env.AUTOHUB_PUBLIC_URL || '').trim().replace(/\/+$/, ''),
    demo: env.AUTOHUB_DEMO === '1',
    logRequests: env.AUTOHUB_LOG !== 'off',
    slowQueryMs: wholeNumber('AUTOHUB_SLOW_QUERY_MS', env.AUTOHUB_SLOW_QUERY_MS, 50),
    slowQueries: env.AUTOHUB_SLOW_QUERIES !== 'off' && nodeEnv !== 'production',
  };
}

/* Two settings are read when they are used rather than once: the database file
   and the public address are set by a test (and by a deployment that fills the
   environment late), and a value captured at load time would ignore them. The
   rest are read once and validated. */
const snapshot = read();
const config = {
  ...snapshot,
  get dbPath() {
    return process.env.AUTOHUB_DB || '';
  },
  get publicUrl() {
    return String(process.env.AUTOHUB_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  },
};

module.exports = { config, read, VARIABLES: ['NODE_ENV', 'PORT', 'HOST', 'AUTOHUB_DB', 'AUTOHUB_PUBLIC_URL', 'AUTOHUB_DEMO', 'AUTOHUB_LOG', 'AUTOHUB_SLOW_QUERY_MS', 'AUTOHUB_SLOW_QUERIES'] };
