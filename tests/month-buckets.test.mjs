import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import time from '../src/time.js';
import i18n from '../src/i18n.js';

/**
 * 502: money is counted in Cairo months.
 *
 * The stored sale time is UTC. A sale at 00:30 Cairo on the 1st is stored at
 * 22:30 on the last day of the month before, so a report that groups on the
 * stored string files it in the wrong month. These tests put a sale on each
 * side of a month edge, and of a year edge, and read the report back.
 */

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  return { app, admin };
}

/** A sale row at a known stored (UTC) time, on a car of the first branch. */
function seedSale(app, { at, amount, employeeId = 1 }) {
  const car = app.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();
  app.db.prepare("UPDATE Car SET Status = 'Sold' WHERE CarID = ?").run(car.CarID);
  app.db
    .prepare(
      `INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod)
       VALUES (?, 1, ?, ?, ?, 'Cash')`,
    )
    .run(car.CarID, employeeId, at, amount);
  return car.CarID;
}

test('the month window is the Cairo month, DST and year edge included', () => {
  /* Cairo is +2 in winter, +3 in summer, so the UTC start of a month moves. */
  assert.deepEqual(time.monthWindow('2026-02'), { start: '2026-01-31 22:00', end: '2026-02-28 22:00' });
  assert.deepEqual(time.monthWindow('2026-07'), { start: '2026-06-30 21:00', end: '2026-07-31 21:00' });
  /* 31 Dec 22:30 UTC is already January in Cairo. */
  assert.equal(time.monthOf('2026-12-31 22:30'), '2027-01');
  assert.deepEqual(time.monthWindow('2027-01'), { start: '2026-12-31 22:00', end: '2027-01-31 22:00' });
  /* And a day window has the same edges. */
  assert.deepEqual(time.dayWindow('2026-12-16'), { start: '2026-12-15 22:00', end: '2026-12-16 22:00' });
});

test('a sale just after midnight on the 1st counts in the new month', async (t) => {
  const { app, admin } = await ready(t);
  app.db.prepare('DELETE FROM Sale').run();
  const month = time.monthOf(new Date());
  const window = time.monthWindow(month);
  /* One sale a minute inside the new month (00:01 Cairo), one a minute before it
     (23:59 Cairo on the last day of the month before). */
  const [y, m] = month.split('-').map(Number);
  const insideAt = window.start; // exactly 00:00 Cairo on the 1st
  const beforeAt = time.stored(new Date(Date.parse(`${window.start.replace(' ', 'T')}Z`) - 60000));
  seedSale(app, { at: insideAt, amount: 1000 });
  seedSale(app, { at: beforeAt, amount: 5000 });

  const page = await (await admin.request('/staff/reports')).text();
  /* The month table prints the month as "Dec 2026", so the row is found by its
     label, and its sales cell is the number under it. */
  /* The page is Arabic, so the label is the translated month name. */
  const label = i18n.translateText(time.formatMonth(`${month}-01`));
  const row = [...page.matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
    .map((m) => m[1])
    .find((cells) => cells.includes(label));
  assert.ok(row, `the report has a row for ${label}`);
  const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
  );
  /* label, sales, revenue: the sale inside the month is counted, the one that
     belongs to the month before is not. */
  assert.ok(['1', '١'].includes(cells[1]), `this month counts one sale, not two: ${cells.join(' | ')}`);
  assert.match(cells[2], /١[.,]?٠٠٠|1[.,]?000/, `and the money is the sale inside the month: ${cells[2]}`);
  assert.ok(!/٥[.,]?٠٠٠|5[.,]?000/.test(cells[2]), 'not the sale from the month before');
});
