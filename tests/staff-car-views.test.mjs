/**
 * 464: how many times each car was opened, on the stock list.
 *
 * The analytics page already ranked the most-viewed cars. A manager looking at
 * the stock wants the same number on the car itself, next to its price and
 * branch, which is where the decision about that car is made. The count comes
 * from the CarView rows the car page writes, and the line under the table says
 * what it counts - a number on a page is a claim, and this one is a claim about
 * customer interest.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/** The cells of the table row that holds this stock number. */
function cellsFor(html, carId) {
  const row = (html.match(/<tr>[\s\S]*?<\/tr>/g) || []).find((line) => line.includes(`AH-${String(carId).padStart(4, '0')}`));
  assert.ok(row, `the list has a row for car ${carId}`);
  return [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => cell[1].replace(/<[^>]+>/g, '').trim());
}

test('464: the stock list shows the views of each car on the page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const db = app.db;
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // The demo account opens in Arabic; this test reads the English wording.
  await admin.request('/language?lang=en&next=%2Fstaff%2Fcars');

  // Two cars on the first page of the list, taken from the page itself so the
  // test does not depend on how the stock is ordered: one opened, one never.
  const first = await (await admin.request('/staff/cars')).text();
  const ids = [...new Set([...first.matchAll(/AH-(\d{4})/g)].map((m) => Number(m[1])))];
  assert.ok(ids.length >= 2, 'the first page lists cars');
  const opened = db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ?').get(ids[0]);
  const quiet = { CarID: ids[1] };
  const insert = db.prepare("INSERT INTO CarView (CarID, Brand, Model, ViewedAt) VALUES (?, ?, ?, '2026-12-16 10:00:00')");
  for (let i = 0; i < 3; i += 1) insert.run(opened.CarID, opened.Brand, opened.Model);
  db.prepare('DELETE FROM CarView WHERE CarID = ?').run(quiet.CarID);

  const html = await (await admin.request('/staff/cars')).text();
  assert.match(html, /<th class="num">Views<\/th>/, 'the table has a Views column');
  assert.equal(cellsFor(html, opened.CarID)[7], '3', 'the opened car shows its three views');
  assert.equal(cellsFor(html, quiet.CarID)[7], '0', 'a car nobody opened reads 0, not a dash');

  // The number is a claim, so the page says what it counts.
  assert.match(
    html,
    /Views counts the times a customer opened this car's page, recorded on the server\. Staff previews are not counted, so a car nobody has opened reads 0\./,
    'the line under the table says what the number counts',
  );

  // Staff previews are not counted: opening the car's own staff page adds nothing.
  const before = db.prepare('SELECT COUNT(*) AS n FROM CarView WHERE CarID = ?').get(opened.CarID).n;
  await admin.request(`/staff/cars/${opened.CarID}/edit`);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM CarView WHERE CarID = ?').get(opened.CarID).n, before, 'a staff preview writes no view');
});

test('464: the column reads in Arabic like the rest of the page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=ar&next=%2Fstaff%2Fcars');

  const html = await (await admin.request('/staff/cars')).text();
  assert.match(html, /<th class="num">مشاهدات<\/th>/, 'the column heading is Arabic');
  assert.match(html, /المشاهدات هي عدد مرات فتح العميل لصفحة السيارة/, 'and so is the line that says what it counts');
  assert.ok(!/Staff previews are not counted/.test(html), 'no English note left on the Arabic page');
});
