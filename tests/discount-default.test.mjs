import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { translateText } from '../src/i18n.js';

/**
 * The shop ships with the discount rule already on: 5,000 EGP, waiting for a
 * manager above that. The number lives in the owner's settings, so he changes it
 * there; nobody has to switch the rule on first. Its own file because the app
 * inside one test file keeps one database, and this is the seeded state.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  return { app, admin, sales };
}

function sellableCar(app) {
  const branch = app.db
    .prepare('SELECT e.BranchID FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).BranchID;
  return app.db
    .prepare(
      `SELECT * FROM Car WHERE BranchID = ? AND Status = 'Available'
         AND CarID NOT IN (SELECT CarID FROM DiscountApproval)
       ORDER BY CarID LIMIT 1`,
    )
    .get(branch);
}

async function propose(sales, app, car, amount) {
  const customer = app.db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID LIMIT 1').get();
  const form = await (await sales.request('/staff/sales/new')).text();
  return sales.request('/staff/sales', {
    method: 'POST',
    body: new URLSearchParams({
      _csrf: csrfOf(form),
      carId: String(car.CarID),
      customerId: String(customer.CustomerID),
      amount: String(amount),
      paymentMethod: 'Cash',
    }),
  });
}

test('the shop ships with a 5,000 EGP limit that needs no setup', async (t) => {
  const { app, admin, sales } = await ready(t);
  const limit = app.db.prepare("SELECT Value FROM Setting WHERE Key = 'discount.approvalLimit'").get();
  assert.equal(limit.Value, '5000', 'the seeded limit is 5,000 EGP');
  assert.equal(app.db.prepare("SELECT Value FROM Setting WHERE Key = 'discount.overLimit'").get().Value, 'approval', 'and over it the sale waits for a manager');

  const under = sellableCar(app);
  await propose(sales, app, under, Number(under.Price) - 5000);
  assert.ok(
    app.db.prepare('SELECT * FROM Sale WHERE CarID = ? AND VoidedAt IS NULL').get(under.CarID),
    'a 5,000 discount is the limit itself, so it sells without a manager',
  );

  const over = sellableCar(app);
  await propose(sales, app, over, Number(over.Price) - 5001);
  // The flash lands on the page the salesperson is sent back to.
  const page = await (await sales.request('/staff/sales')).text();
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM DiscountApproval WHERE CarID = ?').get(over.CarID).n, 1, 'one EGP more and it waits');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM Sale WHERE CarID = ? AND VoidedAt IS NULL').get(over.CarID).n, 0, 'no sale is written yet');
  // The whole sentence, amount included, has to read in Arabic: a flash built
  // from a template never passes through the dictionary on its own.
  const said = /البيعة اتبعتت لموافقة صاحب المعرض \(خصم ([٠-٩,]+) ج\.م\)/.exec(page);
  assert.ok(said, 'the cashier is told it went for approval, not refused, and the money reads ج.م');
  assert.equal(said[1], '٥,٠٠١', 'with the discount that was offered, in Arabic digits');
  assert.ok(!page.includes('EGP'), 'and no Latin currency left in the sentence');

  const queue = await (await admin.request('/staff/sales')).text();
  assert.ok(queue.includes('خصومات مستنية موافقتك'), 'the manager sees the queue, in Arabic');
  assert.ok(!queue.includes('Discounts waiting for you'), 'with no English left in it');
  const seller = app.db
    .prepare('SELECT Name FROM Employee WHERE EmployeeID = (SELECT EmployeeID FROM DiscountApproval WHERE CarID = ?)')
    .get(over.CarID).Name;
  assert.ok(queue.includes(seller), 'and the name of whoever asked');
});

test('the refusal message reads in Arabic too, money and all', () => {
  const said = translateText('The discount is above the limit (EGP 5,000). Lower it, or have the owner record the sale themselves.');
  assert.equal(said, 'الخصم أكبر من الحد المسموح (٥,٠٠٠ ج.م). قلّل الخصم، أو خلي صاحب المعرض يسجل البيع بنفسه.');
  assert.ok(!said.includes('EGP'), 'no Latin currency left');
});
