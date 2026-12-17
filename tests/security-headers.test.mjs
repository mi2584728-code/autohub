import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 491: the security headers check page.
 *
 * The page is only worth having if it tells the truth, so the list it prints is
 * the list the request handler sends, and this test reads a real response and
 * compares the two. A header added to the page and not to the app, or the other
 * way round, fails here.
 */

const require = createRequire(import.meta.url);
const { SENT, NOT_SENT } = require('../src/security-headers.js');

test('every header the security page lists is really sent', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const response = await client(app.base).request('/cars');
  assert.equal(response.status, 200);
  for (const [name, value] of SENT) {
    assert.equal(response.headers.get(name), value, `${name} must be sent with ${value}`);
  }

  // The page lists the same pairs, and names the ones that are missing.
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const html = await (await admin.request('/admin/security')).text();
  for (const [name, value] of SENT) {
    assert.ok(html.includes(`<code>${name}</code>`), `the page must name ${name}`);
    assert.ok(html.includes(`<code>${value}</code>`), `the page must show ${name}'s value`);
  }
  for (const [name] of NOT_SENT) {
    assert.ok(html.includes(`<code>${name}</code>`), `the page must name the missing ${name}`);
    assert.equal(response.headers.get(name), null, `${name} is listed as missing, so it must not be sent`);
  }
});

test('only an admin can open the security and status pages', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const anonymous = client(app.base);
  for (const path of ['/admin/security', '/admin/status']) {
    const out = await anonymous.request(path);
    assert.equal(out.status, 303, `${path} sends a visitor to the login page`);
  }

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const security = await (await admin.request('/admin/security')).text();
  // 494: the two-factor note says plainly that it is not built.
  assert.match(security, /Two-factor sign-in/, 'the two-factor section is there');
  assert.match(security, /Off - not built yet/, 'and says it is off rather than pretending');

  const status = await (await admin.request('/admin/status')).text();
  assert.match(status, /Readable, in (under 0\.1|[\d.]+) ms/, 'the status page reads the database');
  assert.match(status, /Up for/, 'and reports how long the app has been up');
  assert.match(status, /Cars on the floor/, 'and what is in the tables');
});
