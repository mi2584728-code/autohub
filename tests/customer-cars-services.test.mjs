import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 150: a customer record that lists their cars and services.
 *
 * The file used to show what they paid and how many notes the team wrote. It
 * now answers the question a salesperson actually asks - what car do they
 * drive, and what have we done to it - with one block per car, its services
 * under it, the status of each job and what it cost.
 */

test('the customer file lists each car with its services and the total', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const spend = app.db.prepare('SELECT COUNT(*) AS n, SUM(Cost) AS total FROM Maintenance WHERE CustomerID = 1').get();
  assert.equal(spend.n, 3, 'customer 1 has three service jobs in the demo data');

  // A job written in Arabic, so the test reads a description it knows the
  // wording of rather than depending on the dictionary's word list.
  const car = app.db.prepare('SELECT CarID FROM Sale WHERE CustomerID = 1 ORDER BY SaleID LIMIT 1').get().CarID;
  app.db
    .prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)')
    .run(car, 1, '2026-12-12 09:00', 'تغيير زيت وفلاتر', 500);

  const page = await (await admin.request('/staff/customers/1')).text();
  assert.ok(page.includes('العربيات والخدمات'), 'the card reads in Arabic');
  assert.ok(page.includes('اللي اتعمل'), 'and its service table has Arabic headings');
  assert.ok(page.includes('تغيير زيت وفلاتر'), 'a service description is listed');
  assert.ok(page.includes('مكتمل'), 'with the status of a finished job');
  assert.ok(page.includes('ج.م ١٨,١٠٠'), 'and what the services came to in total');
  assert.ok(!page.includes('EGP'), 'no money is left in English');

  const blocks = page.match(/class="car-service"/g) || [];
  assert.equal(blocks.length, 2, 'one block per car they bought');
});

test('a car brought in only for service is on the file too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const bought = app.db.prepare('SELECT CarID FROM Sale WHERE CustomerID = 2').all().map((row) => row.CarID);
  const other = app.db
    .prepare(`SELECT CarID, Brand, Model FROM Car WHERE CarID NOT IN (${bought.map(() => '?').join(',')}) LIMIT 1`)
    .get(...bought);
  assert.ok(other, 'there is a car customer 2 did not buy');

  app.db
    .prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)')
    .run(other.CarID, 2, '2026-12-10 10:00', 'Brake pads replaced', 2400);

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/customers/2')).text();
  assert.ok(page.includes('Brake pads replaced'), 'the job is listed');
  assert.ok(page.includes('مش متشترية من هنا'), 'and the car is marked as not bought here');
  assert.ok(page.includes(`${other.Brand} ${other.Model}`), 'with the car itself named');
});

test('a customer cannot open a staff customer file', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const response = await customer.request('/staff/customers/1');
  assert.equal(response.status, 403, 'the file is staff only');
});
