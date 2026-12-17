import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * 499 and 500: the changelog and the handover note, rendered from the files.
 *
 * The pages read CHANGELOG.md and HANDOVER.md themselves, so what a reader sees
 * is the file. These tests hold that: every round in the file reaches the page,
 * the handover says what is unfinished, and the count of open items is read from
 * the ideas file rather than written into the page.
 */

test('the changelog page shows every round the file has', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');

  const html = await (await admin.request('/staff/changelog')).text();
  const file = fs.readFileSync(nodePath.join(root, 'CHANGELOG.md'), 'utf8');
  const rounds = [...file.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  assert.ok(rounds.length >= 3, 'the file has rounds to show');
  for (const round of rounds) {
    assert.ok(html.includes(round), `the page must carry "${round}"`);
  }
  assert.match(html, /<h1>Changelog<\/h1>/, "the file's own title is rendered as a heading");
});

test('the handover note says what is unfinished, and counts the open items live', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');

  const html = await (await admin.request('/staff/handover')).text();
  const ideas = fs.readFileSync(nodePath.join(root, 'IDEAS.md'), 'utf8');
  const open = (ideas.match(/^\[ \] /gm) || []).length;
  assert.match(html, new RegExp(`<strong>${open}</strong>`), 'the page counts the open items in the file');
  assert.match(html, /Not finished/, 'and the note lists what is not finished');
  assert.match(html, /Waiting on somebody else/, 'and what is waiting on someone else');
  assert.match(html, /Restore from a backup/, 'with the honest gaps named');
});

test('both pages need a sign-in', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const anonymous = client(app.base);
  for (const path of ['/staff/changelog', '/staff/handover']) {
    const out = await anonymous.request(path);
    assert.equal(out.status, 303, `${path} sends a visitor to the login page`);
  }
});
