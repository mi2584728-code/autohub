import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 90: the icons the manifest declares exist at the sizes it declares.
 *
 * A manifest is a promise to the phone: "this file is a 512x512 icon". A file
 * that is the wrong size is not an error anywhere - the phone scales it, or
 * ignores it - so the promise is checked here by reading each PNG's own header
 * rather than by trusting the filename.
 */

const manifestPath = nodePath.join(root, 'public', 'manifest.webmanifest');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

/** The width and height a PNG declares in its own IHDR chunk. */
function pngSize(file) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} is not a PNG`);
  assert.equal(bytes.subarray(12, 16).toString('ascii'), 'IHDR', `${file} has no IHDR chunk`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test('every declared icon exists at the size it declares', () => {
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'the manifest declares too few icons');
  for (const icon of manifest.icons) {
    const file = nodePath.join(root, 'public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(file), `the manifest declares ${icon.src}, which is not in the repository`);

    const [width, height] = String(icon.sizes).split('x').map(Number);
    const actual = pngSize(file);
    assert.equal(actual.width, width, `${icon.src} is ${actual.width}px wide but the manifest says ${width}`);
    assert.equal(actual.height, height, `${icon.src} is ${actual.height}px tall but the manifest says ${height}`);
    assert.equal(icon.type, 'image/png', `${icon.src} should declare its type`);
  }
});

test('there is a maskable icon, because Android crops a plain one', () => {
  const maskable = manifest.icons.filter((icon) => String(icon.purpose || '').split(' ').includes('maskable'));
  assert.ok(maskable.length >= 1, 'no icon is marked maskable');
  for (const icon of maskable) {
    const size = pngSize(nodePath.join(root, 'public', icon.src.replace(/^\//, '')));
    assert.ok(size.width >= 512, 'a maskable icon should be at least 512px so the crop keeps detail');
  }
});

test('the manifest is linked from the page and served with the right type', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const body = await (await client(app.base).request('/')).text();
  assert.match(body, /<link rel="manifest" href="\/manifest\.webmanifest">/, 'the page does not link the manifest');

  const response = await fetch(`${app.base}/manifest.webmanifest`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /manifest\+json|application\/json/);
  const served = await response.json();
  assert.deepEqual(served.icons.map((icon) => icon.src), manifest.icons.map((icon) => icon.src));
});
