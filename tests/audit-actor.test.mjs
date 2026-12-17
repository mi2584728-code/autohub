import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * Who did it.
 *
 * Four places wrote the actor of a change as null: a bulk price edit, a single
 * price edit, a customer interaction note, a purchase order and a cancelled
 * sale. The price history then credited the change to "System" and the audit
 * columns had nobody in them. They now record the employee who was signed in.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('a price change names the person who made it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const csrf = csrfOf(await (await admin.request('/staff/cars')).text());
  const car = app.db.prepare('SELECT CarID, Price FROM Car WHERE DeletedAt IS NULL ORDER BY CarID LIMIT 1').get();

  const plan = new URLSearchParams({ _csrf: csrf, ids: String(car.CarID), priceMode: 'percent', priceValue: '5' });
  const preview = await admin.request('/staff/cars/bulk', { method: 'POST', body: plan });
  assert.equal(preview.status, 200, 'the bulk edit shows its preview first');
  const done = await admin.request('/staff/cars/bulk/apply', { method: 'POST', body: plan });
  assert.equal(done.status, 303, 'and goes through when confirmed');

  const row = app.db.prepare('SELECT * FROM CarPriceHistory WHERE CarID = ? ORDER BY ChangedAt DESC LIMIT 1').get(car.CarID);
  assert.equal(Number(row.ChangedBy), 1, 'the change is recorded against the admin who made it');

  const history = await (await admin.request(`/staff/cars/${car.CarID}/price-history`)).text();
  assert.ok(!history.includes('>System<'), 'and the history no longer credits it to System');
});

test('a customer note records the employee who wrote it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const csrf = csrfOf(await (await sales.request('/staff/customers/1')).text());

  const done = await sales.request('/staff/customers/1/log', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, kind: 'Call', note: 'Asked about the instalment plan.' }),
  });
  assert.equal(done.status, 303, 'the note is saved');

  const row = app.db.prepare('SELECT * FROM InteractionLog WHERE CustomerID = 1 ORDER BY CreatedAt DESC LIMIT 1').get();
  assert.equal(Number(row.EmployeeID), 2, 'and it is signed by the salesperson');
});

test('a cancelled sale records who cancelled it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT * FROM Sale ORDER BY SaleID LIMIT 1').get();
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());

  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });

  const row = app.db.prepare('SELECT * FROM SaleCancellation WHERE CarID = ? ORDER BY CancellationID DESC LIMIT 1').get(sale.CarID);
  assert.equal(Number(row.CancelledBy), 1, 'the cancellation names the admin');
});
