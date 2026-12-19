/**
 * One <h1> a page.
 *
 * A screen reader builds its outline from the headings, so a page with two
 * first-level headings reads as two pages stapled together, and a heading that
 * repeats the one above it is read out twice. Three staff pages had exactly
 * that: the layout prints the page's name, and the body printed it again.
 *
 * Print sheets are left out on purpose: an invoice or a guide sheet carries its
 * own heading inside the sheet, and the print stylesheet hides the page's one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

const headings = (html) =>
  [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((match) =>
    match[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(),
  );

test('a staff page carries one heading, and does not say it twice', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  for (const [pathname, expected] of [
    ['/staff/guide', 'Training notes'],
    ['/staff/changelog', 'Changelog'],
    ['/staff/handover', 'Handover'],
    ['/staff/calendar', 'Calendar'],
    ['/staff/requests', 'Customer requests'],
    ['/admin/activity', 'Activity log'],
  ]) {
    const response = await admin.request(pathname);
    assert.equal(response.status, 200, `${pathname} should answer`);
    const found = headings(await response.text());
    assert.equal(found.length, 1, `${pathname} should have one heading, found: ${found.join(' | ')}`);
    assert.equal(found[0], expected, `${pathname} names itself`);
  }
});

test('the changelog and the handover note keep their words when the heading goes', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  // The file's first heading is dropped because the page already says it; the
  // text under it is not. Both pages say they render a file, so an empty body
  // would mean the file stopped being read.
  const changelog = await (await admin.request('/staff/changelog')).text();
  assert.match(changelog, /class="doc-body"/, 'the changelog is rendered');
  assert.ok(changelog.split('<h2').length > 3, 'and it still has its sections');

  const handover = await (await admin.request('/staff/handover')).text();
  assert.match(handover, /class="doc-body"/, 'the handover note is rendered');
  assert.ok(handover.split('<h2').length > 2, 'and it still has its sections');
});

test('the month on the calendar is a section of the page, not a second page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const html = await (await admin.request('/staff/calendar')).text();
  assert.match(html, /<h1>Calendar<\/h1>/, 'the page is the calendar');
  assert.match(html, /<h2>[A-Z][a-z]+ \d{4}<\/h2>/, 'and the month under it is a section heading');
});
