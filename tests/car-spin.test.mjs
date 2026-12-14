import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { createRequire } from 'node:module';
import { startApp, client, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const ui = require('../src/ui');

/**
 * Idea 8: a spin built from a sequence of photos when they exist.
 *
 * The car page already has frames - the real photographs staff uploaded, or the
 * six rendered views when there are none - so the spin is a second way to read
 * the same sequence: drag the picture or the slider and the car turns. Fewer
 * than four frames is not a sequence worth a control, so nothing renders.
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

test('the car page carries the spin, and the slider reaches the last frame', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? LIMIT 1').get('Available');
  const browser = client(app.base);
  // The demo defaults to Arabic, so ask for English before checking English words.
  await browser.request('/language?lang=en&next=/cars');
  const body = await (await browser.request(`/cars/${car.CarID}`)).text();

  const spin = /data-spin data-frames="([^"]+)"/.exec(body);
  assert.ok(spin, 'the car page has no spin');
  const urls = JSON.parse(spin[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  assert.equal(urls.length, 6, 'the six rendered views are the frames when there are no photographs');
  assert.match(body, /Spin the car/);
});

test('the enhancement is wired, and the Arabic page says it in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const script = fs.readFileSync(nodePath.join(root, 'public', 'app.js'), 'utf8');
  assert.match(script, /data-spin-range/, 'the slider must be wired to the picture');

  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? LIMIT 1').get('Available');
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
