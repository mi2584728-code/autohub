import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, root } from './helpers.mjs';

/**
 * Idea 76: the README maps each screen to the requirement it answers.
 *
 * The table is only worth having if the addresses in it are real. This test
 * takes every path the table lists and asks the running app for it: a renamed
 * route, a screen that was dropped, or a path typed with the wrong spelling
 * fails here instead of in front of a reviewer.
 */

function section() {
  const readme = fs.readFileSync(nodePath.join(root, 'README.md'), 'utf8');
  const start = readme.indexOf('## 4. Which screen answers which requirement');
  assert.ok(start > -1, 'the README has no screen-to-requirement section');
  const rest = readme.slice(start + 3);
  const end = rest.indexOf('\n## ');
  return end > -1 ? rest.slice(0, end) : rest;
}

function paths() {
  // Only the address column of each row, so a path named in the prose beside it
  // is not mistaken for a screen.
  const found = new Set();
  for (const line of section().split('\n')) {
    if (!line.startsWith('|')) continue;
    const columns = line.split('|');
    if (columns.length < 4) continue;
    for (const match of columns[2].matchAll(/`(\/[^`]*)`/g)) {
      const value = match[1];
      if (value.includes('<') || value.includes(':') || value.includes(' ')) continue;
      found.add(value);
    }
  }
  return [...found];
}

test('the table covers every screen the app has an audience for', () => {
  const list = paths();
  assert.ok(list.length >= 30, `the table lists only ${list.length} screens`);
  const text = section();
  for (const entity of ['Branch', 'Employee', 'Customer', 'Car', 'Sale', 'TestDrive', 'Maintenance']) {
    assert.match(text, new RegExp(`\\b${entity}\\b`), `the table never mentions the ${entity} entity`);
  }
  for (const audience of ['Anyone', 'customer', 'Staff', 'owner']) {
    assert.ok(text.includes(audience), `the table has no section for ${audience}`);
  }
});

test('every address in the table is a real route', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  for (const pathname of paths()) {
    const response = await fetch(`${app.base}${pathname}`, { redirect: 'manual' });
    assert.notEqual(response.status, 404, `${pathname} is in the README but the app has no such route`);
    assert.ok(response.status < 500, `${pathname} answered ${response.status}`);
  }
});
