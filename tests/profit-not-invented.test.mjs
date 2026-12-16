import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp } from './helpers.mjs';

const require = createRequire(import.meta.url);
const reports = require('../src/reports');

/**
 * 238 and 239: a profit figure and a margin, but only where the cost is
 * recorded.
 *
 * The report used to fall back to 88% of the list price when a car had no
 * intake cost, so it printed a confident profit for a car whose cost nobody
 * knew. These tests hold it to a recorded cost or a blank.
 */

const columns = (report) => report.columns;
const rowFor = (report, saleId) => report.rows.find((row) => row[0] === saleId);

function saleWithoutCost(app) {
  const branch = app.db.prepare('SELECT BranchID AS id FROM Branch LIMIT 1').get();
  const car = app.db
    .prepare("INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES ('Unknowncost', 'Test', 2024, 'Blue', 900000, 'Sold', ?)")
    .run(branch.id);
  const customer = app.db.prepare('SELECT CustomerID AS id FROM Customer LIMIT 1').get();
  const employee = app.db.prepare('SELECT EmployeeID AS id FROM Employee LIMIT 1').get();
  const sale = app.db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, 850000, ?)')
    .run(Number(car.lastInsertRowid), customer.id, employee.id, '2026-12-01 10:00', 'Cash');
  return Number(sale.lastInsertRowid);
}

test('a car with no recorded cost shows no profit, not a guess', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const saleId = saleWithoutCost(app);
  const report = reports.getReport(app.db, 'profit');
  const row = rowFor(report, saleId);
  assert.ok(row, 'the sale is in the report');
  const costAt = columns(report).indexOf('Cost (EGP)');
  const profitAt = columns(report).indexOf('Profit (EGP)');
  const marginAt = columns(report).indexOf('Margin %');
  assert.equal(row[costAt], 'Not recorded', 'the cost says it is missing');
  assert.equal(row[profitAt], '', 'and no profit is printed');
  assert.equal(row[marginAt], '', 'and no margin either');
});

test('a recorded cost gives the real profit and margin', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const sale = app.db.prepare('SELECT SaleID AS id, CarID AS carId, Amount AS amount FROM Sale WHERE VoidedAt IS NULL LIMIT 1').get();
  app.db.prepare('INSERT OR REPLACE INTO CarIntake (CarID, ArrivedAt, Cost) VALUES (?, ?, ?)').run(sale.carId, '2026-01-02 09:00', 600000);
  const report = reports.getReport(app.db, 'profit');
  const row = rowFor(report, sale.id);
  const costAt = columns(report).indexOf('Cost (EGP)');
  const profitAt = columns(report).indexOf('Profit (EGP)');
  const marginAt = columns(report).indexOf('Margin %');
  assert.equal(row[costAt], 600000, 'the recorded cost is printed');
  assert.equal(row[profitAt], Math.round(Number(sale.amount)) - 600000, 'profit is price minus that cost');
  assert.equal(row[marginAt], Number((((Math.round(Number(sale.amount)) - 600000) / Math.round(Number(sale.amount))) * 100).toFixed(1)), 'and the margin follows');
});
