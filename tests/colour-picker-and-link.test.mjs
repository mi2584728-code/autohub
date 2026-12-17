import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * 470 and 476: the colours as swatches, and the car's own link ready to copy.
 *
 * A colour is picked by looking, so the filters carry the dots as well as the
 * select; each one is a plain link, so it works with no script and the address
 * it lands on can be sent to somebody. The car page carries its own link in a
 * field with a copy button beside it, because the person sharing a car is
 * usually on a phone where the address bar is not the easiest thing to reach.
 */

test('the filters carry a swatch for each colour, and each one is a link', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/cars')).text();
  const colours = app.db.prepare('SELECT DISTINCT Color FROM Car WHERE Color IS NOT NULL ORDER BY Color').all().map((r) => r.Color);
  assert.ok(colours.length >= 3, `the stock has ${colours.length} colours`);
  const picker = /<div class="colour-picker"[\s\S]*?<\/div>/.exec(html);
  assert.ok(picker, 'the swatch row is on the page');
  assert.ok(picker[0].includes('Any colour'), 'and starts with a way back to every colour');
  for (const colour of colours) {
    assert.ok(picker[0].includes(`title="${colour}" aria-label="${colour}"`), `${colour} has a dot with its name`);
    const query = new URLSearchParams({ color: colour }).toString();
    assert.ok(picker[0].includes(`color=${query.split('color=')[1]}`), `${colour} is a link that sets the filter`);
  }
});

test('a swatch keeps the rest of the search', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const html = await (await session.request('/cars?brand=Toyota&sort=price-asc')).text();
  const picker = /<div class="colour-picker"[\s\S]*?<\/div>/.exec(html)[0];
  const first = /href="([^"]*color=[^"]*)"/.exec(picker)[1].replace(/&amp;/g, '&');
  assert.match(first, /brand=Toyota/, 'the brand is still in the address');
  assert.match(first, /sort=price-asc/, 'and the order');
});

test('the colour that is on says so', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const colour = app.db.prepare('SELECT Color FROM Car WHERE Color IS NOT NULL ORDER BY Color LIMIT 1').get().Color;
  const html = await (await session.request(`/cars?color=${encodeURIComponent(colour)}`)).text();
  const picker = /<div class="colour-picker"[\s\S]*?<\/div>/.exec(html)[0];
  const on = new RegExp(`<a class="colour-dot is-on"[^>]*title="${colour}"[^>]*aria-current="true"`).test(picker);
  assert.ok(on, 'the current colour is marked');
});

test('the car page carries its own link with a copy button', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await useEnglish(client(app.base));
  const car = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();
  const html = await (await session.request(`/cars/${car.CarID}`)).text();
  const field = /<input class="input input-sm car-link" id="car-link"[^>]*value="([^"]+)"/.exec(html);
  assert.ok(field, 'there is a field holding the link');
  assert.match(field[1], new RegExp(`/cars/${car.CarID}$`), 'and it is this car');
  assert.match(html, /<button class="btn btn-ghost btn-sm" type="button" data-copy-target="car-link">Copy the link<\/button>/, 'with a button that copies it');
});
