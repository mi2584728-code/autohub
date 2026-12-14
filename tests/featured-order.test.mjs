import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS } from './helpers.mjs';

/**
 * 115: the order of the featured cars.
 *
 * A manager pins three cars and numbers them; a car left without a number stays
 * featured but stands after the numbered ones, in the order the visitor asked
 * for. Two cars cannot share a place, or the catalogue would quietly fall back
 * to the car's number and the manager's order would not be the order shown.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];
const firstCard = (html) => /href="\/cars\/(\d+)"/.exec(/<article class="car-card[\s\S]*?<\/article>/.exec(html)[0])[1];

test('a numbered featured car comes before an unnumbered one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const cars = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID ASC LIMIT 3").all();
  const [plain, second, first] = cars.map((row) => row.CarID);
  app.db.prepare('UPDATE Car SET Featured = 1 WHERE CarID IN (?, ?, ?)').run(plain, second, first);

  const page = await (await admin.request('/staff/cars/featured')).text();
  assert.ok(page.includes('ترتيب العربيات المميزة'), 'the page reads in Arabic');
  const csrf = csrfOf(page);

  // Number the third car 1 and the second 2, leave the first blank.
  const saved = await admin.request('/staff/cars/featured', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, [`pos_${first}`]: '1', [`pos_${second}`]: '2', [`pos_${plain}`]: '' }),
  });
  assert.equal(saved.status, 303, 'the save answers with a redirect');
  assert.equal(app.db.prepare('SELECT FeaturedRank FROM Car WHERE CarID = ?').get(first).FeaturedRank, 1);
  assert.equal(app.db.prepare('SELECT FeaturedRank FROM Car WHERE CarID = ?').get(second).FeaturedRank, 2);
  assert.equal(app.db.prepare('SELECT FeaturedRank FROM Car WHERE CarID = ?').get(plain).FeaturedRank, null);

  const catalogue = await (await client(app.base).request('/cars')).text();
  assert.equal(firstCard(catalogue), String(first), 'number 1 heads the catalogue');
  // Each card links its car three times, so the order is the first time each
  // car appears. The unnumbered featured car still comes before the rest.
  const order = [...new Set([...catalogue.matchAll(/href="\/cars\/(\d+)"/g)].map((m) => Number(m[1])))];
  assert.deepEqual(order.slice(0, 3), [first, second, plain], 'the numbered cars, then the unnumbered one');
});

test('two cars cannot hold the same place', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const cars = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID ASC LIMIT 2").all();
  const [a, b] = cars.map((row) => row.CarID);
  app.db.prepare('UPDATE Car SET Featured = 1 WHERE CarID IN (?, ?)').run(a, b);

  const page = await (await admin.request('/staff/cars/featured')).text();
  const response = await admin.request('/staff/cars/featured', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), [`pos_${a}`]: '3', [`pos_${b}`]: '3' }),
  });
  assert.equal(response.status, 200, 'the page comes back with the problem');
  assert.ok((await response.text()).includes('Two cars cannot both be number 3.'), 'it says what is wrong');
  assert.equal(app.db.prepare('SELECT FeaturedRank FROM Car WHERE CarID = ?').get(a).FeaturedRank, null, 'nothing was saved');
});

test('an employee only orders their own branch, and unfeaturing clears the place', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const employee = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const mine = app.db.prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?').get(ACCOUNTS.sales.email).BranchID;

  const ours = app.db.prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL LIMIT 1').get(mine).CarID;
  const theirs = app.db.prepare('SELECT CarID FROM Car WHERE BranchID <> ? AND DeletedAt IS NULL LIMIT 1').get(mine).CarID;
  app.db.prepare('UPDATE Car SET Featured = 1 WHERE CarID IN (?, ?)').run(ours, theirs);

  const page = await (await employee.request('/staff/cars/featured')).text();
  assert.ok(page.includes(`pos_${ours}`), 'their own branch is theirs to order');
  assert.ok(!page.includes(`pos_${theirs}`), 'another branch is not on their page');

  // Posting another branch's car changes nothing.
  await employee.request('/staff/cars/featured', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), [`pos_${theirs}`]: '1' }),
  });
  assert.equal(app.db.prepare('SELECT FeaturedRank FROM Car WHERE CarID = ?').get(theirs).FeaturedRank, null, 'another branch is untouched');

  // Taking the flag off a car takes its place with it.
  const staffHtml = await (await admin.request('/staff/cars')).text();
  await admin.request(`/staff/cars/${ours}/feature`, { method: 'POST', body: new URLSearchParams({ _csrf: csrfOf(staffHtml) }) });
  const row = app.db.prepare('SELECT Featured, FeaturedRank FROM Car WHERE CarID = ?').get(ours);
  assert.equal(row.Featured, 0);
  assert.equal(row.FeaturedRank, null, 'an unfeatured car holds no place');
});
