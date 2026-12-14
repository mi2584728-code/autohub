import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, useEnglish, root } from './helpers.mjs';

/**
 * Idea 101: a similar-cars strip at the foot of a car page.
 *
 * The strip was already on the page, so this pins what it does rather than
 * rebuilding it: it names other cars of the same brand, never the car you are
 * reading, and its heading and its "More <brand>" button are Arabic on the
 * Arabic page - the button was the one English line left on that page.
 */

function twoOfOneBrand(app) {
  const row = app.db
    .prepare(
      `SELECT Brand, COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL AND Status = 'Available'
       GROUP BY Brand HAVING n >= 3 ORDER BY n DESC LIMIT 1`,
    )
    .get();
  assert.ok(row, 'the demo should hold three cars of one brand');
  const cars = app.db
    .prepare("SELECT CarID FROM Car WHERE Brand = ? AND DeletedAt IS NULL AND Status = 'Available' ORDER BY CarID LIMIT 3")
    .all(row.Brand);
  return { brand: row.Brand, cars };
}

test('the strip names other cars of the same brand, never the one you are on', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { brand, cars } = twoOfOneBrand(app);

  const visitor = await useEnglish(client(app.base));
  const page = await (await visitor.request(`/cars/${cars[0].CarID}`)).text();
  assert.match(page, /Similar cars/, 'the strip has a heading');
  const strip = /<section class="section" id="similar">([\s\S]*?)<\/section>/.exec(page);
  assert.ok(strip, 'the strip is on the page');
  assert.doesNotMatch(strip[1], new RegExp(`href="/cars/${cars[0].CarID}"`), 'the car you are reading is not in it');
  // The strip picks by brand or body type, nearest price first, so the cars in
  // it are checked against the database rather than against one fixed id.
  const listed = [...new Set([...strip[1].matchAll(/href="\/cars\/(\d+)"/g)].map((m) => Number(m[1])))];
  assert.ok(listed.length >= 1 && listed.length <= 3, 'it holds up to three cars');
  const mine = app.db.prepare('SELECT Brand FROM Car WHERE CarID = ?').get(cars[0].CarID);
  const specs = app.db
    .prepare(`SELECT c.Brand, sp.BodyType FROM Car c LEFT JOIN CarSpec sp ON sp.CarID = c.CarID WHERE c.CarID IN (${listed.map(() => '?').join(',')})`)
    .all(...listed);
  assert.ok(
    specs.every((row) => row.Brand === mine.Brand || (row.BodyType && row.BodyType === app.db.prepare('SELECT BodyType FROM CarSpec WHERE CarID = ?').get(cars[0].CarID).BodyType)),
    'every car in the strip shares the brand or the body type',
  );
  assert.match(strip[1], new RegExp(`/cars\\?brand=${encodeURIComponent(brand)}`), 'and the button points at the brand');
});

test('the strip and its button are Arabic on the Arabic page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { brand, cars } = twoOfOneBrand(app);

  const page = await (await client(app.base).request(`/cars/${cars[0].CarID}`)).text();
  assert.match(page, /عربيات زيها/, 'the heading is Arabic');
  assert.match(page, /كل عربيات/, 'and so is the More button');
  assert.ok(!page.includes(`More ${brand}`), 'with no English button left behind');
});

test('three cars fit the compare table without it scrolling sideways', () => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  assert.match(css, /\.compare-table\s*\{[^}]*table-layout:\s*fixed/, 'the columns share the width instead of sizing from content');
  assert.match(css, /\.compare-table th:first-child[^{]*\{[^}]*width:\s*168px/, 'the label column is narrow enough to leave room for three cars');
});
