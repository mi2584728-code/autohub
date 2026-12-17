import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * A file field drawn like the rest of the form.
 *
 * The browser's own control is a grey "Choose File" button beside "No file
 * chosen", which reads as unfinished on a page of bordered fields. The native
 * input stays - it keeps the focus, the keyboard and the phone's own picker -
 * but it is laid over the row and made invisible, and the row says which file
 * was chosen.
 */

const app = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
const i18n = fs.readFileSync(nodePath.join(root, 'src', 'i18n.js'), 'utf8');

test('the native input stays and is laid over the row, invisible', () => {
  assert.match(css, /\.file-row \.input\[type="file"\] \{ position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; \}/,
    'the input covers the row and cannot be seen, so it keeps the tap and the keyboard');
  assert.match(css, /\.file-row:focus-within \{[^}]*box-shadow/, 'and the row shows the focus the input still has');
});

test('the row is a bordered field with a label and the chosen file name', () => {
  assert.match(css, /\.file-row \{[^}]*border: 1px solid var\(--line-strong\)/, 'the row is drawn like the other fields');
  assert.match(app, /action\.className = 'file-action';/, 'the row carries the label');
  assert.match(app, /name\.className = 'file-name';/, 'and the file name');
  assert.match(app, /name\.textContent = file \? file\.name : T\.none;/, 'the name is what was chosen, or the hint');
});

test('the row is the tap target, inside the label that names the field', () => {
  assert.match(app, /input\.parentNode\.insertBefore\(row, input\);/, 'the row takes the input\'s place, inside its label');
  assert.match(css, /\.file-row \{[^}]*cursor: pointer/, 'and the whole row is clickable');
});

test('the two new words are in Arabic as well', () => {
  assert.ok(app.includes("choose: 'اختر صورة'"), 'the client copy has Arabic');
  assert.ok(app.includes("none: 'مفيش ملف متختار'"));
  assert.match(i18n, /'Choose a photo': 'اختر صورة',/, 'and so does the dictionary, for the server pass');
  assert.match(i18n, /'No file chosen': 'مفيش ملف متختار',/);
});
