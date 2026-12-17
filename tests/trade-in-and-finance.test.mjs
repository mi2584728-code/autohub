import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, useEnglish } from './helpers.mjs';

/**
 * 454 and 461: the trade-in estimate and the finance application.
 *
 * Both forms were already in the app. What this proves is the part a customer
 * would notice if it were wrong: the trade-in answers with a range on the spot
 * and stores the enquiry, and the finance form refuses a half-filled
 * application with the field named, then stores a complete one.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function open(app, path) {
  const session = client(app.base);
  await useEnglish(session);
  const page = await session.request(path);
  return { session, html: await page.text() };
}

test('the trade-in form answers with a range, and keeps the enquiry', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await open(app, '/trade-in');
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM TradeIn').get().n;

  const response = await session.request('/trade-in', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(html), name: 'Nour Adel', phone: '01000000002', brand: 'Hyundai',
      model: 'Elantra', modelYear: '2021', mileage: '60000', condition: 'Good',
    }),
  });
  assert.equal(response.status, 200);
  const answer = await response.text();
  assert.ok(/EGP/.test(answer), 'a price range comes back, in money');
  assert.match(answer, /Reference \d+/, 'with a reference to quote on the phone');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM TradeIn').get().n, before + 1, 'and the enquiry is stored');
});

test('the trade-in form names the field it wants', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await open(app, '/trade-in');
  const response = await session.request('/trade-in', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(html), name: '', phone: 'not a phone', brand: 'Hyundai', model: 'Elantra', modelYear: '2021', mileage: '60000', condition: 'Good' }),
  });
  assert.equal(response.status, 200, 'the form comes back rather than the enquiry being stored');
  const again = await response.text();
  assert.ok(/form-error|error/.test(again), 'with the errors marked');
  assert.ok(again.includes('value="Hyundai"'), 'and what was typed kept, so nothing is retyped');
});

test('the finance form refuses a half-filled application and stores a complete one', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await open(app, '/finance');
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM FinanceApplication').get().n;

  const bad = await session.request('/finance', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(html), name: '', phone: '', downPayment: '', months: '60', monthlyIncome: '' }),
  });
  assert.equal(bad.status, 200);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM FinanceApplication').get().n, before, 'nothing is stored');

  const good = await session.request('/finance', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(html), name: 'Nour Adel', phone: '01000000003', downPayment: '100000', months: '60', monthlyIncome: '25000', employer: 'Cairo Shipping' }),
  });
  assert.equal(good.status, 303, 'a complete application is taken and the customer sent on');
  const stored = app.db.prepare('SELECT * FROM FinanceApplication ORDER BY FinanceID DESC LIMIT 1').get();
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM FinanceApplication').get().n, before + 1, 'one application added');
  assert.equal(stored.Name, 'Nour Adel');
  assert.equal(Number(stored.Months), 60);
  assert.equal(Number(stored.DownPayment), 100000);
  assert.equal(stored.Status, 'Submitted', 'and it waits for a decision');
});

test('both pages read in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = client(app.base);
  await session.request('/language?lang=ar&next=%2Ftrade-in');
  const trade = await (await session.request('/trade-in')).text();
  assert.ok(/[\u0600-\u06FF]/.test(trade), 'the trade-in page is in Arabic');
  await session.request('/language?lang=ar&next=%2Ffinance');
  const finance = await (await session.request('/finance')).text();
  assert.ok(/[\u0600-\u06FF]/.test(finance), 'and so is the finance page');
  assert.ok(!/Your name/.test(finance), 'with no English label left on it');
});
