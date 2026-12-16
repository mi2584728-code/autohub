import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 246: one page that counts every gap in the records.
 *
 * The counts are checked against the database, and a gap that is created must
 * move its own row and no other.
 */

const arabicToNumber = (text) =>
  Number(String(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d]/g, ''));

function gapRows(html) {
  const start = html.indexOf('إيه الناقص');
  assert.ok(start >= 0, 'the data health card is on the page');
  const block = html.slice(start, html.indexOf('</section>', start));
  return [...block.matchAll(/<tr>\s*<td>([^<]+)<\/td>\s*<td class="num">([^<]+)<\/td>\s*<td><a class="btn[^"]*" href="([^"]+)"/g)].map((m) => ({
    label: m[1],
    count: arabicToNumber(m[2]),
    href: m[3],
  }));
}

test('only staff can open it, and the sidebar links to it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const anonymous = client(app.base);
  const out = await anonymous.request('/staff/data-health');
  assert.equal(out.status, 303, 'a visitor is sent to the login page');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await admin.request('/staff/data-health');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('/staff/data-health'), 'the sidebar links to the page');
});

test('each gap is counted and links to its report', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const rows = gapRows(await (await admin.request('/staff/data-health')).text());
  assert.equal(rows.length, 5, 'five kinds of gap');

  const noPhoto = app.db
    .prepare("SELECT COUNT(*) AS n FROM Car c WHERE c.DeletedAt IS NULL AND c.Status <> 'Sold' AND NOT EXISTS (SELECT 1 FROM CarPhoto p WHERE p.CarID = c.CarID)")
    .get().n;
  assert.equal(rows[0].count, Number(noPhoto), 'the photo count matches the database');
  for (const row of rows) assert.match(row.href, /^\/(staff)\//, `the row for ${row.label} links somewhere real`);
});

test('a new gap moves its own row', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const before = gapRows(await (await admin.request('/staff/data-health')).text());

  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  app.db
    .prepare("INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES ('Gapcar', 'Test', 2024, 'Grey', 0, 'Available', ?)")
    .run(branch.id);

  const after = gapRows(await (await admin.request('/staff/data-health')).text());
  assert.equal(after[1].count, before[1].count + 1, 'the no-price row counts the new car');
  assert.equal(after[0].count, before[0].count + 1, 'and it has no photo either');
  assert.equal(after[3].count, before[3].count, 'while the phone row does not move');
});
