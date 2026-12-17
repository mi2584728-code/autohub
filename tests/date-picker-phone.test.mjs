import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 396: the date picker on a phone.
 *
 * Two things break there and neither shows on a desktop: a field whose text is
 * under 16px makes the phone zoom the page as soon as it is focused, and a
 * date built from parts needs a thumb's height. The parts are selects, so the
 * phone shows its own wheel rather than a keyboard.
 */

const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
const app = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');

function phoneBlock() {
  const match = /@media screen and \(max-width: 720px\) \{\s*\.input, \.input-sm, select\.input, textarea\.input \{ font-size: 16px; \}[\s\S]*?\n\}/.exec(css);
  assert.ok(match, 'the phone field rule is missing');
  return match[0];
}

test('a phone field is 16px, so focusing it does not zoom the page', () => {
  assert.match(phoneBlock(), /font-size: 16px/, 'the field text is at the size a phone will not zoom for');
  const base = /^\.input \{[\s\S]*?\n\}/m.exec(css)[0];
  assert.match(base, /font-size: 14\.5px/, 'the desktop size is unchanged');
});

test('the date parts are a thumb high', () => {
  assert.match(phoneBlock(), /\.when-part \{ min-height: 44px; \}/, 'a date part is at least 44px tall');
});

test('the date parts are selects, so the phone shows a wheel and not a keyboard', () => {
  assert.match(app, /function select\(options, current, label\) \{\s*var el = document\.createElement\('select'\);/, 'each part is a select');
  assert.match(app, /box\.setAttribute\('dir', AR \? 'rtl' : 'ltr'\)/, 'and the parts follow the page direction');
  assert.match(app, /input\.classList\.add\('when-native'\)/, 'the native input stays in the form as the value carrier');
});

test('every date field in the app is a date field, never a box to type a date into', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(nodePath.join(root, dir), { withFileTypes: true })) {
      const next = nodePath.join(dir, entry.name);
      if (entry.isDirectory()) walk(next);
      else if (entry.name.endsWith('.js')) files.push(next);
    }
  };
  walk('src');
  const dated = files.flatMap((file) => {
    const text = fs.readFileSync(nodePath.join(root, file), 'utf8');
    return [...text.matchAll(/<input[^>]*name="(day|date|from|to|when|start|end)"[^>]*>/g)].map((m) => ({ file, tag: m[0] }));
  });
  assert.ok(dated.length >= 3, `found ${dated.length} date fields to check`);
  for (const field of dated) {
    assert.match(field.tag, /type="(date|time|datetime-local)"/, `${field.file} has a field named for a date that is not a date input: ${field.tag}`);
  }
});
