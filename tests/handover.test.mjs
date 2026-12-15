import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 184: the handover list between shifts.
 *
 * The note says what happened today; this says what still has to happen. An item
 * stays on the list, shift after shift, until somebody ticks it off, and it is
 * per branch: the other branch never sees it.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  return { app, sales };
}

test('an item goes on the list, stays there, and leaves when ticked off', async (t) => {
  const { app, sales } = await ready(t);
  const page = await (await sales.request('/staff/shift-note')).text();
  assert.ok(page.includes('قائمة التسليم'), 'the list is on the page, in Arabic');
  assert.ok(page.includes('مفيش حاجة مفتوحة'), 'and says it is empty');

  const added = await sales.request('/staff/handover', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), text: 'كلّم العميل بخصوص قطعة الغيار' }),
  });
  assert.equal(added.status, 303, 'adding sends the reader back');
  const withItem = await (await sales.request('/staff/shift-note')).text();
  assert.ok(withItem.includes('كلّم العميل بخصوص قطعة الغيار'), 'the item is on the list');
  assert.ok(withItem.includes('فاضل ١ مفتوح'), 'the count agrees with the number and uses Arabic digits');

  const id = app.db.prepare('SELECT ItemID FROM ShiftHandover').get().ItemID;
  const done = await sales.request(`/staff/handover/${id}/done`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(withItem) }),
  });
  assert.equal(done.status, 303);
  const after = await (await sales.request('/staff/shift-note')).text();
  assert.ok(after.includes('مفيش حاجة مفتوحة'), 'the list is empty again');
  assert.ok(after.includes('اتعلّم عليها خلصت قريب'), 'and the item shows among the ones ticked off');
  assert.ok(app.db.prepare('SELECT DoneAt FROM ShiftHandover WHERE ItemID = ?').get(id).DoneAt, 'the moment is on file');
});

test('the other branch never sees this branch\'s list', async (t) => {
  const { app, sales } = await ready(t);
  const page = await (await sales.request('/staff/shift-note')).text();
  await sales.request('/staff/handover', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page), text: 'حاجة فرع كريم' }) });
  const item = app.db.prepare('SELECT * FROM ShiftHandover').get();

  const otherBranch = app.db.prepare('SELECT BranchID FROM Branch WHERE BranchID <> ? ORDER BY BranchID LIMIT 1').get(item.BranchID).BranchID;
  app.db.prepare('UPDATE ShiftHandover SET BranchID = ? WHERE ItemID = ?').run(otherBranch, item.ItemID);
  const after = await (await sales.request('/staff/shift-note')).text();
  assert.ok(!after.includes('حاجة فرع كريم'), 'the item from another branch is not shown');
});

test('an empty item is refused', async (t) => {
  const { app, sales } = await ready(t);
  const page = await (await sales.request('/staff/shift-note')).text();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM ShiftHandover').get().n;
  await sales.request('/staff/handover', { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(page), text: '   ' }) });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ShiftHandover').get().n, before, 'nothing was added');
});

test('the count agrees with the number: two, five and eleven read differently', async (t) => {
  const { translateText } = await import('../src/i18n.js');
  assert.equal(translateText('1 still open'), 'فاضل ١ مفتوح');
  assert.equal(translateText('2 still open'), 'فاضل ٢ مفتوحين');
  assert.equal(translateText('5 still open'), 'فاضل ٥ مفتوحين');
  assert.equal(translateText('11 still open'), 'فاضل ١١ مفتوح');
  assert.ok(!translateText('5 still open').match(/[0-9]/), 'no Latin digit left');
});
