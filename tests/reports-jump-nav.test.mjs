/**
 * The reports page is long enough that the two cards a manager opens it for -
 * today's numbers and the two-branch comparison - were thousands of pixels down
 * it. A row of anchors at the top fixes the reach without reordering a page staff
 * already know.
 *
 * The test checks the thing that can silently break: an anchor pointing at an id
 * that is not on the page. A dead jump link is worse than no jump link, because
 * it looks like it worked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

test('every jump link lands on a section that is on the page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2Fstaff%2Freports');

  const html = await (await admin.request('/staff/reports')).text();
  const nav = /<nav class="jump-nav"[\s\S]*?<\/nav>/.exec(html);
  assert.ok(nav, 'the page carries a jump nav');
  const links = [...nav[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 5, `the nav names the main sections (found ${links.length})`);
  assert.deepEqual(links.slice(0, 4), ['today-takings', 'sales-by-month', 'forecast-next-month', 'compare-branches'], 'in the order the page runs');

  for (const id of links) {
    assert.ok(html.includes(`id="${id}"`), `the nav points at #${id}, and that section exists`);
  }

  // It sits at the top of the page, above everything it jumps to.
  assert.ok(html.indexOf('class="jump-nav"') < html.indexOf('id="today-takings"'), 'the nav is above the first section it names');
});

test('the jump nav reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fstaff%2Freports');

  const html = await (await admin.request('/staff/reports')).text();
  const nav = /<nav class="jump-nav"[\s\S]*?<\/nav>/.exec(html)[0];
  assert.match(nav, /انتقل إلى تقرير/, 'the nav has an Arabic label');
  assert.match(nav, />النهاردة</, 'and Arabic section names, in the showroom\'s own words');
  assert.ok(!/>Today</.test(nav), 'with no English left in it');
});
