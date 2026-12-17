import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 346: a form that is already on its way cannot be sent twice.
 *
 * A double click on Save posts the same form twice. The client refuses the
 * second submit and quiets the button; this holds the guard in place, since a
 * rewrite of app.js is how it would disappear without anybody noticing.
 */
test('the client refuses a second submit of the same form', () => {
  const js = fs.readFileSync(`${root}/public/app.js`, 'utf8');
  const guard = /form\.dataset\.ahSending === '1'[\s\S]{0,120}?event\.preventDefault\(\)/.exec(js);
  assert.ok(guard, 'a form already sending refuses the next submit');
  assert.match(js, /button\.disabled = true/, 'and its button goes quiet');
  assert.match(js, /pageshow/, 'and coming back with the back button gives the button back');
});

test('the guard does not stop a form a dialog is still asking about', () => {
  const js = fs.readFileSync(`${root}/public/app.js`, 'utf8');
  assert.match(js, /if \(event\.defaultPrevented\) return;/, 'a prevented submit is left alone');
});
