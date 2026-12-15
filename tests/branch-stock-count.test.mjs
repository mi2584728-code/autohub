import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 167: how much stock sits in each branch, on the dashboard.
 *
 * A branch manager opens the console to answer one question first: what is in my
 * branch. The card counts each branch's cars by status, so the numbers are the
 * database's numbers and each row is that branch alone. The page reads in
 * Arabic, so the rows are matched by their order rather than by the branch name.
 */

function stockRows(html) {
  const at = html.indexOf('المخزون حسب الفرع');
  assert.ok(at > -1, 'the card reads in Arabic');
  const end = html.indexOf('</table>', at);
  const body = html.slice(html.indexOf('<tbody>', at), end);
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/class="num">([\d,]+)</g)].map((m) => Number(m[1].replace(/,/g, ''))),
  );
}

test('the dashboard counts each branch on its own', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff')).text();

  const branches = app.db.prepare('SELECT BranchID, Name FROM Branch ORDER BY Name').all();
  assert.ok(branches.length >= 3, 'the demo data has several branches');

  const expected = branches.map((branch) => {
    const counts = app.db
      .prepare(
        `SELECT
           SUM(CASE WHEN Status = 'Available' THEN 1 ELSE 0 END) AS Available,
           SUM(CASE WHEN Status = 'Reserved' THEN 1 ELSE 0 END) AS Reserved,
           SUM(CASE WHEN Status = 'In Maintenance' THEN 1 ELSE 0 END) AS Workshop,
           COUNT(*) AS Total
         FROM Car WHERE BranchID = ? AND DeletedAt IS NULL`,
      )
      .get(branch.BranchID);
    return [Number(counts.Available || 0), Number(counts.Reserved || 0), Number(counts.Workshop || 0), Number(counts.Total || 0)];
  });

  assert.deepEqual(stockRows(page), expected, 'each branch shows its own available, reserved, workshop and total');
});

test('the branch rows add up to the whole stock', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff')).text();

  const rows = stockRows(page);
  const shown = rows.reduce((sum, row) => sum + (row[3] || 0), 0);
  const total = app.db.prepare('SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL').get().n;
  assert.equal(shown, total, 'every car sits in exactly one branch row');
});
