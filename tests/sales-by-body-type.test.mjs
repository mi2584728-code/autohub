import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 160: a breakdown by car type.
 *
 * The page broke sales down by brand and by branch; neither answers "what kind
 * of car actually sells". The type lives in CarSpec, so the table joins through
 * it, with a count, the money and each type's share, out of LiveSale.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('sales are broken down by body type with a share', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const types = app.db
    .prepare(
      `SELECT sp.BodyType, COUNT(*) AS n FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID JOIN CarSpec sp ON sp.CarID = c.CarID
       GROUP BY sp.BodyType`,
    )
    .all();
  assert.ok(types.length >= 2, 'the demo data sold more than one kind of car');

  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/reports')).text();

  assert.ok(page.includes('المبيعات حسب نوع العربية'), 'the table reads in Arabic');
  const section = page.slice(page.indexOf('المبيعات حسب نوع العربية'), page.indexOf('</section>', page.indexOf('المبيعات حسب نوع العربية')));
  for (const row of types) {
    // The count is written in Arabic digits.
    const shown = String(row.n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    assert.ok(section.includes(shown), `the ${row.BodyType} row carries its count`);
  }
  assert.match(section, /%/, 'and each type has a share of the money');
  assert.ok(section.includes('نوع العربية'), 'the column is the car type, not the body');
  assert.ok(!page.includes('EGP'), 'no money left in English');
});

test('a voided sale leaves its type behind too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sale = app.db.prepare('SELECT * FROM LiveSale ORDER BY SaleID LIMIT 1').get();
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale').get().n;

  const csrf = csrfOf(await (await admin.request('/staff/cancellations')).text());
  await admin.request('/staff/cancellations', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, saleId: String(sale.SaleID), reason: 'التمويل لم يُوافق', note: '' }),
  });

  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM LiveSale').get().n, before - 1, 'the voided sale is out of the type counts');
});
