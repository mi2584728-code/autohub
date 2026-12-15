import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 185: a who-is-on-duty line on the dashboard.
 *
 * The button on the dashboard puts the signed-in person's name at the top of
 * the console, with the time their shift started. Pressing it again closes the
 * shift. One person is on duty once, and a colleague's name shows on the branch
 * they belong to.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  return { app, sales, admin };
}

const press = async (session) => {
  const page = await (await session.request('/staff')).text();
  return session.request('/staff/duty', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page) }) });
};

test('the button puts the person on duty, and the dashboard says who is there', async (t) => {
  const { app, sales } = await ready(t);

  const before = await (await sales.request('/staff')).text();
  assert.ok(before.includes('مين في الخدمة دلوقتي'), 'the card is on the dashboard, in Arabic');
  assert.ok(before.includes('مفيش حد في الخدمة دلوقتي'), 'and it says nobody is on duty');
  assert.ok(before.includes('أنا في الخدمة'), 'with the button to say you are here');

  const press1 = await press(sales);
  assert.equal(press1.status, 303, 'pressing it sends the reader back to the dashboard');
  const open = app.db.prepare('SELECT * FROM ShiftDuty WHERE EndedAt IS NULL').all();
  assert.equal(open.length, 1, 'one open shift on file');
  assert.equal(open[0].BranchID, 1, 'on the branch the person belongs to');

  const after = await (await sales.request('/staff')).text();
  assert.ok(after.includes('كريم عادل'), 'the dashboard carries the name');
  assert.match(after, /في الخدمة من ١?[٠-٩]{1,2}:[٠-٩]{2} [صم]/, 'and the time the shift started, in Arabic digits');
  assert.ok(after.includes('خلصت ورديتي'), 'the button now offers to close the shift');
});

test('pressing it again closes the shift instead of piling up rows', async (t) => {
  const { app, sales } = await ready(t);
  await press(sales);
  await press(sales);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftDuty').get().n, 1, 'still one row');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftDuty WHERE EndedAt IS NULL').get().n, 0, 'and it is closed');

  const page = await (await sales.request('/staff')).text();
  assert.ok(page.includes('مفيش حد في الخدمة دلوقتي'), 'the line is back to nobody');
  assert.ok(!/class="duty-person"/.test(page), 'and no name is left on the duty line');
});

test('a colleague on duty shows on their own branch only', async (t) => {
  const { app, sales, admin } = await ready(t);
  await press(sales);

  const adminHome = await (await admin.request('/staff')).text();
  assert.ok(adminHome.includes('كريم عادل'), 'the admin sees who is on duty across branches');

  /* The second branch's own console does not show the first branch's name. */
  const salmaId = app.db.prepare('SELECT EmployeeID FROM Employee WHERE Name = ?').get('سلمى يوسف').EmployeeID;
  app.db.prepare('INSERT INTO ShiftDuty (StaffID, BranchID, StartedAt, EndedAt) VALUES (?, 2, ?, NULL)').run(
    salmaId,
    '2026-12-15 09:00:00',
  );
  const salma = await login(app.base, 'salma@autohub.eg', 'Sales@123');
  const salmaHome = await (await salma.request('/staff')).text();
  assert.match(salmaHome, /class="duty-person"><strong>سلمى يوسف<\/strong>/, 'branch two sees its own person');
  assert.ok(!salmaHome.includes('كريم عادل'), 'and not the other branch\'s');
});
