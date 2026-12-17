import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.mjs';

/**
 * 386: the manifest icons exist at every size it declares.
 *
 * A manifest that promises a 512 icon the folder does not have leaves a phone
 * with a blank tile, and nothing in the app notices. This reads the PNG header
 * itself - width and height live in the first 24 bytes - and holds every entry.
 */
function pngSize(file) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString('ascii', 1, 4), 'PNG', `${file} is a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test('every icon the manifest declares is there at the size it says', () => {
  const manifest = JSON.parse(fs.readFileSync(`${root}/public/manifest.webmanifest`, 'utf8'));
  const icons = manifest.icons || [];
  assert.ok(icons.length >= 2, `the manifest declares its icons (found ${icons.length})`);
  for (const icon of icons) {
    const file = path.join(root, 'public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(file), `${icon.src} exists`);
    const [width, height] = icon.sizes.split('x').map(Number);
    const size = pngSize(file);
    assert.equal(size.width, width, `${icon.src} is ${width} wide`);
    assert.equal(size.height, height, `${icon.src} is ${height} tall`);
  }
});

test('the manifest names a maskable icon and a theme colour', () => {
  const manifest = JSON.parse(fs.readFileSync(`${root}/public/manifest.webmanifest`, 'utf8'));
  assert.ok((manifest.icons || []).some((icon) => String(icon.purpose || '').includes('maskable')), 'one icon is maskable');
  assert.match(manifest.theme_color || '', /^#[0-9a-f]{6}$/i, 'the theme colour is a colour');
});
