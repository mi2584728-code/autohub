import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, root } from './helpers.mjs';

/**
 * 408: the five-minute demo script.
 *
 * A script that sends somebody to a page that does not exist, or names a login
 * that has been renamed, is worse than no script: it fails in front of the
 * audience. So the beats have to add up to five minutes, the addresses have to
 * be real, and the accounts have to be ones the demo actually has.
 */

const doc = fs.readFileSync(nodePath.join(root, 'docs', 'DEMO-SCRIPT.md'), 'utf8');

const beats = [...doc.matchAll(/^### (\d):(\d\d) - (\d):(\d\d) (.+)$/gm)].map((m) => ({
  from: Number(m[1]) * 60 + Number(m[2]),
  to: Number(m[3]) * 60 + Number(m[4]),
  title: m[5],
}));

test('the beats run one after another and end at five minutes', () => {
  assert.ok(beats.length >= 6, `the script has ${beats.length} beats`);
  assert.equal(beats[0].from, 0, 'it opens at 0:00');
  for (let i = 1; i < beats.length; i += 1) {
    assert.equal(beats[i].from, beats[i - 1].to, `"${beats[i].title}" starts where the beat before it ended`);
  }
  assert.equal(beats[beats.length - 1].to, 300, 'and the last one ends at 5:00');
});

test('every address the script sends you to is a page the app serves', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const patterns = new Set(app.instance.routes.filter((r) => r.method === 'GET').map((r) => r.pattern));
  const named = new Set([...doc.matchAll(/`(\/[a-z][a-z0-9/-]*)`/g)].map((m) => m[1]));
  assert.ok(named.size >= 3, `the script names ${named.size} addresses`);
  const missing = [];
  for (const path of named) {
    const asId = path.replace(/\d+/g, ':id');
    if (!patterns.has(path) && !patterns.has(asId)) missing.push(path);
  }
  assert.deepEqual(missing, [], `these addresses are not routes: ${missing.join(', ')}`);
});

test('every login the script names is an account the demo has', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const emails = new Set([...doc.matchAll(/`([a-z.]+@autohub\.eg)`/g)].map((m) => m[1]));
  assert.ok(emails.size >= 4, `the script names ${emails.size} logins`);
  for (const email of emails) {
    const staff = app.db.prepare('SELECT Email FROM StaffAccount WHERE Email = ?').get(email);
    const customer = app.db.prepare('SELECT Email FROM Customer WHERE Email = ?').get(email);
    assert.ok(staff || customer, `${email} is an account in the demo data`);
  }
});

test('the one-click buttons it tells you to press are on the login page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const page = await (await client(app.base).request('/login')).text();
  for (const label of ['ادخل كمدير', 'ادخل كموظف مبيعات', 'ادخل كعميل', 'ادخل في جولة للقراءة بس', 'ادخل كضيف']) {
    assert.ok(page.includes(label), `the login page offers ${label}`);
    assert.ok(doc.includes(label), `and the script tells you to press it: ${label}`);
  }
});

test('it says what the demo does not do', () => {
  assert.match(doc, /takes no real payment/i, 'no real payment');
  assert.match(doc, /sends no email or SMS/i, 'nothing is sent out');
  assert.match(doc, /sample data/i, 'and the data is sample data');
});

test('there is a one-line-per-screen table, and it covers the tour', () => {
  const table = /## One line per screen([\s\S]*)$/.exec(doc);
  assert.ok(table, 'the short list is at the end of the script');
  const rows = [...table[1].matchAll(/^\| ([^|]+) \| "([^"]+)" \|$/gm)];
  assert.ok(rows.length >= 8, `the table has ${rows.length} screens`);
  for (const [, screen, line] of rows) {
    assert.ok(screen.trim().length > 2, 'every row names a screen');
    assert.ok(line.trim().split(' ').length >= 6, `"${screen}" has a sentence to say, not a label`);
  }
  const screens = rows.map(([, screen]) => screen);
  assert.ok(screens.some((s) => s.includes('/cars')), 'the catalogue is in it');
  assert.ok(screens.some((s) => s.includes('/admin/demo')), 'and the demo page');
});
