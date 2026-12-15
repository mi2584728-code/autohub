import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS, toNumber } from './helpers.mjs';

/**
 * 193: the stock count sheet.
 *
 * A count is done with a pen, so the page has to be a sheet a person can print
 * and carry: every car at one branch, in a fixed order, with an empty box beside
 * it. The system's job here is only to say what it believes it has. Reading the
 * ticks back is 194.
 */

function sheetRows(html) {
  const at = html.indexOf('ورقة الجرد');
  assert.ok(at > -1, 'the sheet reads in Arabic');
  const body = html.slice(html.indexOf('<tbody>', at), html.indexOf('</tbody>', at));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) => ({
    cells: [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => cell[1].replace(/<[^>]+>/g, '').trim()),
    ticked: row[1].includes('tick-box'),
  }));
}

function countLine(html) {
  const m = html.match(/([٠-٩]+) عربية على الورقة|([٠-٩]+) عربيتين على الورقة|([٠-٩]+) عربيات على الورقة/);
  return m ? toNumber(m[1] || m[2] || m[3]) : null;
}

test('the sheet lists every car at one branch, with a box beside each', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').get();
  const page = await (await admin.request(`/staff/inventory/count?branch=${branch.BranchID}`)).text();

  const rows = sheetRows(page);
  const expected = app.db
    .prepare('SELECT Brand, Model, Year FROM Car WHERE BranchID = ? AND DeletedAt IS NULL ORDER BY Brand, Model')
    .all(branch.BranchID);
  assert.ok(expected.length > 0, 'the branch has cars');
  assert.equal(rows.length, expected.length, 'one row per car at that branch');
  assert.equal(countLine(page), expected.length, 'the count agrees with the rows');
  assert.ok(rows.every((row) => row.ticked), 'every row has an empty box to tick');

  const elsewhere = app.db
    .prepare('SELECT Brand, Model FROM Car WHERE BranchID <> ? AND DeletedAt IS NULL LIMIT 1')
    .get(branch.BranchID);
  const names = rows.map((row) => row.cells[1]);
  assert.ok(!names.includes(`${elsewhere.Brand} ${elsewhere.Model}`), "another branch's car is not on the sheet");
});

test('a salesperson gets their own branch, even when the address bar asks for another', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const own = app.db
    .prepare('SELECT e.BranchID FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID WHERE sa.Email = ?')
    .get(ACCOUNTS.sales.email);
  const other = app.db.prepare('SELECT BranchID FROM Branch WHERE BranchID <> ? ORDER BY BranchID').get(own.BranchID);

  const page = await (await sales.request(`/staff/inventory/count?branch=${other.BranchID}`)).text();
  const expected = app.db
    .prepare('SELECT COUNT(*) AS n FROM Car WHERE BranchID = ? AND DeletedAt IS NULL')
    .get(own.BranchID).n;
  assert.equal(sheetRows(page).length, expected, "the salesperson's sheet is their own branch");
});

test('the sheet prints: the paper carries the boxes and the signature line, the screen carries the buttons', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/inventory/count')).text();

  assert.ok(page.includes('print-sheet'), 'the sheet uses the print layout');
  assert.ok(page.includes('class="print-toolbar no-print"'), 'the print button stays off the paper');
  assert.ok(page.includes('عدّها:') && page.includes('التوقيع:'), 'there is somewhere to sign');
  assert.ok(page.includes('window.print()'), 'the button prints the page');
  const english = ['Stock count sheet', 'Print the sheet', 'Tick every car you see on the floor.', 'Counted by', 'Signature', 'Seen']
    .filter((word) => page.includes(word));
  assert.deepEqual(english, [], 'no English is left on the rendered sheet');
});

test('the inventory page offers the sheet', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/inventory')).text();
  assert.ok(page.includes('href="/staff/inventory/count"'), 'there is a link to the count sheet');
  assert.ok(page.includes('اطبع ورقة الجرد'), 'and it reads in Arabic');
});
