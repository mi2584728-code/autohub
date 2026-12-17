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
  /* 299: the sheet uses the app's own print button (data-print, handled in
     app.js) rather than an inline window.print(). */
  assert.ok(page.includes('data-print'), 'the button prints the page');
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


/* --- 194: the ticks come back ------------------------------------------------ */

function csrfOf(html) {
  const m = html.match(/name="_csrf"\s+value="([^"]+)"/) || html.match(/value="([^"]+)"\s+name="_csrf"/);
  return m ? m[1] : '';
}

async function saveCount(app, admin, branchId, tickedIds, note) {
  const page = await (await admin.request('/staff/inventory/count')).text();
  const body = new URLSearchParams({ _csrf: csrfOf(page), branch: String(branchId), note: note || '' });
  for (const id of tickedIds) body.append('seen', String(id));
  return admin.request('/staff/inventory/count', { method: 'POST', body });
}

test('saving a count stores one line per car and lists the cars nobody saw', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').get();
  const cars = app.db
    .prepare('SELECT CarID, Brand, Model FROM Car WHERE BranchID = ? AND DeletedAt IS NULL ORDER BY Brand, Model LIMIT 3')
    .all(branch.BranchID);
  const seenIds = cars.slice(0, 2).map((car) => car.CarID);
  const missing = cars[2];

  const response = await saveCount(app, admin, branch.BranchID, seenIds, 'الرف العلوي فاضي');
  assert.equal(response.status, 303, 'the count is accepted');

  const header = app.db.prepare('SELECT * FROM StockCount WHERE BranchID = ? ORDER BY CountID DESC').get(branch.BranchID);
  assert.ok(header, 'a count header is written');
  assert.ok(header.CountedAt, 'with a time');
  assert.ok(header.CountedBy, 'and who counted');
  assert.equal(header.Note, 'الرف العلوي فاضي', 'and the note');
  const total = app.db
    .prepare('SELECT COUNT(*) AS n FROM Car WHERE BranchID = ? AND DeletedAt IS NULL')
    .get(branch.BranchID).n;
  assert.equal(header.CarsCount, total, 'the header counts every car on the sheet');
  assert.equal(header.SeenCount, 2, 'and how many were ticked');
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM StockCountLine WHERE CountID = ?').get(header.CountID).n,
    total,
    'one line per car, ticked or not',
  );

  const page = await (await admin.request(`/staff/inventory/count/${header.CountID}`)).text();
  assert.ok(page.includes('الفرق'), 'the page has a differences card');
  assert.ok(page.includes(`${missing.Brand} ${missing.Model}`), 'the unticked car is listed');
  assert.ok(page.includes('مش موجودة'), 'with a not-seen label');
  assert.ok(page.includes('٢ من'), 'and the seen count reads in Arabic digits');
  assert.ok(!page.includes(`${cars[0].Brand} ${cars[0].Model}`), 'a car that was ticked is not a difference');
  assert.ok(page.includes('الرف العلوي فاضي'), 'the note is on the record');
});

test('a count with everything ticked says there is no difference', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').get();
  const ids = app.db
    .prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL')
    .all(branch.BranchID)
    .map((row) => row.CarID);

  await saveCount(app, admin, branch.BranchID, ids, '');
  const header = app.db.prepare('SELECT * FROM StockCount ORDER BY CountID DESC').get();
  const page = await (await admin.request(`/staff/inventory/count/${header.CountID}`)).text();
  assert.ok(page.includes('مفيش فرق'), 'the badge says nothing is missing');
  assert.ok(page.includes('كل اللي على الورقة اتعلّم عليه.'), 'and the page says so in a sentence');
});

test('another branch cannot open the count', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').get();
  await saveCount(app, admin, branch.BranchID, [], '');
  const header = app.db.prepare('SELECT * FROM StockCount ORDER BY CountID DESC').get();

  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const own = app.db
    .prepare('SELECT e.BranchID FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID WHERE sa.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const response = await sales.request(`/staff/inventory/count/${header.CountID}`);
  if (Number(own) === Number(branch.BranchID)) {
    assert.equal(response.status, 200, 'the same branch may read it');
  } else {
    assert.equal(response.status, 403, 'a different branch is refused');
  }
});

/* --- 195: the dashboard note ------------------------------------------------- */

function countNote(html) {
  const at = html.indexOf('الجرد مستني');
  if (at < 0) return null;
  const end = html.indexOf('</section>', at);
  return html.slice(at, end);
}

test('a branch that has never been counted says so on the dashboard', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff')).text();
  const note = countNote(page);
  assert.ok(note, 'the dashboard carries the count note');
  assert.ok(note.includes('الفرع ده لسه ما اتجردش ولا مرة.'), 'and says a branch was never counted');
  assert.ok(!/آخر جرد كان قبل/.test(note), 'without claiming it is merely late');
});

test('counting the branch clears the note, and an old count brings it back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branches = app.db.prepare('SELECT BranchID FROM Branch WHERE ClosedAt IS NULL').all();
  for (const branch of branches) {
    const ids = app.db
      .prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL')
      .all(branch.BranchID)
      .map((row) => row.CarID);
    if (ids.length) await saveCount(app, admin, branch.BranchID, ids, '');
  }
  const after = await (await admin.request('/staff')).text();
  assert.equal(countNote(after), null, 'a fresh count leaves nothing to nag about');

  /* Backdate one branch's count past its own interval. */
  const target = app.db.prepare('SELECT BranchID, CountEveryDays FROM Branch WHERE ClosedAt IS NULL ORDER BY BranchID').get();
  const old = new Date(Date.now() - (Number(target.CountEveryDays) + 3) * 86400000).toISOString().slice(0, 16).replace('T', ' ');
  app.db.prepare('UPDATE StockCount SET CountedAt = ? WHERE BranchID = ?').run(old, target.BranchID);

  const late = await (await admin.request('/staff')).text();
  const note = countNote(late);
  assert.ok(note, 'an old count brings the note back');
  assert.ok(/آخر جرد كان قبل/.test(note), 'and it says how long ago the count was');
  assert.ok(!note.includes('الفرع ده لسه ما اتجردش ولا مرة.'), 'the never-counted line is gone');
});

test('the interval comes from the branch, not from the code', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db
    .prepare(
      `SELECT BranchID, Name FROM Branch
       WHERE ClosedAt IS NULL AND BranchID IN (SELECT BranchID FROM Car WHERE DeletedAt IS NULL)
       ORDER BY BranchID`,
    )
    .get();
  const ids = app.db
    .prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL')
    .all(branch.BranchID)
    .map((row) => row.CarID);
  assert.ok(ids.length > 0, 'the branch has cars to count');
  await saveCount(app, admin, branch.BranchID, ids, '');
  assert.ok(
    app.db.prepare('SELECT COUNT(*) AS n FROM StockCount WHERE BranchID = ?').get(branch.BranchID).n > 0,
    'the count was stored',
  );

  /* Two days old: inside a week, past a daily interval. */
  const old = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 16).replace('T', ' ');
  app.db.prepare('UPDATE StockCount SET CountedAt = ? WHERE BranchID = ?').run(old, branch.BranchID);
  app.db.prepare('UPDATE Branch SET CountEveryDays = 7 WHERE BranchID = ?').run(branch.BranchID);
  const weekly = countNote(await (await admin.request('/staff')).text());
  app.db.prepare('UPDATE Branch SET CountEveryDays = 1 WHERE BranchID = ?').run(branch.BranchID);
  const daily = countNote(await (await admin.request('/staff')).text());

  assert.ok(
    !weekly || !weekly.includes('آخر جرد كان قبل'),
    'a branch counted two days ago is inside a weekly interval, so nothing reads as late',
  );
  assert.ok(daily && daily.includes('آخر جرد كان قبل يومين'), 'the same branch is due once its interval is a day');
});

test('the difference list asks for no density or column controls', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch WHERE ClosedAt IS NULL ORDER BY BranchID').get();
  const ids = app.db
    .prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL')
    .all(branch.BranchID)
    .map((row) => row.CarID);
  await saveCount(app, admin, branch.BranchID, ids.slice(0, 1), '');
  const header = app.db.prepare('SELECT * FROM StockCount ORDER BY CountID DESC').get();
  const page = await (await admin.request(`/staff/inventory/count/${header.CountID}`)).text();
  assert.ok(page.includes('data-no-tools'), 'the difference table opts out of the table toolbar');
});

test('saving a full branch is one fast write, not one commit per car', async (t) => {
  // The save used to write a line per car, each its own commit: a branch of six
  // hundred cars took seven to twelve seconds. The lines now go in as a few
  // multi-row inserts inside one transaction. The bound is generous - the old
  // shape could not come near it - so this catches the regression without
  // turning a slow machine into a failure.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const branch = app.db.prepare('SELECT BranchID FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').get();
  const cars = app.db.prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL').all(branch.BranchID);
  assert.ok(cars.length > 100, 'the branch has a full sheet to save');

  const started = Date.now();
  const response = await saveCount(app, admin, branch.BranchID, cars.slice(0, 5).map((car) => car.CarID));
  const took = Date.now() - started;
  assert.equal(response.status, 303, 'the count is accepted');
  assert.ok(took < 2000, `a full branch saves in one go (took ${took}ms)`);

  const header = app.db.prepare('SELECT * FROM StockCount WHERE BranchID = ? ORDER BY CountID DESC').get(branch.BranchID);
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM StockCountLine WHERE CountID = ?').get(header.CountID).n,
    cars.length,
    'and every car still has its line',
  );
  assert.equal(header.SeenCount, 5, 'with the ticked ones counted');
});
