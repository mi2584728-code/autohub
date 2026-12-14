import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client } from './helpers.mjs';

/**
 * The catalogue filters live in the address, so a reload or the back button
 * brings them back. What the test holds to is the part that was wrong: a select
 * has to show the value the address carries, even one it does not offer itself,
 * or the page filters the list while the control says "Any".
 */

const chosen = (html, name) => {
  const block = new RegExp(`<select[^>]*name="${name}"[\\s\\S]*?</select>`).exec(html);
  if (!block) return null;
  const option = /<option[^>]*value="([^"]*)"[^>]*selected/.exec(block[0]);
  return option ? option[1] : null;
};

test('every filter the address carries is shown in its own control', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fcars');

  const url = '/cars?q=Corolla&brand=Toyota&body=SUV&yearMin=2023&priceMax=2000000&sort=price-desc';
  const html = await (await browser.request(url)).text();

  assert.equal(chosen(html, 'brand'), 'Toyota', 'brand select lost its value');
  assert.equal(chosen(html, 'body'), 'SUV', 'body select lost its value');
  assert.equal(chosen(html, 'yearMin'), '2023', 'year select lost its value');
  assert.equal(chosen(html, 'priceMax'), '2000000', 'price select lost its value');
  assert.equal(chosen(html, 'sort'), 'price-desc', 'sort select lost its value');
  assert.match(html, /name="q" value="Corolla"/, 'the search box lost its value');
});

test('a price the list does not offer is still shown, not hidden behind "Any"', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fcars');

  const html = await (await browser.request('/cars?priceMax=1000000')).text();
  assert.equal(chosen(html, 'priceMax'), '1000000', 'an off-list price must appear as the chosen option');
  assert.match(html, /Max price: EGP 1,000,000/, 'and the chip must say what is filtering the list');
});

test('a brand the data does not have is shown the same way', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fcars');

  const html = await (await browser.request('/cars?brand=Vinfast')).text();
  assert.equal(chosen(html, 'brand'), 'Vinfast', 'an unknown brand must stay visible in the control');
});

test('the back button gets the same filtered page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=%2Fcars');

  const first = await (await browser.request('/cars?brand=Toyota&sort=price-asc')).text();
  const second = await (await browser.request('/cars?brand=Kia')).text();
  const back = await (await browser.request('/cars?brand=Toyota&sort=price-asc')).text();

  assert.equal(chosen(second, 'brand'), 'Kia');
  assert.equal(chosen(back, 'brand'), 'Toyota', 'going back must not drop the filter');
  assert.equal(chosen(back, 'sort'), 'price-asc');
  assert.equal(back, first, 'the same address must render the same page');
});
