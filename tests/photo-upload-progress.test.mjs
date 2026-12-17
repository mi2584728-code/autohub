import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 398, 399 and 400: a photo going up from a phone.
 *
 * A phone camera writes a 3 to 6 MB picture. On a weak connection that is slow
 * and often fails halfway, so the page shrinks the picture before it leaves the
 * phone, draws how far it has got, and tries once more when the connection
 * drops. All three are additions: without the script the form submits as it
 * always did, and the server still has the last word.
 */

const app = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
const staff = fs.readFileSync(nodePath.join(root, 'src', 'routes', 'staff.js'), 'utf8');
const css = fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');

test('398: the picture is shrunk on the phone before it is sent', () => {
  assert.match(app, /var MAX_EDGE = 1600;/, 'the long edge a car photo keeps');
  assert.match(app, /canvas\.toBlob\(function \(blob\)/, 'the picture goes back through a canvas');
  assert.match(app, /'image\/jpeg', QUALITY/, 'and comes out as a JPEG at a stated quality');
  assert.match(app, /if \(!blob\) return done\(file\);/, 'a browser that cannot encode sends the original instead');
  assert.match(app, /img\.onerror = function \(\) \{[\s\S]{0,120}done\(file\);/, 'and so does a picture the browser cannot read');
});

test('399: a dropped connection is tried once more, then said plainly', () => {
  assert.match(app, /var TRIES = 2;/, 'one more try after the first attempt');
  assert.match(app, /if \(attempt < TRIES\) \{[\s\S]{0,200}send\(form, file, attempt \+ 1, ui\)/, 'the retry sends the same file again');
  assert.match(app, /ui\.note\(T\.failed\);\s*enable\(form\);/, 'and when it is over the person is told and the button comes back');
});

test('400: the upload draws its own progress', () => {
  assert.match(app, /xhr\.upload\.onprogress = function \(event\)/, 'progress comes from the upload, not a timer');
  assert.match(app, /role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"/, 'the bar says what it is to a screen reader');
  assert.match(app, /track\.setAttribute\('aria-valuenow', String\(pct\)\)/, 'and keeps that value current');
  assert.match(css, /\.upload-progress-fill \{[^}]*background: var\(--accent\)/, 'the bar is drawn from the palette');
});

test('the form still works without the script', () => {
  const form = /<form method="post" action="\/staff\/cars\/\$\{car\.CarID\}\/photos" enctype="multipart\/form-data" class="photo-upload">/.exec(staff);
  assert.ok(form, 'the form posts by itself, so nothing depends on the script');
  assert.match(app, /if \(!file \|\| !ACCEPTED\.test\(file\.type\)\) return;/, 'and a file the page cannot read is left to the browser and the server');
});

test('the new sentences are in Arabic too', () => {
  for (const line of ["shrinking: 'بنصغّر الصورة'", "uploading: 'بنرفع الصورة…'", "retrying: 'الاتصال قطع، بنحاول تاني…'", "failed: 'الرفع ما كمّلش. جرّب تاني.'"]) {
    assert.ok(app.includes(line), `missing Arabic: ${line}`);
  }
});
