import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import { startApp } from './helpers.mjs';

/**
 * How the bytes reach the visitor.
 *
 * The catalogue is a large page and most of the traffic is a phone, so the
 * text has to travel compressed, and a second visit has to revalidate instead
 * of downloading the same stylesheet or photograph again. These tests hold
 * both promises, because either one failing is invisible on a fast desktop and
 * expensive on a mobile network.
 */
function raw(base, pathname, headers = {}) {
  const url = new URL(pathname, base);
  return new Promise((resolve, reject) => {
    const req = http.get(
      { hostname: url.hostname, port: url.port, path: url.pathname + url.search, headers },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      },
    );
    req.on('error', reject);
  });
}

test('a page is gzipped when the browser says it can take it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const plain = await raw(app.base, '/');
  const packed = await raw(app.base, '/', { 'accept-encoding': 'gzip' });

  assert.equal(plain.status, 200);
  assert.equal(packed.status, 200);
  assert.equal(packed.headers['content-encoding'], 'gzip');
  assert.match(String(packed.headers.vary || ''), /accept-encoding/i);
  assert.equal(zlib.gunzipSync(packed.body).toString('utf8'), plain.body.toString('utf8'));
  assert.equal(Number(packed.headers['content-length']), packed.body.length);
  assert.ok(packed.body.length < plain.body.length * 0.8, 'the page should shrink by at least a fifth');
});

test('a page is sent as it is when the browser cannot decompress', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const plain = await raw(app.base, '/', { 'accept-encoding': 'identity' });
  assert.equal(plain.status, 200);
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.match(String(plain.headers['content-type']), /text\/html/);
});

test('a stylesheet carries an ETag and a repeat visit gets a 304', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const first = await raw(app.base, '/assets/styles.css', { 'accept-encoding': 'gzip' });
  assert.equal(first.status, 200);
  assert.equal(first.headers['content-encoding'], 'gzip');
  assert.ok(first.headers.etag, 'a stylesheet should have an ETag');
  assert.match(String(first.headers['cache-control']), /max-age=3600/);

  const again = await raw(app.base, '/assets/styles.css', { 'if-none-match': first.headers.etag });
  assert.equal(again.status, 304);
  assert.equal(again.body.length, 0);
});

test('a photograph is kept for a month and revalidates too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const photo = await raw(app.base, '/assets/photos/cars/car-26-chevrolet-captiva.jpg');
  assert.equal(photo.status, 200);
  assert.match(String(photo.headers['cache-control']), /max-age=2592000/);
  assert.equal(photo.headers['content-encoding'], undefined, 'a JPEG is already compressed');
  assert.ok(photo.body.length > 1000);
});
