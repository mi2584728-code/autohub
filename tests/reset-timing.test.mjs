import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 60: the reset button says how long the reset takes.
 *
 * The figure is not a guess typed into a template: the reset times itself on
 * the machine it runs on, writes the number down, and the button reads it back.
 * The first visit, before any reset has happened, says "a few seconds" instead
 * of inventing a figure.
 */

const csrfFrom = (html) => {
  const found = /name="_csrf"\s+value="([^"]+)"/.exec(html);
  if (!found) throw new Error('no CSRF token on the page');
  return found[1];
};

test('before the first reset the button promises only what it knows', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fadmin%2Fdemo');

  const html = await (await admin.request('/admin/demo')).text();
  const label = /data-reset-button>([^<]*)</.exec(html);
  assert.ok(label, 'the reset button must exist');
  assert.match(label[1], /takes a few seconds/, 'an unmeasured reset must not claim a number');
  assert.match(html, /The first reset on this server times itself/, 'the page must say where the figure comes from');
});

test('after a reset the button carries the measured time', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fadmin%2Fdemo');

  const before = await (await admin.request('/admin/demo')).text();
  const csrf = csrfFrom(before);
  const response = await admin.request('/admin/reset-demo', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `_csrf=${encodeURIComponent(csrf)}`,
  });
  assert.ok([302, 303].includes(response.status), `reset answered ${response.status}`);

  const stored = app.db.prepare("SELECT Value FROM Setting WHERE Key = 'demo.resetMs'").get();
  assert.ok(stored, 'the reset must record how long it took');
  const ms = Number(stored.Value);
  assert.ok(ms > 0 && ms < 60000, `the recorded time looks wrong: ${stored.Value}`);

  const after = await (await admin.request('/admin/demo')).text();
  const label = /data-reset-button>([^<]*)</.exec(after);
  assert.ok(label, 'the button must still be there');
  const promised = Number((/about (\d+) seconds?/.exec(label[1]) || [])[1]);
  assert.ok(promised >= 1, `the button must carry a number now: ${label[1]}`);
  // The promise must be the measurement, rounded - not a hard-coded 2.
  assert.equal(promised, Math.max(1, Math.round(ms / 1000)), `button says ${promised}s, the reset took ${ms}ms`);
  assert.match(after, /The last reset on this server took \d+\.\d seconds/, 'the exact figure must be shown');
});

test('the Arabic page says it in Arabic, number and all', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fadmin%2Fdemo');

  const before = await (await admin.request('/admin/demo')).text();
  await admin.request('/admin/reset-demo', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `_csrf=${encodeURIComponent(csrfFrom(before))}`,
  });

  const html = await (await admin.request('/admin/demo')).text();
  assert.match(html, /إعادة ضبط بيانات الديمو \(حوالي [٠-٩]+ ثانية\)/, 'the button must be Arabic with the number');
  assert.match(html, /آخر إعادة ضبط على السيرفر ده خدت [٠-٩.]+ ثانية/, 'the note must be Arabic');
  assert.ok(!html.includes('Reset the demo data'), 'no English button left on the Arabic page');
});
