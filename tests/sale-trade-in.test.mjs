import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 148: a trade-in section on the sale.
 *
 * A customer handing in their old car is part of the deal, not a separate lead,
 * so it is recorded beside the sale it belongs to: the car, its plate, the
 * mileage and the value the desk agreed. A half-filled trade-in is refused
 * rather than stored as a guess.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

const pickCar = (app) =>
  app.db.prepare("SELECT CarID, Price FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL ORDER BY CarID LIMIT 1").get();
const anyCustomer = (app) => app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get().CustomerID;

const tradeInOf = (app, saleId) => app.db.prepare('SELECT * FROM SaleTradeIn WHERE SaleID = ?').get(saleId);
const lastSale = (app) => app.db.prepare('SELECT * FROM Sale ORDER BY SaleID DESC LIMIT 1').get();

async function sell(admin, app, car, fields = {}) {
  const csrf = csrfOf(await (await admin.request('/staff/sales/new')).text());
  return admin.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrf,
      carId: String(car.CarID),
      customerId: String(anyCustomer(app)),
      amount: String(car.Price),
      paymentMethod: 'Cash',
      ...fields,
    }),
  });
}

test('a sale records the car the customer handed in', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = pickCar(app);

  const form = await (await admin.request('/staff/sales/new')).text();
  assert.ok(form.includes('استبدال (اختياري)'), 'the form has a trade-in section, in Arabic');
  assert.ok(form.includes('ماركة عربية الاستبدال'), 'with a field for the brand');
  assert.ok(!form.includes(' - EGP '), 'and the car list does not print EGP in an Arabic form');

  await sell(admin, app, car, {
    tradeBrand: 'Toyota',
    tradeModel: 'Corolla',
    tradeYear: '2015',
    tradePlate: 'ALX 1234',
    tradeMileage: '180000',
    tradeValue: '400000',
  });

  const sale = lastSale(app);
  const trade = tradeInOf(app, sale.SaleID);
  assert.ok(trade, 'the trade-in is recorded with the sale');
  assert.equal(trade.Brand, 'Toyota');
  assert.equal(trade.Model, 'Corolla');
  assert.equal(trade.ModelYear, 2015);
  assert.equal(trade.Plate, 'ALX 1234');
  assert.equal(Number(trade.Mileage), 180000);
  assert.equal(Number(trade.Value), 400000);

  // The desk sees it on the sales list, in Arabic.
  const list = await (await admin.request('/staff/sales')).text();
  // A model year is part of a model name, so it keeps its Latin digits.
  assert.ok(list.includes('استبدال: Toyota Corolla 2015'), 'the sales list names the car taken in');

  // And it is on the invoice the customer gets.
  const invoice = await (await admin.request(`/staff/sales/${sale.SaleID}/invoice`)).text();
  assert.ok(invoice.includes('استبدال مستلم'), 'the invoice has a line for it');
  assert.ok(invoice.includes('ALX 1234'), 'with the plate');
});

test('a sale without a trade-in records none, and a half-filled one is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const car = pickCar(app);

  // No trade-in at all: nothing is written.
  await sell(admin, app, car);
  assert.equal(tradeInOf(app, lastSale(app).SaleID), undefined, 'a plain sale has no trade-in row');

  // A brand with no value: refused, and no sale either.
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n;
  await sell(admin, app, car, { tradeBrand: 'Kia' });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n, before, 'the half-filled form wrote no sale');

  // A trade-in worth more than the car: refused too.
  await sell(admin, app, car, {
    tradeBrand: 'Kia',
    tradeModel: 'Sportage',
    tradeYear: '2020',
    tradeValue: String(car.Price + 1000),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale').get().n, before, 'a trade-in worth more than the car wrote no sale');
});
