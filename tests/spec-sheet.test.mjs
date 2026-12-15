import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, useEnglish, root } from './helpers.mjs';

/**
 * Idea 104: a printable spec sheet for one car.
 *
 * The car page is a page - photographs, a buy box, similar cars. The sheet is
 * the thing a customer carries to the desk: one car's facts, no navigation, and
 * a print stylesheet that puts it on one side of A4.
 */

test('the sheet carries the car\'s facts and nothing else', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare('SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.DeletedAt IS NULL LIMIT 1')
    .get();

  const session = await useEnglish(client(app.base));
  const page = await session.request(`/cars/${car.CarID}/spec-sheet`);
  assert.equal(page.status, 200, 'the sheet answers');
  const html = await page.text();
  assert.match(html, new RegExp(car.Brand), 'the brand is on it');
  assert.match(html, new RegExp(car.Model), 'and the model');
  assert.match(html, new RegExp(String(car.Year)), 'and the year');
  assert.match(html, /Stock/, 'with the stock number a branch can find it by');
  assert.match(html, /Printed on/, 'and the date it was printed');
  // The sheet is a document, not a page of the site.
  assert.doesNotMatch(html, /class="topbar"/, 'no site navigation');
  assert.doesNotMatch(html, /class="footer"/, 'no footer');
  assert.doesNotMatch(html, /data-gallery/, 'no gallery');
  assert.doesNotMatch(html, /Similar cars/, 'and no similar-cars strip');
  // Without the build version in the address the edge cache hands back the
  // previous stylesheet, and the sheet prints unstyled.
  assert.match(html, /href="\/assets\/styles\.css\?v=[a-z0-9]+"/, 'the stylesheet carries the build version');
});

test('a missing car is a 404, not an empty sheet', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const response = await client(app.base).request('/cars/999999/spec-sheet');
  assert.equal(response.status, 404);
});

test('the sheet is Arabic on the Arabic site, and the print rules are there', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();
  const html = await (await client(app.base).request(`/cars/${car.CarID}/spec-sheet`)).text();
  assert.match(html, /اطبع الورقة دي/, 'the print button is Arabic');
  assert.match(html, /اتطبع في/, 'and so is the printed-on line, in the passive');
  assert.ok(!html.includes('Print this sheet'), 'with no English left behind');

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  assert.match(css, /@page\s*\{[^}]*size:\s*A4/, 'the page is A4');
  // Several @media print blocks exist in the file, so look for one that carries
  // the sheet's own rule rather than assuming the first is the right one.
  const hidesButton = [...css.matchAll(/@media print\s*\{([\s\S]*?)\n\}/g)].some((m) =>
    /\.sheet-actions\s*\{\s*display:\s*none/.test(m[1]),
  );
  assert.ok(hidesButton, 'the print button does not print');
});

test('the car page offers the sheet', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db.prepare('SELECT CarID FROM Car WHERE DeletedAt IS NULL LIMIT 1').get();
  const session = client(app.base);
  await session.request('/language?lang=en&next=/cars');
  const page = await (await session.request(`/cars/${car.CarID}`)).text();
  assert.match(page, new RegExp(`href="/cars/${car.CarID}/spec-sheet"`), 'the car page links to its sheet');
});

test('a row with no value is left out, and the body type says what it is', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  // A car with nothing in the chassis field and no odometer: three dashes down
  // one sheet read as a broken page, not as two facts the showroom does not have.
  const bare = app.db
    .prepare("SELECT CarID FROM Car WHERE DeletedAt IS NULL AND VIN IS NULL AND Mileage IS NULL LIMIT 1")
    .get();
  const html = await (await client(app.base).request(`/cars/${bare.CarID}/spec-sheet`)).text();
  assert.doesNotMatch(html, /<dd[^>]*>-<\/dd>/, 'no row prints a dash instead of a value');
  assert.doesNotMatch(html, /<dt>الشاسيه<\/dt>/, 'a missing chassis number has no row');
  assert.doesNotMatch(html, /<dt>العداد<\/dt>/, 'and neither has a missing odometer');

  // "SUV" is a body type. It used to translate to دفع رباعي, which is a
  // drivetrain, so every SUV on the sheet claimed all-wheel drive.
  const suv = app.db
    .prepare("SELECT CarID FROM Car JOIN CarSpec USING (CarID) WHERE BodyType = 'SUV' AND DeletedAt IS NULL LIMIT 1")
    .get();
  const suvHtml = await (await client(app.base).request(`/cars/${suv.CarID}/spec-sheet`)).text();
  assert.match(suvHtml, /إس يو في/, 'the body type reads as the category it is');
  assert.doesNotMatch(suvHtml, /دفع رباعي/, 'and no sheet calls an SUV all-wheel drive');
});

test('a count of seats is a word, because ٥ prints like a zero', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare('SELECT c.CarID FROM Car c JOIN CarSpec sp ON sp.CarID = c.CarID WHERE c.DeletedAt IS NULL AND sp.Seats = 7 LIMIT 1')
    .get();

  const arabic = await (await client(app.base).request(`/cars/${car.CarID}/spec-sheet`)).text();
  assert.match(arabic, /سبعة/, 'seven seats reads as a word on the Arabic sheet');
  assert.doesNotMatch(arabic, /<dt>المقاعد<\/dt><dd>٧<\/dd>/, 'not as a digit that can be misread');

  const session = await useEnglish(client(app.base));
  const english = await (await session.request(`/cars/${car.CarID}/spec-sheet`)).text();
  assert.match(english, /seven/, 'and as a word in English');

  // A quantity is not a count: the year and the power stay numeric.
  assert.match(arabic, /<dt>السنة<\/dt>/, 'the year row is still there');
  assert.match(arabic, /حصان/, 'and the power is still a number with its unit');
});
