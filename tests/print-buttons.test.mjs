import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, login, useEnglish, client, root, ACCOUNTS } from './helpers.mjs';

/**
 * 299: a print button on every page that makes sense.
 *
 * The pages whose body is a list or a document print as they stand, because the
 * print stylesheet takes the console off the page. A form is not one of them:
 * printing a half-filled form helps nobody, so those pages stay without one.
 */

const LIST_PAGES = [
  '/staff/reports',
  '/staff/stock-ageing',
  '/staff/inventory',
  '/staff/data-health',
  '/staff/activity',
  '/staff/customers',
  '/staff/cars',
  '/staff/purchase-orders',
  '/staff/suppliers',
  '/admin/users',
  '/admin/branches',
];

test('every list page carries a print button, and it calls the browser print', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await useEnglish(admin);
  for (const page of LIST_PAGES) {
    const html = await (await admin.request(page)).text();
    assert.match(html, /data-print/, `${page} can be printed`);
    assert.match(html, /Print this page/, `${page} says what the button does`);
  }
});

test('the print stylesheet takes the console off the paper', () => {
  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const print = css.slice(css.indexOf('@media print'));
  assert.ok(print.length > 0, 'there is a print block');
  assert.match(print, /\.sidebar|\.topbar/, 'the navigation is hidden when printing');
});

/**
 * 477: a car page printed on paper is the car, its price, its specification and
 * where to find it. The cold-start notice, the share row, the instalment
 * sliders, the spin control, the thumbnails and the localhost link field are
 * screen furniture, and the sheet that came out of the printer before this
 * carried all of them.
 */
test('the car page prints as a car sheet, not as the screen', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  const css = fs.readFileSync(`${root}/public/styles.css`, 'utf8');
  const start = css.indexOf('/* 477:');
  assert.ok(start > 0, 'the car page print rules are in the stylesheet');
  const carPrint = css.slice(start, css.indexOf('\n}', start));
  for (const selector of ['.cold-start', '.share-card', '.gallery-thumbs', '.car-spin', '.topbar', '.footer', '.tabbar', '.ah-crumbs']) {
    assert.ok(carPrint.includes(selector), `${selector} must be hidden on paper`);
  }
  assert.match(carPrint, /\.detail-side > :not\(\.price-card\):not\(\.qr-card\)/, 'the price and the QR code are what a printed sheet keeps');

  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? LIMIT 1').get('Available');
  const browser = client(app.base);
  await browser.request('/language?lang=en&next=/cars');
  const html = await (await browser.request(`/cars/${car.CarID}`)).text();
  for (const cls of ['share-card', 'price-card', 'qr-card', 'calc-card']) {
    assert.ok(html.includes(cls), `the car page carries .${cls} for the print rules to reach`);
  }
  const share = /<div class="card buy-card share-card">[\s\S]*?<\/div>\s*<\/div>/.exec(html);
  assert.ok(share && share[0].includes('car-link'), 'the link field that prints a localhost address lives in the share card');
});
