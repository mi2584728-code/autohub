import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 513: the stock list says how many people are waiting for a model.
 *
 * The waiting list lives on the car's own page (511), but the desk decides what
 * to order from the list, so the count belongs there too - one query for the
 * whole page, and only for models somebody is actually waiting for.
 */

/** The first car the list actually shows, read off the page itself: the list is
 *  paged and filtered, so a car picked from the database need not be on it. */
function firstShown(html) {
  // The first match is the select-all box ("Pick every car on this page"), so the
  // first real row is the first label that is not that one.
  const picks = [...html.matchAll(/aria-label="Pick ([^"]+)"/g)].map((m) => m[1]).filter((label) => !label.startsWith('every car'));
  assert.ok(picks.length, 'the list shows at least one car');
  const words = picks[0].split(' ');
  return { brand: words[0], model: words.slice(1).join(' ') };
}

test('the stock list marks a model people are waiting for, and only that one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));

  const before = await (await admin.request('/staff/cars')).text();
  const shown = firstShown(before);
  assert.ok(!before.includes('waiting'), 'nothing is marked before anybody waits');

  app.db
    .prepare(
      `INSERT INTO StockAlert (CustomerID, Name, Phone, Brand, Model, BodyType, BranchID, CreatedAt, Status)
       VALUES (NULL, 'Waiter One', '01000000001', ?, ?, NULL, NULL, '2026-12-22 09:00:00', 'Waiting')`,
    )
    .run(shown.brand, shown.model);

  const count = app.db
    .prepare("SELECT COUNT(*) AS n FROM StockAlert WHERE Status = 'Waiting' AND Brand = ? AND Model = ?")
    .get(shown.brand, shown.model).n;
  assert.equal(count, 1, 'one person is waiting for that model');

  const after = await (await admin.request('/staff/cars')).text();
  assert.ok(after.includes('1 waiting'), 'the row for that model carries the count');

  // A closed wait stops counting.
  app.db.prepare("UPDATE StockAlert SET Status = 'Closed' WHERE Brand = ? AND Model = ?").run(shown.brand, shown.model);
  const closed = await (await admin.request('/staff/cars')).text();
  assert.ok(!closed.includes('1 waiting'), 'a wait that is closed stops counting');
});
