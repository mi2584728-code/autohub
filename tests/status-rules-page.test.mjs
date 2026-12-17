import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { CAR_STATUSES, DRIVE_STATUSES } = require('../src/statuses');

/**
 * 369: the page that explains the status rules, drawn from the constants.
 *
 * The page has to name every state the app uses and every move it allows, and it
 * reads those from the same places the app does, so a new status cannot appear in
 * the code and stay missing from the explanation.
 */
test('the status rules page names every state and every move', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  const html = await (await admin.request('/staff/status-rules')).text();

  for (const status of CAR_STATUSES) {
    assert.ok(html.includes(status), `the car states include ${status}`);
  }
  for (const status of DRIVE_STATUSES) {
    const label = status === 'NoShow' ? 'No-show' : status;
    assert.ok(html.includes(label), `the test drive outcomes include ${label}`);
  }
  for (const state of ['Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled']) {
    assert.ok(html.includes(state), `the service states include ${state}`);
  }
  assert.match(html, /status-chip/, 'the states are drawn as chips');
  assert.match(html, /May move to/, 'and the moves are listed');
});

test('the page reads in Arabic too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/status-rules')).text();
  assert.ok(html.includes('قواعد الحالة'), 'the title is Arabic');
  assert.ok(!html.includes('Status rules'), 'with no English left behind');
});
