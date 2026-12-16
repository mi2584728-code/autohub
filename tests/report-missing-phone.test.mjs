import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

const require = createRequire(import.meta.url);
const reports = require('../src/reports');

/**
 * 245: customers with no phone number.
 *
 * Phone is NOT NULL in the table, so the gap is an empty or blank value, which
 * a form can still write. The report must list those and only those.
 */

test('a customer with a blank phone is listed and a normal one is not', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db
    .prepare("INSERT INTO Customer (Name, Phone, Email, Password) VALUES ('Nophone', '   ', 'nophone@example.test', 'x')")
    .run();
  app.db
    .prepare("INSERT INTO Customer (Name, Phone, Email, Password) VALUES ('Hasphone', '01000000000', 'hasphone@example.test', 'x')")
    .run();

  const names = reports.getReport(app.db, 'nophone').rows.map((row) => row[1]);
  assert.ok(names.includes('Nophone'), 'the blank number is on the list');
  assert.ok(!names.includes('Hasphone'), 'and a customer with a number is not');
});

test('the report is reachable as a file on the reports page', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/reports')).text();
  assert.ok(page.includes('/staff/export/nophone.csv'), 'the CSV link is on the page');
  const csv = await admin.request('/staff/export/nophone.csv');
  assert.equal(csv.status, 200, 'and the file downloads');
});
