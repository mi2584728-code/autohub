import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';

/**
 * Idea 74: the browser is told how long it may keep what it downloaded.
 *
 * Two rules, and both matter: a file that carries a version in its address can
 * be kept for a month, and a drawing generated from a car's own fields cannot
 * be kept that long because its address does not change when the car does.
 */

test('a versioned photo and an icon may be kept for a month', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  for (const pathname of ['/icons/icon-192.png', '/assets/favicon.svg']) {
    const response = await fetch(`${app.base}${pathname}`);
    assert.equal(response.status, 200, `${pathname} did not answer`);
    const cache = response.headers.get('cache-control') || '';
    assert.match(cache, /max-age=\d+/, `${pathname} carries no max-age`);
  }

  const icon = await fetch(`${app.base}/icons/icon-192.png`);
  assert.match(icon.headers.get('cache-control') || '', /immutable/, 'an icon should be immutable');
});

test('the stylesheet is cacheable but not forever', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const response = await fetch(`${app.base}/assets/styles.css`);
  assert.equal(response.status, 200);
  const cache = response.headers.get('cache-control') || '';
  assert.match(cache, /public/, 'the stylesheet should be publicly cacheable');
  assert.doesNotMatch(cache, /immutable/, 'the stylesheet address is not versioned, so it must not be immutable');
  assert.ok(response.headers.get('etag'), 'and it should carry an ETag for a cheap revalidation');
});

test('a generated car drawing is cached for an hour, not a month', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const car = app.db.prepare('SELECT CarID FROM Car LIMIT 1').get();
  for (const pathname of [`/car-art/${car.CarID}.svg`, `/car-art/${car.CarID}/front.svg`]) {
    const response = await fetch(`${app.base}${pathname}`);
    assert.equal(response.status, 200, `${pathname} did not answer`);
    assert.match(response.headers.get('content-type') || '', /image\/svg\+xml/);
    const cache = response.headers.get('cache-control') || '';
    assert.match(cache, /max-age=3600/, `${pathname} carries no hour of caching`);
    assert.doesNotMatch(cache, /immutable/, `${pathname} changes with the car, so it cannot be immutable`);
  }
});
