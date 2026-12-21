import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * 446: the console on a wall screen.
 *
 * A screen on the workshop wall, read from across the room: the branch's counts
 * in large type on a dark ground, refreshing itself every minute with a meta
 * refresh so a device with no script still stays current. It carries no money,
 * and nothing on it can be changed.
 */

test('the wall shows the branch counts the database holds', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const response = await admin.request('/staff/wall');
  assert.equal(response.status, 200, 'the wall opens for staff');
  const html = await response.text();

  const available = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available'").get().n;
  assert.ok(html.includes('Cars available'), 'the first count is named');
  assert.ok(
    new RegExp(`Cars available</p><p class="wall-value">${available.toLocaleString('en-US')}<`).test(html),
    `the count is the database's: ${available}`,
  );
  assert.match(html, /<meta http-equiv="refresh" content="60">/, 'it refreshes itself every minute');
  assert.match(html, /data-theme="dark"/, 'on a dark ground, for a lit room');
  assert.doesNotMatch(html, /EGP|ج\.م/, 'and carries no money');
});

test('it is the branch in the session, not every branch', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  await sales.request('/language?lang=en&next=%2F');
  const html = await (await sales.request('/staff/wall')).text();
  const branch = app.db
    .prepare('SELECT e.BranchID, b.Name FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID JOIN Branch b ON b.BranchID = e.BranchID WHERE sa.Email = ?')
    .get(ACCOUNTS.sales.email);
  assert.ok(html.includes(branch.Name), 'the wall is titled with the branch');
  const available = app.db
    .prepare("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available' AND BranchID = ?")
    .get(branch.BranchID).n;
  const all = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available'").get().n;
  assert.notEqual(available, all, 'the branch has fewer cars than the company');
  assert.ok(html.includes(`>${available.toLocaleString('en-US')}<`), 'and the count is the branch one');
});

test('a customer cannot open the wall', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await customer.request('/staff/wall');
  assert.ok([303, 403].includes(response.status), `a customer is turned away (${response.status})`);
});

test('the page is in Arabic for an Arabic session', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/wall')).text();
  assert.ok(html.includes('عربيات متاحة'), 'the counts are named in Arabic');
  assert.ok(html.includes('بتتحدث كل دقيقة'), 'and the footer line too');
});

test('the counts are the page, not a strip at the top of it', async (t) => {
  // The wall screen hangs on a wall: the block of tiles sits in the middle of the
  // panel rather than under the header with two thirds of the screen empty below
  // it, and the header and the footer keep the top and the bottom. The tiles are
  // inside a main landmark, which is also the only landmark the page has.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/wall')).text();

  const header = html.indexOf('<header class="wall-head">');
  const main = html.indexOf('<main class="wall-main">');
  const grid = html.indexOf('<div class="wall-grid">');
  const foot = html.indexOf('<footer class="wall-foot">');
  assert.ok(header > -1 && main > header, 'the header comes first');
  assert.ok(grid > main, 'and the tiles are inside the main landmark');
  assert.ok(foot > grid, 'with the footer after them');
  assert.equal((html.match(/<main/g) || []).length, 1, 'one main landmark');
});

test('the number grows with the panel it is on', async (t) => {
  // 64px is comfortable on a laptop and a footnote on a 1080p television read
  // from three metres. The tile is its own container, so the number is a share of
  // the tile: it grows with the screen and cannot outgrow the tile holding it.
  const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
  const value = /\.wall-value \{([^}]*)\}/.exec(css);
  assert.ok(value, 'the value rule is there');
  assert.match(value[1], /font-size: clamp\([^)]*cqw[^)]*\)/, 'sized against the tile, not the page');
  assert.match(value[1], /font-size: clamp\([^)]*vw[^)]*\)/, 'with a viewport fallback for a browser without container queries');
  assert.match(css, /\.wall-stat \{[^}]*container-type: inline-size/, 'the tile is the container');
  assert.match(css, /@media screen and \(min-width: 1100px\) \{\s*\.wall-grid \{ grid-template-columns: repeat\(3, 1fr\); \}/, 'a wide screen gets three columns, not five thin ones');
  assert.doesNotMatch(css, /\.wall-foot \{ margin-top: auto/, 'the footer is placed by the layout, not by a margin that pushes the tiles to the top');
});
