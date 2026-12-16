import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 250: a date range on the activity feed that remembers the last choice.
 *
 * The page used to show a fixed 24 hours. A range is now typed, saved against
 * the person, and reused on the next visit, because a manager checking last
 * week should not have to retype the same two dates every morning.
 */

function addLog(app, details, createdAt) {
  app.db
    .prepare("INSERT INTO ActivityLog (ActorType, ActorName, Action, Details, CreatedAt) VALUES ('employee', 'Tester', 'Test action', ?, ?)")
    .run(details, createdAt);
}

test('a typed range filters the feed and is remembered next time', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  addLog(app, 'Inside the range', '2026-12-01 10:00');
  addLog(app, 'Outside the range', '2026-11-20 10:00');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const ranged = await (await admin.request('/staff/activity?from=2026-12-01&to=2026-12-02')).text();
  assert.ok(ranged.includes('Inside the range'), 'the entry on the day is shown');
  assert.ok(!ranged.includes('Outside the range'), 'the entry from before the range is not');

  const plain = await (await admin.request('/staff/activity')).text();
  assert.ok(plain.includes('Inside the range'), 'the next visit opens on the same range');
  assert.ok(!plain.includes('Outside the range'), 'and still hides what is outside it');
  assert.equal(/name="from" value="([^"]*)"/.exec(plain)[1], '2026-12-01', 'the field shows the remembered date');
});

test('the last 24 hours comes back when the range is cleared', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  addLog(app, 'Ancient entry', '2026-01-05 10:00');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/staff/activity?from=2026-01-05&to=2026-01-05');
  const cleared = await (await admin.request('/staff/activity?reset=1')).text();
  assert.ok(cleared.includes('آخر ٢٤ ساعة'), 'the page says it is back to the last day');
  assert.ok(!cleared.includes('Ancient entry'), 'and the old range is gone');
});

test('a half-filled form is ignored rather than saved', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/activity?from=2026-12-01')).text();
  assert.ok(html.includes('آخر ٢٤ ساعة'), 'one date alone does not become a range');
});
