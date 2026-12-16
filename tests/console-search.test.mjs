import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 296: one search box for the whole console.
 *
 * A person at the desk has a plate number, a model, or the number a customer is
 * calling from, and should not have to guess which page holds it. Cars are
 * found by plate, VIN, model, brand and the AH number; customers by name,
 * phone or email; parts by name. A sales employee only reaches their own
 * branch's cars and parts, and a customer belongs to no branch.
 */

const carLinks = (html) => (html.match(/\/staff\/cars\/\d+\/edit/g) || []).length;
const customerLinks = (html) => (html.match(/\/staff\/customers\/\d+"/g) || []).length;

test('a plate, a model and a phone number each find their record', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const car = app.db.prepare('SELECT CarID, Plate, Model FROM Car WHERE Plate IS NOT NULL AND DeletedAt IS NULL LIMIT 1').get();
  const platePage = await (await admin.request(`/staff/search?q=${encodeURIComponent(car.Plate)}`)).text();
  assert.match(platePage, new RegExp(`/staff/cars/${car.CarID}/edit`), 'the plate finds the car');

  const modelPage = await (await admin.request(`/staff/search?q=${encodeURIComponent(car.Model)}`)).text();
  assert.ok(carLinks(modelPage) > 0, 'the model finds its cars');

  const customer = app.db.prepare('SELECT CustomerID, Phone FROM Customer LIMIT 1').get();
  const digits = customer.Phone.replace(/[^0-9]/g, '').slice(-4);
  const phonePage = await (await admin.request(`/staff/search?q=${digits}`)).text();
  assert.match(phonePage, new RegExp(`/staff/customers/${customer.CustomerID}"`), 'the last four digits find the customer');
});

test('a search that finds nothing says so and offers the way out', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  const html = await (await admin.request('/staff/search?q=zzzz-nothing')).text();
  assert.match(html, /Nothing matched that search/, 'the page says nothing matched');
  assert.match(html, /href="\/staff\/cars">See every car in stock/, 'with a next step');
});

test('the box is on every console page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  for (const page of ['/staff/cars', '/staff/customers', '/staff/reports']) {
    const html = await (await admin.request(page)).text();
    assert.match(html, /action="\/staff\/search"/, `${page} carries the search box`);
  }
});

test('a sales employee finds their own branch and not another', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const user = app.db
    .prepare('SELECT e.BranchID FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID WHERE sa.Email = ?')
    .get(ACCOUNTS.sales.email);
  const mine = app.db.prepare('SELECT CarID, Plate FROM Car WHERE BranchID = ? AND Plate IS NOT NULL AND DeletedAt IS NULL LIMIT 1').get(user.BranchID);
  const other = app.db.prepare('SELECT CarID, Plate FROM Car WHERE BranchID <> ? AND Plate IS NOT NULL AND DeletedAt IS NULL LIMIT 1').get(user.BranchID);
  assert.ok(mine && other, 'the seed has a car on each side');

  const minePage = await (await sales.request(`/staff/search?q=${encodeURIComponent(mine.Plate)}`)).text();
  assert.match(minePage, new RegExp(`/staff/cars/${mine.CarID}/edit`), 'their own branch is found');

  const otherPage = await (await sales.request(`/staff/search?q=${encodeURIComponent(other.Plate)}`)).text();
  assert.ok(!otherPage.includes(`/staff/cars/${other.CarID}/edit`), 'another branch is not');
});
