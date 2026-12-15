import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 183: one note a day, per branch.
 *
 * The person on the desk writes what the next one needs to know. Saving twice in
 * a day replaces the note rather than piling up rows, the dashboard shows it to
 * whoever opens the console next, and everything reads in Arabic.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  return { app, sales, admin };
}

test('a note is written, shown on the dashboard, and replaced the same day', async (t) => {
  const { app, sales } = await ready(t);
  const page = await (await sales.request('/staff/shift-note')).text();
  assert.ok(page.includes('ملاحظة الشيفت'), 'the page is Arabic');

  const first = await sales.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), note: 'الونش عطلان في الورشة' }),
  });
  assert.equal(first.status, 303, 'saving sends the reader back to the page');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n, 1, 'one note on file');

  const again = await (await sales.request('/staff/shift-note')).text();
  assert.ok(again.includes('الونش عطلان في الورشة'), 'the note is on the page');
  assert.ok(again.includes('احفظ الملاحظة'), 'and the button offers to save it again');

  await sales.request('/staff/shift-note', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(again), note: 'الونش رجع شغال' }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n, 1, 'still one note, not two');
  assert.equal(app.db.prepare('SELECT Note FROM ShiftNote').get().Note, 'الونش رجع شغال', 'with the newer text');

  const dashboard = await (await sales.request('/staff')).text();
  assert.ok(dashboard.includes('ملاحظة شيفت النهاردة'), 'the dashboard carries the note card, in Arabic');
  assert.ok(dashboard.includes('الونش رجع شغال'), 'with what the last shift wrote');
});

test('an empty note clears the day', async (t) => {
  const { app, sales } = await ready(t);
  const page = await (await sales.request('/staff/shift-note')).text();
  await sales.request('/staff/shift-note', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page), note: 'حاجة' }) });
  const again = await (await sales.request('/staff/shift-note')).text();
  await sales.request('/staff/shift-note', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(again), note: '' }) });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote').get().n, 0, 'the row is gone');
});

test('each branch has its own note', async (t) => {
  const { app, sales, admin } = await ready(t);
  const salesBranch = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  const otherBranch = app.db.prepare('SELECT BranchID FROM Branch WHERE BranchID <> ? ORDER BY BranchID LIMIT 1').get(salesBranch).BranchID;

  const page = await (await sales.request('/staff/shift-note')).text();
  await sales.request('/staff/shift-note', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page), note: 'ملاحظة فرع كريم' }) });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote WHERE BranchID = ?').get(salesBranch).n, 1);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftNote WHERE BranchID = ?').get(otherBranch).n, 0, 'the other branch is untouched');
});

test('the empty note card on the dashboard reads in Arabic too', async (t) => {
  const { app, sales } = await ready(t);
  const dash = await (await sales.request('/staff')).text();
  const at = dash.indexOf('ملاحظة شيفت النهاردة');
  assert.ok(at > 0, 'the card is on the dashboard');
  const card = dash.slice(at, at + 900);
  const words = card.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.ok(!/[A-Za-z]{3,}/.test(words), `no English is left in the card: ${words.slice(0, 240)}`);
});
