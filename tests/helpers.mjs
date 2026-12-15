/**
 * Test harness: starts the whole application on a free port, on a throwaway
 * database, so every test file gets a clean showroom to work with.
 *
 * The app is plain CommonJS; the tests are ES modules run by `node --test`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Start the app on port 0 (a free port) with a fresh seeded database. */
export async function startApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autohub-test-'));
  process.env.AUTOHUB_DB = path.join(dir, 'test.db');

  const { openDatabase } = require('../src/db');
  const { App, SessionStore } = require('../src/app');
  const db = openDatabase({ quiet: true });
  const app = new App({
    db,
    sessions: new SessionStore(),
    publicDir: path.join(root, 'public'),
  });
  for (const name of ['public', 'customer', 'account', 'staff', 'admin', 'operations', 'growth', 'engage', 'commerce', 'branch', 'seo', 'api', 'insights']) {
    require(`../src/routes/${name}`)(app);
  }

  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    base,
    db,
    // The App instance itself, for the few tests that need its own state
    // (the waking-up window is measured from when it was built).
    instance: app,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** A number as the page writes it: Arabic digits, commas and all. */
export function toNumber(text) {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const latin = String(text).replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
  return Number(latin.replace(/[^0-9.]/g, ''));
}

/** A tiny cookie-aware client, so a test can log in like a browser. */
export function client(base) {
  const jar = new Map();
  async function request(pathname, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (jar.size) headers.cookie = [...jar].map(([key, value]) => `${key}=${value}`).join('; ');
    const response = await fetch(`${base}${pathname}`, { redirect: 'manual', ...options, headers });
    for (const cookie of response.headers.getSetCookie ? response.headers.getSetCookie() : []) {
      const [pair] = cookie.split(';');
      const at = pair.indexOf('=');
      jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return response;
  }
  return { request, jar };
}

function csrfFrom(html) {
  const found = /name="_csrf"\s+value="([^"]+)"/.exec(html);
  if (!found) throw new Error('no CSRF token in the page');
  return found[1];
}

/** Log in through the real form, exactly as a person would. */
export async function login(base, email, password) {
  const session = client(base);
  const page = await session.request('/login');
  const token = csrfFrom(await page.text());
  const body = new URLSearchParams({ email, password, _csrf: token });
  const response = await session.request('/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (![302, 303].includes(response.status)) throw new Error(`login failed: ${response.status}`);
  return session;
}

/**
 * Switch a session to English.
 *
 * A new visitor lands on the Arabic site, which is what the showroom wants; the
 * tests that check English wording ask for English first, through the same
 * switch a person uses in the header.
 */
export async function useEnglish(session) {
  await session.request('/language?lang=en&next=%2F');
  return session;
}

export const ACCOUNTS = {
  admin: { email: 'admin@autohub.eg', password: 'Admin@123' },
  sales: { email: 'karim@autohub.eg', password: 'Sales@123' },
  manager: { email: 'manager@autohub.eg', password: 'Manager@123' },
  customer: { email: 'customer@autohub.eg', password: 'Customer@123' },
};

/** Fetch a JSON API token. */
export async function apiToken(base, email, password) {
  const response = await fetch(`${base}/api/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  return body.token;
}
