#!/usr/bin/env node
/**
 * 338: the route list, generated from the code.
 *
 *   node scripts/routes.mjs
 *
 * A hand-written list of routes goes stale the first time somebody adds one. This
 * builds the app without listening on a port, reads the table the router keeps,
 * and writes docs/routes.md. tests/routes-list.test.mjs fails when the file and
 * the code disagree.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

process.env.AUTOHUB_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ah-routes-')), 'routes.db');
const { openDatabase } = require('../src/db');
const { App, SessionStore } = require('../src/app');

const db = openDatabase({ quiet: true });
const app = new App({ db, sessions: new SessionStore(), publicDir: path.join(root, 'public') });
for (const name of ['public', 'customer', 'account', 'staff', 'admin', 'operations', 'growth', 'engage', 'commerce', 'branch', 'seo', 'api', 'insights']) {
  require(`../src/routes/${name}`)(app);
}

const AREA = (pattern) => {
  if (pattern.startsWith('/api')) return 'The API';
  if (pattern.startsWith('/staff') || pattern.startsWith('/admin')) return 'The console';
  if (pattern.startsWith('/health') || pattern.startsWith('/manifest') || pattern.startsWith('/assets')) return 'The app itself';
  return 'The shop';
};

const groups = new Map();
for (const route of app.routes) {
  const area = AREA(route.pattern);
  if (!groups.has(area)) groups.set(area, []);
  groups.get(area).push(route);
}

const lines = [
  '# Routes',
  '',
  'Every route the app registers, written by `node scripts/routes.mjs` from the router',
  'itself rather than by hand. `tests/routes-list.test.mjs` fails when this file and the',
  'code disagree, so a new route either appears here or the suite says so.',
  '',
  `**${app.routes.length} routes.**`,
  '',
];
for (const [area, routes] of [...groups.entries()].sort()) {
  lines.push(`## ${area}`, '', '| Method | Path |', '| --- | --- |');
  for (const route of routes.sort((a, b) => a.pattern.localeCompare(b.pattern) || a.method.localeCompare(b.method))) {
    lines.push(`| \`${route.method}\` | \`${route.pattern}\` |`);
  }
  lines.push('');
}

fs.writeFileSync(path.join(root, 'docs/routes.md'), lines.join('\n'));
db.close();
console.log(`docs/routes.md  ${app.routes.length} routes`);
