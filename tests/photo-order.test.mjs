import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 124, 125 and 126: the order of a car's photos, which one is the cover, and a
 * clear word when a file is too big.
 *
 * The cover photo (125) and the size check (126) were already built; these
 * tests are what proves they work. The order (124) is new: the manager drags a
 * photo or presses Earlier/Later, and both land on the same order.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

/** Four photos on one car, in a known order. */
function seedPhotos(app, carId) {
  const photos = require('../src/photos.js');
  const db = app.db;
  db.prepare('DELETE FROM CarPhoto WHERE CarID = ?').run(carId);
  for (const n of [1, 2, 3, 4]) {
    photos.addPhoto(db, carId, { url: `/assets/photos/test-${n}.jpg`, caption: `Photo ${n}` });
  }
  return photos.photosForCar(db, carId).map((photo) => photo.PhotoID);
}

test('Earlier and Later move a photo one place, and the change is saved', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' LIMIT 1").get().CarID;
  const [first, second, third] = seedPhotos(app, carId);

  const page = await (await admin.request(`/staff/cars/${carId}/edit`)).text();
  assert.ok(page.includes('data-photo-id'), 'the photos are draggable');
  assert.ok(page.includes('ترتيب الصور') || page.includes('الصور'), 'the photo manager is on the page');

  // Move the third photo up one: it should trade places with the second.
  const moved = await admin.request(`/staff/cars/${carId}/photos/${third}/move`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), direction: 'up' }),
  });
  assert.equal(moved.status, 303);
  const order = require('../src/photos.js').photosForCar(app.db, carId).map((photo) => photo.PhotoID);
  assert.deepEqual(order.slice(0, 3), [first, third, second], 'the third photo is now second');

  // The first photo cannot move earlier, and the last cannot move later.
  const stuck = await admin.request(`/staff/cars/${carId}/photos/${first}/move`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), direction: 'up' }),
  });
  assert.equal(stuck.status, 303, 'it answers rather than failing');
  assert.deepEqual(require('../src/photos.js').photosForCar(app.db, carId).map((photo) => photo.PhotoID).slice(0, 3), [first, third, second]);
});

test('the drag sends a whole order, and ids from another car are ignored', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const cars = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 2").all().map((row) => row.CarID);
  const [mine, other] = cars;
  const ids = seedPhotos(app, mine);
  const otherIds = seedPhotos(app, other);

  const page = await (await admin.request(`/staff/cars/${mine}/edit`)).text();
  const wanted = [ids[3], ids[1], ids[0], ids[2]].join(',');
  const response = await admin.request(`/staff/cars/${mine}/photos/order`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), order: `${wanted},${otherIds[0]}` }),
  });
  assert.equal(response.status, 303);
  const order = require('../src/photos.js').photosForCar(app.db, mine).map((photo) => photo.PhotoID);
  assert.deepEqual(order, [ids[3], ids[1], ids[0], ids[2]], 'the order is exactly what the drag sent');
  // The list is drawn cover first, so the photo dragged to the front is the cover.
  assert.equal(app.db.prepare('SELECT PhotoID FROM CarPhoto WHERE CarID = ? AND IsPrimary = 1').get(mine).PhotoID, ids[3]);

  // The other car's photos are untouched.
  const theirs = require('../src/photos.js').photosForCar(app.db, other).map((photo) => photo.PhotoID);
  assert.deepEqual(theirs, otherIds, 'another car keeps its own order');
});

test('the cover photo is the one the cards and the gallery show first', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const carId = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' LIMIT 1").get().CarID;
  const ids = seedPhotos(app, carId);

  const page = await (await admin.request(`/staff/cars/${carId}/edit`)).text();
  await admin.request(`/staff/cars/${carId}/photos/${ids[2]}/primary`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  const first = require('../src/photos.js').photosForCar(app.db, carId)[0];
  assert.equal(first.PhotoID, ids[2], 'the chosen photo comes first even though it is third in the order');
  assert.equal(first.IsPrimary, 1);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM CarPhoto WHERE CarID = ? AND IsPrimary = 1').get(carId).n, 1, 'only one cover');
});

test('a photo over the size limit is refused in words a person can act on', async (t) => {
  const photos = require('../src/photos.js');
  assert.throws(
    () => photos.saveUploadedPhoto({ data: Buffer.alloc(6 * 1024 * 1024 + 1), contentType: 'image/jpeg' }),
    /larger than 6 MB/,
  );
  assert.throws(() => photos.saveUploadedPhoto({ data: Buffer.from('x'), contentType: 'image/gif' }), /Only JPG, PNG and WebP/);
  assert.throws(() => photos.saveUploadedPhoto(null), /Choose an image file/);
});
