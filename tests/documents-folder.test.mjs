import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, useEnglish, ACCOUNTS } from './helpers.mjs';

/**
 * 458: a documents folder.
 *
 * The invoice, the contract, the receipt and the tax invoice already existed, one
 * link at a time on the sale that produced them. The folder is the other way
 * round: every document this customer has, each pointing at the same document the
 * sale points at, so nothing can exist here and not there.
 */

const buyer = (app) =>
  app.db
    .prepare('SELECT CustomerID, Email FROM Customer WHERE Email = ?')
    .get(ACCOUNTS.customer.email);

test('the folder lists every document of every purchase', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const me = buyer(app);
  const sales = app.db.prepare('SELECT SaleID FROM LiveSale WHERE CustomerID = ?').all(me.CustomerID);
  assert.ok(sales.length >= 1, 'the demo customer has bought a car');

  const who = await login(app.base, me.Email, ACCOUNTS.customer.password);
  await useEnglish(who);
  const page = await who.request('/account/documents');
  assert.equal(page.status, 200);
  const html = await page.text();

  for (const sale of sales) {
    for (const slug of ['invoice', 'contract', 'receipt', 'tax-invoice']) {
      assert.ok(html.includes(`/account/sales/${sale.SaleID}/${slug}"`), `the ${slug} of sale ${sale.SaleID} is listed`);
      assert.ok(html.includes(`/account/sales/${sale.SaleID}/${slug}.pdf"`), `and its PDF`);
    }
  }
  const expected = sales.length * 4;
  assert.match(html, new RegExp(`${expected} documents across ${sales.length} purchase`), 'the count matches what is listed');
});

test('every link in the folder opens a real document', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const me = buyer(app);
  const who = await login(app.base, me.Email, ACCOUNTS.customer.password);
  await useEnglish(who);
  const html = await (await who.request('/account/documents')).text();
  const hrefs = [...new Set([...html.matchAll(/href="(\/account\/sales\/\d+\/[a-z-]+(?:\.pdf)?)"/g)].map((m) => m[1]))];
  assert.ok(hrefs.length >= 4, 'there is something to open');
  for (const href of hrefs) {
    const response = await who.request(href);
    assert.equal(response.status, 200, `${href} opens`);
  }
});

test('another customer sees their own folder, not yours', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const me = buyer(app);
  const mine = app.db.prepare('SELECT SaleID FROM LiveSale WHERE CustomerID = ?').all(me.CustomerID).map((r) => r.SaleID);

  const other = await login(app.base, 'hassan.ali@example.com', 'Customer@123');
  await useEnglish(other);
  const html = await (await other.request('/account/documents')).text();
  for (const id of mine) {
    assert.ok(!html.includes(`/account/sales/${id}/`), `sale ${id} is not in somebody else's folder`);
  }
});

test('a customer with no purchase gets a sentence, not an empty table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // The showroom seeds every customer with a purchase, so this one signs up here
  // and buys nothing: the folder of a person who has only just arrived.
  const guest = client(app.base);
  const form = await (await guest.request('/register')).text();
  const csrf = /name="_csrf" value="([^"]+)"/.exec(form)[1];
  await guest.request('/register', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, name: 'Nour Adel', phone: '01000000001', email: 'nour@example.com', password: 'Customer@123', confirm: 'Customer@123' }),
  });
  const spare = app.db.prepare("SELECT Email FROM Customer WHERE Email = 'nour@example.com'").get();
  assert.ok(spare, 'a customer who has bought nothing');
  const who = await login(app.base, spare.Email, 'Customer@123');
  await useEnglish(who);
  const html = await (await who.request('/account/documents')).text();
  assert.ok(html.includes('No documents yet'), 'the folder says so in words');
  assert.ok(html.includes('0 documents across 0 purchases'), 'and the count is a real zero, not a blank');
});

test('the account page offers the folder, and the folder is Arabic too', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const me = buyer(app);
  const who = await login(app.base, me.Email, ACCOUNTS.customer.password);
  await useEnglish(who);
  assert.ok((await (await who.request('/account')).text()).includes('href="/account/documents"'), 'a way in from the account');

  await who.request('/language?lang=ar&next=%2Faccount%2Fdocuments');
  const arabic = await (await who.request('/account/documents')).text();
  assert.ok(arabic.includes('مستنداتي'), 'the page title is Arabic');
  assert.ok(arabic.includes('المستندات'), 'and the card heading');
  assert.ok(!arabic.includes('My documents'), 'nothing of the English heading is left');
});
