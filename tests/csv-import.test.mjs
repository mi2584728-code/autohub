import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * Idea 112: a bulk upload of cars from a CSV, with a preview before it commits.
 *
 * The preview is the point: a file of fifty rows with one bad price is a decision
 * the desk should see before anything is written. Nothing is saved until the
 * preview is confirmed, and the confirm sends the same text back, so what was
 * previewed is what lands.
 */

function csrfFrom(html) {
  const found = /name="_csrf"\s+value="([^"]+)"/.exec(html);
  assert.ok(found, 'the page carries a CSRF token');
  return found[1];
}

async function staff(app) {
  const session = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const page = await session.request('/staff/cars/import');
  assert.equal(page.status, 200, 'the import page answers');
  return { session, html: await page.text() };
}

function post(session, body) {
  return session.request('/staff/cars/import', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
}

const good = (branch) => `brand,model,year,color,price,branch,vin
Kia,Sportage,2025,Red,1200000,${branch},
Hyundai,Tucson,2024,Blue,1400000,${branch},`;

test('the preview shows what will be added, and writes nothing', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await staff(app);
  const token = csrfFrom(html);
  const branch = app.db.prepare('SELECT Name FROM Branch LIMIT 1').get().Name;
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;

  const page = await post(session, [['_csrf', token], ['step', 'preview'], ['csv', good(branch)]]);
  assert.equal(page.status, 200, 'the preview is a page, not a redirect');
  const preview = await page.text();
  assert.match(preview, /Kia/, 'the first row is shown');
  assert.match(preview, /Hyundai/, 'and the second');
  assert.match(preview, /2 of 2 rows are ready/, 'with a count of what is ready');
  assert.match(preview, /Add the ready rows/, 'and a button to commit');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before, 'nothing was written yet');
});

test('a bad row is named in the preview and left out of the commit', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await staff(app);
  const token = csrfFrom(html);
  const branch = app.db.prepare('SELECT Name FROM Branch LIMIT 1').get().Name;
  const csv = `brand,model,year,color,price,branch,vin
Kia,Sportage,2025,Red,1200000,${branch},
Kia,Sportage,2025,Red,not-a-price,${branch},
Kia,Sportage,2025,Red,1200000,No Such Branch,`;

  const preview = await (await post(session, [['_csrf', token], ['step', 'preview'], ['csv', csv]])).text();
  assert.match(preview, /price is not a price/, 'the bad price is named');
  assert.match(preview, /no branch called No Such Branch/, 'and the unknown branch');
  assert.match(preview, /1 of 3 rows are ready/, 'one row is ready of three');

  const before = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
  const done = await post(session, [['_csrf', token], ['step', 'commit'], ['csv', csv]]);
  assert.equal(done.status, 303, 'the commit redirects back to the list');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n, before + 1, 'only the ready row was added');
});

test('a file with no header is refused with the reason', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await staff(app);
  const token = csrfFrom(html);
  const page = await (await post(session, [['_csrf', token], ['step', 'preview'], ['csv', 'Kia,Sportage,2025,Red,1200000,Alexandria']])).text();
  assert.match(page, /The first line has to name the columns/, 'the refusal names the rule');
  assert.match(page, /Missing: brand/, 'and what is missing');
});

test('the committed cars land with the branch and the VIN the row named', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await staff(app);
  const token = csrfFrom(html);
  const branch = app.db.prepare('SELECT BranchID, Name FROM Branch LIMIT 1').get();
  const vin = '1HGBH41JXMN109186';
  const csv = `brand,model,year,color,price,branch,vin\nKia,Sportage,2025,Red,1200000,${branch.Name},${vin}`;
  await post(session, [['_csrf', token], ['step', 'commit'], ['csv', csv]]);

  const car = app.db.prepare('SELECT Brand, Model, Year, Color, Price, BranchID, VIN FROM Car WHERE VIN = ?').get(vin);
  assert.ok(car, 'the car is there');
  assert.equal(car.Brand, 'Kia');
  assert.equal(Number(car.Price), 1200000);
  assert.equal(Number(car.BranchID), Number(branch.BranchID), 'in the branch the row named');
});

test('the import page is Arabic on the Arabic console', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await session.request('/staff/cars/import')).text();
  for (const arabic of ['استيراد عربيات من ملف CSV', 'الملف', 'أو الصق المحتوى هنا', 'اعرض الصفوف', 'عربية في كل سطر، وأول سطر يسمّي الأعمدة:']) {
    assert.ok(html.includes(arabic), `the Arabic label is there: ${arabic}`);
  }
  for (const english of ['Import cars from a CSV', 'or paste it here', 'Preview the rows', 'One car per line']) {
    assert.ok(!html.includes(english), `no English left behind: ${english}`);
  }
});

test('the preview explains a bad row in Arabic too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const token = csrfFrom(await (await session.request('/staff/cars/import')).text());
  const csv = 'brand,model,year,color,price,branch,vin\nKia,Sportage,2025,Red,not-a-price,No Such Branch,';
  const page = await (await post(session, [['_csrf', token], ['step', 'preview'], ['csv', csv]])).text();
  assert.match(page, /السعر مش سعر/, 'the price reason is Arabic');
  assert.match(page, /مفيش فرع اسمه No Such Branch/, 'and the branch reason carries the name');
  assert.ok(!page.includes('price is not a price'), 'with no English left behind');
});

test('a VIN already on a car is refused, and the refusal names that car', async (t) => {
  // 510: the import said "VIN is already on a car" and nothing more, so the desk
  // had to go looking for which one. It now names the car, the way the form does.
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await staff(app);
  const token = csrfFrom(html);
  const branch = app.db.prepare('SELECT Name FROM Branch LIMIT 1').get().Name;
  const held = app.db
    .prepare("SELECT CarID, Brand, Model, VIN FROM Car WHERE VIN IS NOT NULL AND VIN != '' ORDER BY CarID LIMIT 1")
    .get();
  assert.ok(held, 'the demo stock has a car with a VIN');

  const csv = `brand,model,year,color,price,branch,vin
Kia,Sportage,2025,Red,1200000,${branch},${held.VIN}`;
  const preview = await (await post(session, [['_csrf', token], ['step', 'preview'], ['csv', csv]])).text();
  assert.match(preview, new RegExp(`already on car #${held.CarID}`), 'the row names the car that holds the VIN');
  assert.match(preview, new RegExp(held.Brand), 'and its make');
  assert.match(preview, /0 of 1 rows are ready/, 'the row is not ready to add');
});

test('one VIN twice in one file is refused at the second line', async (t) => {
  // A file could carry the same VIN on two lines and both were called ready,
  // because each row was only checked against the database.
  const app = await startApp();
  t.after(() => app.close());
  const { session, html } = await staff(app);
  const token = csrfFrom(html);
  const branch = app.db.prepare('SELECT Name FROM Branch LIMIT 1').get().Name;
  const vin = 'JTDBR32E720123456';
  const csv = `brand,model,year,color,price,branch,vin
Kia,Sportage,2025,Red,1200000,${branch},${vin}
Kia,Sportage,2025,Red,1200000,${branch},${vin}`;
  const preview = await (await post(session, [['_csrf', token], ['step', 'preview'], ['csv', csv]])).text();
  assert.match(preview, /on line 2 of this file/, 'the second row points at the first');
  assert.match(preview, /1 of 2 rows are ready/, 'only the first row is ready');
});
