/**
 * 470: every control a person can type in or choose from has a name a screen
 * reader can read out.
 *
 * A placeholder is not a name: it disappears as soon as the field has anything
 * in it, and a screen reader may read it as the value. A select with no label
 * says only "combo box" - and the staff pages carry several of those side by
 * side in one toolbar.
 *
 * The rule: an <input>, <select> or <textarea> is named by aria-label,
 * aria-labelledby, title, a <label for="..."> pointing at it, or a <label> that
 * wraps it. Anything else fails here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/** The controls on a page that have no accessible name. */
function unnamedControls(html) {
  const forIds = new Set();
  for (const match of html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)) forIds.add(match[1]);

  const wrapping = [];
  for (const match of html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)) {
    if (!/\bfor=/.test(match[0].slice(0, match[0].indexOf('>')))) {
      wrapping.push([match.index, match.index + match[0].length]);
    }
  }

  const unnamed = [];
  for (const match of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const attrs = match[2];
    const attr = (name) => {
      const found = new RegExp(`\\b${name}="([^"]*)"`).exec(attrs);
      return found ? found[1] : null;
    };
    const type = (attr('type') || 'text').toLowerCase();
    if (['hidden', 'submit', 'reset', 'button', 'image'].includes(type)) continue;
    if (attr('aria-label') || attr('aria-labelledby') || attr('title')) continue;
    const id = attr('id');
    if (id && forIds.has(id)) continue;
    if (wrapping.some(([start, end]) => match.index > start && match.index < end)) continue;
    unnamed.push(`${match[1]}${id ? `#${id}` : `[name=${attr('name') || '?'}]`}`);
  }
  return unnamed;
}

test('every control on a staff page has a name a screen reader can read', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const pages = [
    '/staff/cars',
    '/staff/maintenance',
    '/staff/test-drives',
    '/staff/requests',
    '/staff/templates',
    '/admin/activity',
    '/app',
    '/chat',
  ];
  for (const pathname of pages) {
    const response = await admin.request(pathname);
    assert.equal(response.status, 200, `${pathname} should answer`);
    const html = await response.text();
    assert.deepEqual(unnamedControls(html), [], `${pathname} has a control with no name`);
  }
});

test('every control on a customer page has a name a screen reader can read', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await useEnglish(await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password));

  const pages = ['/account', '/account/requests', '/account/digest', '/cars', '/finance', '/trade-in', '/import-request', '/notify-me'];
  for (const pathname of pages) {
    const response = await customer.request(pathname);
    assert.equal(response.status, 200, `${pathname} should answer`);
    const html = await response.text();
    assert.deepEqual(unnamedControls(html), [], `${pathname} has a control with no name`);
  }
});

test('the names the filters carry are the words a person reads', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const cars = await (await admin.request('/staff/cars')).text();
  assert.match(cars, /<select class="input" name="status" aria-label="Status">/, 'the status filter is named');

  const activity = await (await admin.request('/admin/activity')).text();
  assert.match(activity, /<select class="input" name="action" aria-label="Action">/, 'the action filter is named');

  const app_ = await (await admin.request('/app')).text();
  assert.match(app_, /<select class="input" id="app-branch" aria-label="Branch">/, 'the branch filter on the API client is named');

  const chat = await (await admin.request('/chat')).text();
  assert.match(chat, /<input class="input" name="message" aria-label="Message"/, 'the chat box is named');

  // The templates are copy boxes, not fields: the card's own heading names each
  // one, so the box and the heading cannot drift apart.
  const templates = await (await admin.request('/staff/templates')).text();
  const boxes = templates.match(/<textarea[^>]*aria-label="[^"]+"/g) || [];
  const headings = templates.match(/<h3>[^<]+<\/h3>/g) || [];
  assert.ok(boxes.length >= 5, 'every copy box is named');
  assert.equal(boxes.length, headings.length, 'one name for each card');
  for (const heading of headings) {
    const title = heading.slice(4, -5);
    assert.ok(
      boxes.some((box) => box.includes(`aria-label="${title}"`)),
      `${title} names its box`,
    );
  }
});

test('the name is in Arabic when the page is', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // A new visitor lands on the Arabic site, so no language switch here.
  const arabic = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const cars = await (await arabic.request('/staff/cars')).text();
  assert.match(cars, /aria-label="الحالة"/, 'the status filter is named in Arabic');
  const activity = await (await arabic.request('/admin/activity')).text();
  assert.match(activity, /aria-label="الإجراء"/, 'the action filter is named in Arabic');
  const chat = await (await arabic.request('/chat')).text();
  assert.match(chat, /aria-label="الرسالة"/, 'the chat box is named in Arabic');
});

test('an Arabic page names its controls in Arabic', async (t) => {
  // The page pass translates text nodes, and an attribute is not one. The branch
  // picker said "Your branch" in English on every Arabic page, and a closed
  // branch said "(closed)" in English inside an Arabic option, because both were
  // written into the markup rather than translated where they were composed.
  const app = await startApp();
  t.after(() => app.close());

  const guest = client(app.base);
  await guest.request('/language?lang=ar&next=%2Fcars');
  for (const path of ['/', '/cars', '/branches']) {
    const html = await (await guest.request(path)).text();
    for (const tag of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      const label = /aria-label="([^"]*)"/.exec(tag[0]);
      if (!label) continue;
      assert.doesNotMatch(label[1], /[A-Za-z]/, `${path}: a control is named in English ("${label[1]}")`);
    }
  }

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fstaff');
  app.db.prepare('UPDATE Branch SET ClosedAt = ? WHERE BranchID = (SELECT MIN(BranchID) FROM Branch)').run(new Date().toISOString());
  const staff = await (await admin.request('/staff/cars')).text();
  const options = [...staff.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((match) => match[1]);
  assert.ok(options.some((option) => option.includes('مقفول')), 'the closed branch says so in Arabic');
  for (const option of options) {
    assert.doesNotMatch(option, /[A-Za-z]/, `an option is in English: "${option}"`);
  }
});
