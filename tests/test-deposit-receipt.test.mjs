import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
/** The digits an Arabic page writes. */
const toArabicDigits = (text) => String(text).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);


/**
 * 139 and 140: a deposit that records the amount and the balance, and a receipt
 * for a part payment.
 *
 * Both were already built - the customer's deposit page, the desk's review list,
 * the receipt page and its PDF. What was missing was the proof, and the rule the
 * three of them share: only money the branch has confirmed comes off the
 * balance. A transfer still being checked is shown on its own line.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];
const egp = (value) => `ج.م ${Number(value).toLocaleString('en-US')}`;
/** The receipt document writes the number first, the way a paper receipt does. */
const egpDoc = (value) => `${Number(value).toLocaleString('en-US')} ج.م`;

function seedDeposit(app) {
  const car = app.db.prepare("SELECT CarID, Price FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 1").get();
  const customerId = app.db.prepare('SELECT CustomerID FROM Customer WHERE Email = ?').get(ACCOUNTS.customer.email).CustomerID;
  const employeeId = app.db.prepare('SELECT EmployeeID FROM Employee ORDER BY EmployeeID LIMIT 1').get().EmployeeID;
  const requestId = Number(
    app.db
      .prepare(
        'INSERT INTO PurchaseRequest (CarID, CustomerID, EmployeeID, Amount, PaymentMethod, RequestedAt, Status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(car.CarID, customerId, employeeId, car.Price, 'Bank Transfer', '2026-12-10 10:00', 'Pending').lastInsertRowid,
  );
  const pay = (amount, status) =>
    Number(
      app.db
        .prepare(
          'INSERT INTO Payment (PurchaseRequestID, CustomerID, Method, Amount, Reference, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(requestId, customerId, 'InstaPay', amount, 'REF-1', status, '2026-12-10 11:00').lastInsertRowid,
    );
  return { car, customerId, requestId, confirmed: pay(300000, 'Confirmed'), waiting: pay(50000, 'Awaiting review') };
}

test('the deposit page records what was paid and what is left', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM Payment').run();
  const { car } = seedDeposit(app);
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const page = await (await customer.request(`/account/deposit/${car.CarID}`)).text();
  assert.ok(page.includes(toArabicDigits(egp(car.Price))), 'the price of the car is on the page, in Arabic digits');
  assert.ok(page.includes(toArabicDigits(egp(300000))), 'the confirmed deposit is on the page');
  assert.ok(page.includes('المتبقي'), 'and the balance has its own line');
  assert.ok(page.includes(toArabicDigits(egp(car.Price - 300000))), 'the balance is the price less what the branch confirmed');
  assert.ok(page.includes(toArabicDigits(egp(50000))), 'the transfer still being checked is shown too');
  assert.ok(!page.includes(toArabicDigits(egp(car.Price - 350000))), 'but it is not subtracted from the balance yet');
});

test('a part payment gets a receipt, and nobody else can open it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM Payment').run();
  const { confirmed } = seedDeposit(app);
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const page = await customer.request(`/receipts/${confirmed}`);
  assert.equal(page.status, 200, 'the customer who sent it can open the receipt');
  const html = await page.text();
  assert.ok(html.includes('إيصال'), 'the page is a receipt, in Arabic');
  assert.match(html, /RC-\d{4}-\d{4}/, 'with a receipt number');
  assert.ok(html.includes(toArabicDigits(egpDoc(300000))), 'the amount of this payment, in Arabic digits');
  assert.ok(html.includes('مدفوع ومؤكد حتى الآن'), 'and what has been paid so far');
  assert.ok(html.includes('المتبقي'), 'with the balance after it');

  const pdf = await customer.request(`/receipts/${confirmed}/receipt.pdf`);
  assert.equal(pdf.status, 200, 'the printable copy is there');
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF', 'and it is a PDF');

  const other = await login(app.base, 'hassan.ali@example.com', 'Customer@123');
  const denied = await other.request(`/receipts/${confirmed}`);
  assert.equal(denied.status, 403, 'another customer cannot open it');
});

test('the desk confirms a transfer, and the balance moves with it', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM Payment').run();
  const { car, waiting } = seedDeposit(app);
  const staff = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const list = await (await staff.request('/staff/payments')).text();
  assert.ok(list.includes(toArabicDigits(egp(50000))), 'the transfer waiting to be checked is on the desk’s list');
  const csrf = csrfOf(list);

  const done = await staff.request(`/staff/payments/${waiting}`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrf, decision: 'Confirmed' }),
  });
  assert.equal(done.status, 303, 'confirming goes through');
  assert.equal(app.db.prepare('SELECT Status FROM Payment WHERE PaymentID = ?').get(waiting).Status, 'Confirmed');

  const after = await (await customer.request(`/account/deposit/${car.CarID}`)).text();
  assert.ok(after.includes(toArabicDigits(egp(car.Price - 350000))), 'the balance drops by the confirmed amount');
  assert.ok(!after.includes('لسه بيتأكد'), 'and nothing is left waiting');
});

/**
 * 139, in Arabic: the deposit page a customer lands on was written in English -
 * the heading, the labels, the hint, the button - while the rest of the app is
 * Arabic. The two lines that carry a value (the receiving number and the car
 * number, the confirmation after sending) have patterns; everything else is in
 * the dictionary.
 */
test('the deposit page reads in Arabic, labels and all', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  app.db.prepare('DELETE FROM Payment').run();
  const { car } = seedDeposit(app);
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const page = await (await customer.request(`/account/deposit/${car.CarID}`)).text();
  assert.ok(page.includes('ادفع مقدم'), 'the heading is Arabic');
  assert.ok(page.includes('حوّل المقدم على'), 'the receiving line is Arabic');
  assert.ok(page.includes('المبلغ اللي حوّلته'), 'the amount label is Arabic');
  assert.ok(page.includes('ابعت الإيصال'), 'the button is Arabic');
  assert.match(page, /اكتب رقم العربية [٠-٩]+ في ملاحظة التحويل/, 'the car-number line is Arabic, number and all');
  assert.ok(!page.includes('Pay a deposit'), 'no English heading left');
  assert.ok(!page.includes('Send the receipt'), 'no English button left');
  assert.ok(!page.includes('Put the car number'), 'no English instruction left');
});
