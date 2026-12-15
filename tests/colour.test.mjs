import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startApp, client, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { translateText } = require('../src/i18n.js');
const ui = require('../src/ui.js');

/**
 * 116 and 117: the colour of a car, as a dot on its card, and as a filter.
 *
 * The dot is matched on the word the colour contains, because the stock mixes
 * plain words ("Silver") with maker names ("Rosso Corsa", "Nero Noctis"). A
 * colour nobody recognises gets a neutral dot rather than a wrong colour, and
 * the colour is always written out beside it.
 */

test('the swatch reads the colour it knows and stays neutral on the rest', () => {
  assert.match(ui.colourSwatch('Silver'), /--swatch: #c8ccd1/);
  assert.match(ui.colourSwatch('Jet Black'), /--swatch: #1c1f24/);
  assert.match(ui.colourSwatch('Rosso Corsa'), /--swatch: #b3261e/, 'a maker name reads as its colour');
  assert.match(ui.colourSwatch('Nero Noctis'), /--swatch: #1c1f24/);
  assert.match(ui.colourSwatch('Deep Ocean'), /--swatch: #1f5fa8/);
  assert.match(ui.colourSwatch('Chartreuse Surprise'), /--swatch: #c9ced6/, 'an unknown colour is neutral');
  assert.equal(ui.colourSwatch(''), '', 'a car without a colour gets no dot');
  assert.match(ui.colourSwatch('Silver'), /title="Silver"/, 'the colour is named, not only drawn');
});

test('every card says the colour, and the filter menu offers the colours in stock', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const html = await (await browser.request('/cars')).text();
  assert.match(html, /<span class="swatch" style="--swatch: #[0-9a-f]{6}"/, 'a card carries the dot');
  // The colour is a value a customer reads, so it is translated with the page:
  // this used to assert a Latin paint name between the year and the branch, which
  // is exactly the half-English line the Arabic site is not supposed to have.
  const firstId = Number(/href="\/cars\/(\d+)"/.exec(html)[1]);
  const colour = app.db.prepare('SELECT Color FROM Car WHERE CarID = ?').get(firstId).Color;
  assert.ok(html.includes(translateText(colour)), 'the colour is in the card text, between the year and the branch, in the page\'s language');

  const menu = /<select[^>]*name="color"[\s\S]*?<\/select>/.exec(html);
  assert.ok(menu, 'the filters offer a colour');
  assert.ok(menu[0].includes('>أي لون<'), 'the empty choice reads in Arabic');
  assert.ok(menu[0].includes('>أحمر<'), 'a colour in stock is on the menu, in Arabic');
  assert.ok(menu[0].includes('value="Red"'), 'the value stays the colour the database holds');
});

test('picking a colour narrows the list, and the chip drops it again', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  const ids = (page) => [...new Set([...page.matchAll(/href="\/cars\/(\d+)"/g)].map((m) => Number(m[1])))];
  const colourOf = (carId) => app.db.prepare('SELECT Color FROM Car WHERE CarID = ?').get(carId).Color;

  const all = ids(await (await browser.request('/cars')).text());
  const red = await (await browser.request('/cars?color=Red')).text();
  const redIds = ids(red);

  assert.ok(redIds.length > 0, 'there are red cars');
  for (const carId of redIds) assert.equal(colourOf(carId), 'Red', 'every card on the page is a red car');
  assert.ok(redIds.some((carId) => !all.includes(carId)), 'the filter reaches cars the unfiltered first page does not show');
  const redTotal = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Color = 'Red' AND Status = 'Available' AND DeletedAt IS NULL").get().n;
  const allTotal = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL").get().n;
  assert.ok(redTotal < allTotal, 'red is a part of the stock, not all of it');

  // The active filter is a chip whose link drops it and keeps the rest.
  const chip = /<a class="chip" href="([^"]*)">اللون: أحمر/.exec(red);
  assert.ok(chip, 'the colour shows as a chip, in Arabic');
  assert.ok(!chip[1].includes('color='), 'the chip link drops the colour');
  assert.ok(red.includes('أي لون'), 'the menu still offers every colour');
});

test('the spec line breaks between its parts, never inside one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/cars')).text();

  const spec = /<p class="muted car-card-spec">([\s\S]*?)<\/p>/.exec(html);
  assert.ok(spec, 'the card carries the spec line');
  // Body type, year, colour and branch, each one unbreakable. Before this a paint
  // name broke across two lines at 390 and read as two colours.
  const parts = (spec[1].match(/class="nowrap"/g) || []).length;
  assert.ok(parts >= 3, `the parts are separate and unbreakable (found ${parts})`);

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  assert.match(css, /\.car-card-spec \.nowrap \{ white-space: nowrap; \}/, 'and the rule that holds them together is there');
});

test('the separator leads the part after it, so no line ends on a lone dot', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const html = await (await client(app.base).request('/cars')).text();
  const spec = /<p class="muted car-card-spec">([\s\S]*?)<\/p>/.exec(html)[1];

  // In a right-to-left column a trailing dot lands at the end of the line with
  // nothing after it, which is what every card looked like at 390.
  assert.doesNotMatch(spec, /&middot;<\/span>\s*<\/span>/, 'no part ends with the separator');
  assert.match(spec, /<span class="nowrap"><span class="sep">&middot;<\/span> /, 'the separator opens the part that follows it');
  // And it is not glued to the value: a name in the same text node as a separator
  // is a name the translator never matches.
  assert.match(spec, /<span class="sep">&middot;<\/span> <span class="swatch"/, 'the separator is its own element');
});
