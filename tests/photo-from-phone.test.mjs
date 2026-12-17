import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 397: a photo taken on a phone can be uploaded.
 *
 * A phone's file field offers the camera and the library in one sheet, and the
 * phone hands over a JPEG or a PNG whichever it is. What would break it is
 * forcing the camera with a capture attribute (the library would be gone), an
 * accept list the phone cannot produce, or a size limit the page does not say.
 */

const staff = fs.readFileSync(nodePath.join(root, 'src', 'routes', 'staff.js'), 'utf8');
const photos = fs.readFileSync(nodePath.join(root, 'src', 'photos.js'), 'utf8');

test('the photo field takes a picture, from the camera or the library', () => {
  const field = /<input class="input" type="file" name="photo"([^>]*)>/.exec(staff);
  assert.ok(field, 'the photo field is where the rule expects it');
  assert.match(field[1], /accept="image\/jpeg,image\/png,image\/webp"/, 'it names the formats the server accepts');
  assert.doesNotMatch(field[1], /capture/, 'no capture attribute: forcing the camera would take the library away');
  assert.match(field[1], /required/, 'and a photo is required');
});

test('the form posts a file, and the limit is written under the field and enforced', () => {
  const form = /<form method="post" action="\/staff\/cars\/\$\{car\.CarID\}\/photos" enctype="multipart\/form-data" class="photo-upload">/.exec(staff);
  assert.ok(form, 'the upload form is multipart');
  assert.match(staff, /up to 6 MB/, 'the field says the limit');
  assert.match(photos, /const MAX_BYTES = 6 \* 1024 \* 1024;/, 'and the server holds the same number');
});

test('the field is inside its label, so the whole row is the tap target', () => {
  const label = /<label class="field">\s*<span class="field-label">Add a photo<\/span>\s*<input class="input" type="file"/.exec(staff);
  assert.ok(label, 'the input is inside the label that names it');
});
