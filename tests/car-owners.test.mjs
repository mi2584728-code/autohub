import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 224: who has owned a car. The plate and the service book stay with the car, so
 * the desk has to be able to see everyone it belonged to, newest first.
 */

test('a sold car lists its owner with the date and who sold it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sale = app.db
    .prepare(
      `SELECT s.CarID AS carId, cu.Name AS name, cu.Phone AS phone FROM Sale s JOIN Customer cu ON cu.CustomerID = s.CustomerID LIMIT 1`,
    )
    .get();
  const html = await (await admin.request(`/staff/cars/${sale.carId}/edit`)).text();
  assert.match(html, /الملاك/, 'the car form has the owners block');
  const section = html.slice(html.indexOf('الملاك'), html.indexOf('</section>', html.indexOf('الملاك')));
  assert.ok(section.includes(sale.name), 'the owner is named');
  assert.ok(section.includes(sale.phone), 'with the phone the desk would ring');
  assert.match(section, /باعها/, 'and who sold it');
});

test('a car nobody has bought says so, rather than showing an empty table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const unsold = app.db
    .prepare('SELECT c.CarID AS id FROM Car c WHERE NOT EXISTS (SELECT 1 FROM Sale s WHERE s.CarID = c.CarID) AND c.DeletedAt IS NULL LIMIT 1')
    .get();
  const html = await (await admin.request(`/staff/cars/${unsold.id}/edit`)).text();
  assert.match(html, /ما اتباعتش لسه/, 'the block says the car has not been sold');
});

test('a voided sale is still in the history, and marked', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sale = app.db.prepare('SELECT SaleID AS id, CarID AS carId FROM Sale LIMIT 1').get();
  app.db.prepare("UPDATE Sale SET VoidedAt = '2026-12-01 10:00' WHERE SaleID = ?").run(sale.id);
  const html = await (await admin.request(`/staff/cars/${sale.carId}/edit`)).text();
  const section = html.slice(html.indexOf('الملاك'), html.indexOf('</section>', html.indexOf('الملاك')));
  assert.match(section, /البيعة ملغية/, 'the voided sale is marked, not hidden');
});

test('a car sold twice shows both owners, newest first', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sale = app.db.prepare('SELECT * FROM Sale LIMIT 1').get();
  // The same car, bought again later by another customer: a trade-in that came back.
  const other = app.db.prepare('SELECT CustomerID FROM Customer WHERE CustomerID <> ? LIMIT 1').get(sale.CustomerID);
  app.db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)')
    .run(sale.CarID, other.CustomerID, sale.EmployeeID, '2027-01-05 10:00', sale.Amount, 'Cash');
  const html = await (await admin.request(`/staff/cars/${sale.CarID}/edit`)).text();
  const section = html.slice(html.indexOf('الملاك'), html.indexOf('</section>', html.indexOf('الملاك')));
  const rows = section.split('<tr>').slice(2); // the header is the first row
  assert.equal(rows.length, 2, 'both sales are listed');
  // Newest first: the later sale names its customer before the older one.
  const newest = app.db.prepare('SELECT Name FROM Customer WHERE CustomerID = ?').get(other.CustomerID).Name;
  const older = app.db.prepare('SELECT Name FROM Customer WHERE CustomerID = ?').get(sale.CustomerID).Name;
  assert.ok(rows[0].includes(newest), 'the newest sale comes first');
  assert.ok(rows[1].includes(older), 'and the older one after it');
});
