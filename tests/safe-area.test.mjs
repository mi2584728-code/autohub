import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 87: the one thing fixed to the bottom of the page keeps clear of the
 * phone's home indicator.
 *
 * On an iPhone the bottom 34 pixels belong to the system, and a fixed element
 * that ignores them sits under the indicator with its buttons half out of
 * reach. Two halves are needed and both are checked here: viewport-fit=cover in
 * the page head, without which the inset is always zero, and the inset itself
 * on the fixed element.
 */

test('every page asks for the full screen, so the inset is real', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const body = await (await client(app.base).request('/')).text();
  assert.match(body, /<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/, 'the viewport meta must allow the full screen');

  // The staff pages use a second layout; it must not be forgotten.
  const ui = fs.readFileSync(nodePath.join(root, 'src', 'ui.js'), 'utf8');
  const viewports = [...ui.matchAll(/<meta name="viewport" content="([^"]*)">/g)].map((match) => match[1]);
  assert.ok(viewports.length >= 2, 'both layouts should declare a viewport');
  for (const value of viewports) {
    assert.match(value, /viewport-fit=cover/, `a layout declares a viewport without it: ${value}`);
  }
});

test('the fixed bottom element carries the inset', () => {
  const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
  const rule = /\.install-prompt \{[^}]*\}/.exec(css);
  assert.ok(rule, 'the install prompt rule is missing');
  assert.match(rule[0], /position:\s*fixed/);
  assert.match(rule[0], /bottom:\s*calc\([^)]*env\(safe-area-inset-bottom\)/, 'the bottom offset must include the safe-area inset');
  assert.match(rule[0], /env\(safe-area-inset-left\)/, 'and the sides, for a notch in landscape');
});

test('the prompt still sits above the page, not behind it', () => {
  const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
  const rule = /\.install-prompt \{[^}]*\}/.exec(css)[0];
  const z = Number((/z-index:\s*(\d+)/.exec(rule) || [])[1]);
  assert.ok(z >= 50, `the prompt needs to sit above page content, not at z-index ${z}`);
});
