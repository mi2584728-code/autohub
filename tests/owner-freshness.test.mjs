import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 259 and 260: the dashboard says when its figures were worked out, offers a
 * refresh, and warns when nothing has been sold for a week so the money on it
 * describes last week rather than today.
 */

test('the dashboard says when it was calculated and offers a refresh', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/owner')).text();
  assert.match(html, /Figures calculated at<\/span> <strong>[^<]+<\/strong>/, 'the time is printed');
  assert.match(html, /href="\/staff\/owner">Refresh</, 'and there is a refresh');
});

test('fresh figures carry no out-of-date note', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/owner')).text();
  assert.ok(!html.includes('The newest sale on record is from'), 'nothing is claimed to be stale while sales are recent');
});

test('a week without a sale raises the note, naming the last one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare("UPDATE Sale SET SaleDate = datetime(SaleDate, '-30 day')").run();
  const newest = app.db.prepare('SELECT MAX(SaleDate) AS at FROM LiveSale').get().at;

  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const html = await (await admin.request('/staff/owner')).text();
  assert.ok(html.includes('The newest sale on record is from'), 'the note is there');
  const year = String(newest).slice(0, 4);
  assert.ok(html.includes(year), 'and names the last sale it saw');
});
