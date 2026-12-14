import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, root } from './helpers.mjs';

/**
 * Idea 102: a gallery that opens the photos full screen with a swipe.
 *
 * The page has to hand the browser every photograph - not only the one on
 * screen - because the full-screen view steps through them without a round
 * trip. The rest is the browser's part, so these tests read the shipped script
 * and styles for the wiring that cannot be exercised without a real browser.
 */

const app = () => fs.readFileSync(`${root}/public/app.js`, 'utf8');

test('the page carries every photo, so the full-screen view can step through them', async (t) => {
  const server = await startApp();
  t.after(() => server.close());
  const car = server.db
    .prepare('SELECT c.CarID FROM Car c JOIN CarPhoto p ON p.CarID = c.CarID GROUP BY c.CarID HAVING COUNT(*) > 1 LIMIT 1')
    .get();
  assert.ok(car, 'the demo should hold a car with more than one photo');

  const page = await (await client(server.base).request(`/cars/${car.CarID}`)).text();
  const thumbs = [...page.matchAll(/data-gallery-src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(thumbs.length > 1, 'the gallery lists its photographs');
  assert.match(page, /data-gallery-main/, 'and one of them is the picture on screen');
});

test('the full-screen view is wired for a swipe, the keyboard, and a way out', () => {
  const js = app();
  assert.match(js, /#ah-lightbox\{position:fixed;inset:0/, 'the overlay covers the screen');
  assert.match(js, /addEventListener\('touchstart'/, 'it listens for a touch');
  assert.match(js, /Math\.abs\(dx\) > 40/, 'and a swipe has to travel far enough to count');
  assert.match(js, /e\.key === 'ArrowRight'/, 'the arrow keys step through it');
  assert.match(js, /e\.key === 'Escape'/, 'Escape closes it');
  assert.match(js, /role', 'dialog'/, 'and it is a dialog to a screen reader');
});

test('the full-screen labels follow the page language, and the count stays left to right', () => {
  const js = app();
  assert.match(js, /الصورة السابقة/, 'the previous button is Arabic on the Arabic site');
  assert.match(js, /الصورة اللي بعدها/, 'and so is the next one');
  assert.match(js, /id="ah-lb-count" dir="ltr"/, 'the photo count is isolated so 3 / 11 never reads as 11 / 3');
  assert.match(js, /textContent = \(at \+ 1\) \+ ' \/ ' \+ srcs\.length/, 'the count is the bare numbers, which read the same in both languages');
});
