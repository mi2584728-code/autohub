import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { startApp, client, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const ui = require('../src/ui');
const carPhotos = require('../src/car-photos');

/**
 * Idea 8: a spin built from a sequence of photos when they exist.
 *
 * The frames are the real photographs staff uploaded. A car with none shows the
 * one generated plate instead: six identical plates are not a sequence, and a
 * view name like "SIDE" in the middle of the picture reads as a bug. Fewer than
 * four frames is not a sequence worth a control, so nothing renders.
 */

const frames = (count) =>
  Array.from({ length: count }, (_, index) => ({ Url: `/assets/photos/catalogue/x-${index}.jpg`, Caption: `frame ${index}` }));

test('a sequence of four or more frames gets a spin', () => {
  const spin = ui.carSpin(frames(6), 'Fiat 500');
  assert.match(spin, /data-spin/);
  assert.match(spin, /type="range" min="0" max="5"/, 'the slider should cover every frame');
  assert.match(spin, /1 \/ 6/, 'and say where you are');
  // "4 / 6" in a right-to-left page renders as "6 / 4" unless the counter is
  // isolated, which reads as the wrong frame number.
  assert.match(spin, /dir="ltr"[^>]*data-spin-count/, 'the counter must not be reordered by RTL');
});

test('three frames or fewer get nothing', () => {
  assert.equal(ui.carSpin(frames(3), 'Fiat 500'), '');
  assert.equal(ui.carSpin([], 'Fiat 500'), '');
});

test('a car with no photograph shows one plate, not six frames', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  // A car with no picture at all: no upload, and no catalogue photograph of the
  // same model to borrow either, which is the only case that reaches the plate.
  const car = app.db
    .prepare('SELECT * FROM Car WHERE Status = ? ORDER BY CarID DESC')
    .all('Available')
    .find((row) => !carPhotos.photoFor(row) && !app.db.prepare('SELECT 1 FROM CarPhoto WHERE CarID = ?').get(row.CarID));
  assert.ok(car, 'the demo has a car with no photograph');
  const browser = client(app.base);
  // The demo defaults to Arabic, so ask for English before checking English words.
  await browser.request('/language?lang=en&next=/cars');
  const body = await (await browser.request(`/cars/${car.CarID}`)).text();

  assert.doesNotMatch(body, /data-spin/, 'there is nothing to turn, so no spin control');
  assert.doesNotMatch(body, /gallery-thumb/, 'and no strip of identical thumbnails');
  const art = /<img class="car-art[^"]*" src="([^"]+)"/.exec(body);
  assert.equal(art && art[1], `/car-art/${car.CarID}.svg`, 'the page falls back to the one generated plate');
});

test('the enhancement is wired, and the Arabic page says it in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const script = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
  assert.match(script, /data-spin-range/, 'the slider must be wired to the picture');

  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? LIMIT 1').get('Available');
  // A spin needs a sequence, so this car gets four photographs first.
  app.db.prepare('DELETE FROM CarPhoto WHERE CarID = ?').run(car.CarID);
  for (let i = 0; i < 4; i += 1) {
    app.db
      .prepare('INSERT INTO CarPhoto (CarID, Url, FileName, Caption, IsPrimary, SortOrder, UploadedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(car.CarID, `/assets/photos/cars/ar-${i}.jpg`, `ar-${i}.jpg`, `angle ${i}`, i === 0 ? 1 : 0, i, '2026-12-01 10:00');
  }
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=/cars');
  const body = await (await browser.request(`/cars/${car.CarID}`)).text();
  assert.match(body, /لِفّ حول العربية/);
  assert.doesNotMatch(body, /Spin the car/, 'no English left on the Arabic page');
});

test('real photographs become the sequence when a car has four or more', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  // A car whose only pictures are the renders, then five real photographs.
  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? LIMIT 1').get('Available');
  const stamp = '2026-12-01 10:00';
  // The demo gives every car one photograph; the sequence under test is exactly
  // the five below, so the car starts from none.
  app.db.prepare('DELETE FROM CarPhoto WHERE CarID = ?').run(car.CarID);
  for (let i = 0; i < 5; i += 1) {
    app.db
      .prepare('INSERT INTO CarPhoto (CarID, Url, FileName, Caption, IsPrimary, SortOrder, UploadedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(car.CarID, `/assets/photos/cars/spin-${i}.jpg`, `spin-${i}.jpg`, `angle ${i}`, i === 0 ? 1 : 0, i, stamp);
  }

  const browser = client(app.base);
  await browser.request('/language?lang=en&next=/cars');
  const body = await (await browser.request(`/cars/${car.CarID}`)).text();

  const spin = /data-spin data-frames="([^"]+)"/.exec(body);
  assert.ok(spin, 'the car page has a spin');
  const urls = JSON.parse(spin[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  assert.equal(urls.length, 5, 'the five photographs are the sequence');
  assert.ok(urls.every((url) => /spin-\d\.jpg/.test(url)), 'and not the rendered views');
  assert.match(body, /1 \/ 5/, 'the counter starts on the first of the five');
});

test('the generated plate is the brand and the model, and nothing else', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const car = app.db.prepare('SELECT CarID, Brand, Model FROM Car WHERE Status = ? LIMIT 1').get('Available');
  for (const path of [`/car-art/${car.CarID}.svg`, `/car-art/${car.CarID}/side.svg`, `/car-art/${car.CarID}/front.svg`]) {
    const svg = await (await fetch(app.base + path)).text();
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    assert.deepEqual(
      words,
      [String(car.Brand).toUpperCase(), String(car.Model)],
      `${path} should carry the brand wordmark and the model, and no view name`,
    );
    assert.doesNotMatch(svg, /\bSIDE\b|\bFRONT\b|\bREAR\b/, `${path} still names a view in the middle of the picture`);
  }
});
