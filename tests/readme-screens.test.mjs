import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, root } from './helpers.mjs';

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

test('the README explains the role model, and its demo accounts really log in', async (t) => {
  // Idea 200. The README listed the sales accounts and the customer, and never
  // mentioned the branch manager or the read-only viewer - the two logins a
  // reviewer is most likely to be handed, and the two that behave least like the
  // rest. A role table that drifts from the seed is worse than none, so the
  // passwords in it are tried against the running app.
  const readme = fs.readFileSync(nodePath.join(root, 'README.md'), 'utf8');
  const start = readme.indexOf('### The role model');
  assert.ok(start > -1, 'the README has no role model section');
  const body = readme.slice(start);
  for (const role of ['`admin`', '`manager`', '`employee`', '`customer`']) {
    assert.ok(body.includes(role), `the role model names ${role}`);
  }
  assert.match(body, /reads and does not change/i, 'it says what a manager may not do');
  assert.match(body, /src\/permissions\.js/, 'and points at the one list that enforces it');

  const app = await startApp();
  t.after(() => app.close());
  const rows = [...readme.matchAll(/\| `([a-z.]+@autohub\.eg)` \| `([^`]+)` \|/g)];
  assert.ok(rows.length >= 4, 'the README lists demo accounts');
  for (const [, email, password] of rows) {
    const session = client(app.base);
    const page = await session.request('/login');
    const token = /name="_csrf" value="([^"]+)"/.exec(await page.text())[1];
    assert.ok(token, 'the login page carries a token');
    const posted = await session.request('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email, password, _csrf: token }),
    });
    assert.ok([302, 303].includes(posted.status), `${email} logs in with the password the README prints`);
  }
});

test('the screenshot the README shows is in the repository and came from the live demo', () => {
  const readme = fs.readFileSync(nodePath.join(root, 'README.md'), 'utf8');
  const images = [...readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((image) => !/^https?:/.test(image)); // a hosted picture is not a repository file
  assert.ok(images.length > 0, 'the README shows no picture at all');

  for (const image of images) {
    const file = nodePath.join(root, image);
    assert.ok(fs.existsSync(file), `the README shows ${image}, which is not in the repository`);
    assert.ok(fs.statSync(file).size > 20000, `${image} is too small to be a real capture`);
  }

  const live = readme.slice(readme.indexOf('## 13. Screenshots'));
  assert.match(live.slice(0, 1200), /autohub-f1p8\.onrender\.com/, 'the README should name the live demo the picture came from');
  assert.match(live.slice(0, 1200), /\d{1,2} \w+ 2026|\d{4}-\d{2}-\d{2}/, 'and say when it was taken');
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
