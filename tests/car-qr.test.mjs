import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startApp, client, root, toNumber } from './helpers.mjs';

const require = createRequire(import.meta.url);
const qr = require('../src/qr.js');

/**
 * A QR code per car, and the two places it prints.
 *
 * The code is the one thing on this site that ends up on paper, so it cannot be
 * corrected afterwards: it has to hold the address the site is really served
 * from, with the scheme the canonical link uses. A code printed as http:// on an
 * https site sends a phone through a redirect at best, and to nothing at all if
 * the host ever stops answering plain http.
 */

test("the code holds this car's address, on the site's own address", async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();

  const response = await client(app.base).request(`/cars/${car.CarID}/qr.svg`);
  assert.equal(response.status, 200, 'the code answers');
  assert.match(response.headers.get('content-type'), /image\/svg\+xml/, 'as an SVG, which prints at any size');
  const svg = await response.text();
  assert.equal(svg, qr.qrSvg(`${app.base}/cars/${car.CarID}`, { px: 320 }), 'it encodes this car and nothing else');
});

test('a live host is encoded over https, the scheme the canonical link uses', async (t) => {
  process.env.AUTOHUB_PUBLIC_URL = 'https://autohub.eg';
  const app = await startApp();
  t.after(async () => {
    await app.close();
    delete process.env.AUTOHUB_PUBLIC_URL;
  });
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();
  const session = client(app.base);

  const svg = await (await session.request(`/cars/${car.CarID}/qr.svg`)).text();
  assert.equal(svg, qr.qrSvg(`https://autohub.eg/cars/${car.CarID}`, { px: 320 }), 'the address a printed sticker will be scanned at');

  const page = await (await session.request(`/cars/${car.CarID}`)).text();
  assert.match(page, /<link rel="canonical" href="https:\/\/autohub\.eg\/cars\//, 'and the page advertises that same address');
});

test('a car that is not there has no code', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const response = await client(app.base).request('/cars/999999/qr.svg');
  assert.equal(response.status, 404);
});

test('the printable sheet carries the code', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();
  const html = await (await client(app.base).request(`/cars/${car.CarID}/spec-sheet`)).text();
  assert.match(html, new RegExp(`/cars/${car.CarID}/qr\\.svg`), 'the sheet shows the code');
  assert.match(html, /امسح الكود تفتح العربية أونلاين/, 'with a line in Arabic saying what it does');
});

test('the window sticker prints one card: the car, the price, the code', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare(
      `SELECT c.CarID, c.Price, c.Brand, c.Model FROM Car c WHERE c.DeletedAt IS NULL LIMIT 1`,
    )
    .get();
  const response = await client(app.base).request(`/cars/${car.CarID}/sticker`);
  assert.equal(response.status, 200, 'the sticker answers');
  const html = await response.text();
  assert.match(html, new RegExp(`/cars/${car.CarID}/qr\\.svg`), 'the code is on the card');
  assert.match(html, new RegExp(car.Brand), 'the car is named');
  assert.match(html, /AH-\d{4}/, 'with the stock number a branch files it by');
  const price = html.match(/([٠-٩\d,]+)\s*ج\.م|ج\.م\s*([٠-٩\d,]+)/);
  assert.ok(price, 'the price is on the card');
  assert.equal(toNumber(price[1] || price[2]), Number(car.Price), 'in the page\'s own digits');
  assert.match(html, /اطبع الاستيكر/, 'the print button is Arabic');
  assert.match(html, /رقم المخزون/, 'and so is the stock label');
  assert.match(html, /<meta name="robots" content="noindex">/, 'the sticker is not a page for a search engine');
  assert.doesNotMatch(html, /class="topbar"/, 'it is a card, not a page of the site');
  assert.doesNotMatch(html, /class="footer"/, 'with no footer to print');
});

test('the card prints on ordinary paper, at a size that scans', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();
  const html = await (await client(app.base).request(`/cars/${car.CarID}/sticker`)).text();
  assert.match(html, /href="\/assets\/styles\.css\?v=[a-z0-9]+"/, 'the stylesheet carries the build version, or the card prints unstyled');
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  assert.match(css, /\.sticker \{[^}]*width: 100mm/, 'the card is a fixed 100 mm wide');
  assert.match(css, /\.sticker-qr img \{[^}]*30mm/, 'and the code prints 30 mm across, which a phone reads');
});
