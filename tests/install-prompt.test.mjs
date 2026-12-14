import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 84: the offer to install the site appears once and can be dismissed for good.
 *
 * The browser decides whether a site can be installed, so the panel ships hidden
 * and the script reveals it only when that event fires. These tests hold the
 * three promises: the panel is in the page but hidden, both choices are one
 * press, and the choice is remembered rather than asked again next visit.
 */

const script = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');

test('the panel ships hidden, with both choices as real buttons', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=/');
  const body = await (await browser.request('/')).text();

  const panel = /<div class="install-prompt" data-install-prompt hidden>([\s\S]*?)<\/div>\s*<div class="install-prompt-actions">/.exec(body);
  assert.ok(panel, 'the page carries no install panel');
  assert.match(body, /<button type="button"[^>]*data-install-accept>Install<\/button>/);
  assert.match(body, /<button type="button"[^>]*data-install-dismiss>Not now<\/button>/);
});

test('the script waits for the browser, and remembers the answer', () => {
  assert.match(script, /beforeinstallprompt/, 'the panel must wait for the browser to say the site can be installed');
  assert.match(script, /autohub-install/, 'the answer needs a remembered key');
  assert.match(script, /display-mode: standalone/, 'a visitor already in the installed app must not be asked');
  assert.match(script, /appinstalled/, 'and an install must be recorded too');
  assert.doesNotMatch(script, /panel\.hidden = false;[\s\S]{0,80}panel\.hidden = true/, 'the panel should not be flickered open and shut');
});

test('the Arabic page says it in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=/');
  const body = await (await browser.request('/')).text();
  assert.match(body, /ثبّت أوتو هب/);
  assert.match(body, /مش دلوقتي/);
  assert.doesNotMatch(body, />Install Auto Hub</, 'no English left on the Arabic page');
});
