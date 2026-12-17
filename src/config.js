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

/* The values are read when they are used, not captured at load. A test sets
   AUTOHUB_DB and AUTOHUB_DEMO inside the test body, and a deployment may fill
   the environment late; a snapshot taken when the module happened to load would
   quietly ignore both. read() still runs once at load, so a value that is wrong
   fails at start-up rather than on the page that first asks for it. */
const checked = read();
const config = {
  get nodeEnv() { return process.env.NODE_ENV || 'development'; },
  get isProduction() { return this.nodeEnv === 'production'; },
  get port() { return wholeNumber('PORT', process.env.PORT, 3000, { min: 1, max: 65535 }); },
  get host() { return process.env.HOST || '0.0.0.0'; },
  get dbPath() { return process.env.AUTOHUB_DB || ''; },
  get publicUrl() { return String(process.env.AUTOHUB_PUBLIC_URL || '').trim().replace(/\/+$/, ''); },
  get demo() { return process.env.AUTOHUB_DEMO === '1'; },
  /* 489: the whole demo is kept out of search engines, rather than a page-by-page
     list of which ones a crawler may read. A seeded fake showroom indexed as a
     real business in Alexandria is a reputational problem, and one-click demo
     logins should not be findable. This is the owner's call, taken 17 Dec:
     AUTOHUB_NOINDEX=0 is the way back if a real site is ever served from here. */
  get noindex() { return process.env.AUTOHUB_NOINDEX !== '0'; },
  get logRequests() { return process.env.AUTOHUB_LOG !== 'off'; },
  get slowQueryMs() { return wholeNumber('AUTOHUB_SLOW_QUERY_MS', process.env.AUTOHUB_SLOW_QUERY_MS, 50); },
  get slowQueries() { return process.env.AUTOHUB_SLOW_QUERIES !== 'off' && this.nodeEnv !== 'production'; },
  /* What read() saw at load, kept so a test can assert the defaults. */
  atLoad: checked,
};

module.exports = { config, read, VARIABLES: ['NODE_ENV', 'PORT', 'HOST', 'AUTOHUB_DB', 'AUTOHUB_PUBLIC_URL', 'AUTOHUB_DEMO', 'AUTOHUB_LOG', 'AUTOHUB_SLOW_QUERY_MS', 'AUTOHUB_SLOW_QUERIES'] };
