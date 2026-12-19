import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * What a crawler reads about a car.
 *
 * The car page is the address a printed QR code opens, so it is the page a
 * stranger is most likely to land on - and it was the one page carrying the
 * site's generic description and no structured data at all. These tests read the
 * HTML the server sends with no JavaScript run, which is what a crawler gets.
 */

function structuredData(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'the page carries structured data');
  return JSON.parse(match[1]);
}

function availableCar(app) {
  return app.db
    .prepare(
      `SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.DeletedAt IS NULL AND c.Status = 'Available' ORDER BY c.CarID LIMIT 1`,
    )
    .get();
}

test('the car page describes the car, not the whole site', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = availableCar(app);

  const html = await (await client(app.base).request(`/cars/${car.CarID}`)).text();
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(description.includes(car.Model), 'the description names the model');
  assert.ok(description.includes('جنيه'), 'and its price');
  assert.doesNotMatch(description, /اشتري وجرّب وصيّن عربيتك/, 'it is no longer the one line the whole site shares');
});

test('an English visitor gets the English description', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = availableCar(app);
  const session = await useEnglish(client(app.base));
  const html = await (await session.request(`/cars/${car.CarID}`)).text();
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(description.includes(car.Model), 'the model is named');
  assert.match(description, /EGP [\d,]+/, 'with the price in pounds');
});

test('the structured data is the car, its price and whether it is for sale', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = availableCar(app);

  const html = await (await client(app.base).request(`/cars/${car.CarID}`)).text();
  const data = structuredData(html);
  assert.equal(data['@type'], 'Car', 'it is a car');
  assert.equal(data.brand.name, car.Brand);
  assert.equal(data.model, car.Model);
  assert.equal(data.offers.price, Number(car.Price), 'at the price on the page');
  assert.equal(data.offers.priceCurrency, 'EGP');
  assert.equal(data.offers.availability, 'https://schema.org/InStock', 'and a car in stock says so');
  assert.equal(data.url, `${app.base}/cars/${car.CarID}`, 'the address is the page it sits on');

  // The canonical link has to agree with it, or a crawler is told two addresses.
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)[1];
  assert.equal(canonical, data.url, 'the canonical link and the structured data name one address');
});

test('a car that has been sold is not advertised as in stock', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = app.db
    .prepare("SELECT CarID, Status FROM Car WHERE DeletedAt IS NULL AND Status <> 'Available' LIMIT 1")
    .get();
  if (!car) {
    t.skip('the seed has no car outside Available');
    return;
  }
  const html = await (await client(app.base).request(`/cars/${car.CarID}`)).text();
  const data = structuredData(html);
  assert.notEqual(data.offers.availability, 'https://schema.org/InStock', `${car.Status} is not in stock`);
});

test('the sitemap lists the car page a crawler would be given', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const car = availableCar(app);
  const xml = await (await client(app.base).request('/sitemap.xml')).text();
  assert.ok(xml.includes(`${app.base}/cars/${car.CarID}<`), 'the car page is in the sitemap');
  const robots = await (await client(app.base).request('/robots.txt')).text();
  assert.match(robots, /Sitemap: .*\/sitemap\.xml/, 'and robots.txt points at the sitemap');
  /* A public page that is not in the sitemap is a page a crawler has to guess. */
  assert.ok(xml.includes(`${app.base}/tools.html<`), 'the showroom tools page is in the sitemap too');
  assert.match(robots, /Disallow: \/staff/, 'while the staff area stays out of it');
});

test('one switch keeps the whole demo out of search engines', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  // 489: on for the demo, on every page of the site - the showroom and the shell
  // pages alike, not a list of favourites. The owner took this call: a seeded
  // fake showroom should not be indexed as a real business.
  for (const path of ['/', '/cars', '/login', '/this-page-does-not-exist']) {
    const html = await (await browser.request(path)).text();
    assert.match(html, /<meta name="robots" content="noindex">/, `${path} must carry the no-index meta`);
  }

  // And one environment value lets a real site be found again.
  process.env.AUTOHUB_NOINDEX = '0';
  t.after(() => { delete process.env.AUTOHUB_NOINDEX; });
  const open = await (await browser.request('/cars')).text();
  assert.doesNotMatch(open, /<meta name="robots" content="noindex">/, 'AUTOHUB_NOINDEX=0 lets a page be indexed');
});
