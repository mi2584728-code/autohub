import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';
import { translateText } from '../src/i18n.js';

/**
 * 180: one page for a staff account, with its branch and its role.
 *
 * A sales employee sees their own; asking for someone else's is refused. An
 * admin opens any of them and gets the team list underneath, which is the way to
 * see who is at which branch without going through the edit form. Everything on
 * the page reads in Arabic.
 */

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  const sales = await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password);
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  return { app, sales, admin };
}

test('a sales employee sees their own branch and role, in Arabic', async (t) => {
  const { app, sales } = await ready(t);
  const page = await (await sales.request('/staff/profile')).text();

  assert.ok(page.includes('ملفي'), 'the page is titled in Arabic');
  assert.ok(page.includes('موظف مبيعات'), 'the role is on the page');
  const branch = app.db
    .prepare('SELECT b.Name FROM StaffAccount s JOIN Employee e ON e.EmployeeID = s.EmployeeID JOIN Branch b ON b.BranchID = e.BranchID WHERE s.Email = ?')
    .get(ACCOUNTS.sales.email).Name;
  assert.ok(page.includes(translateText(branch)), 'and the branch by name, as the site writes it');
  assert.ok(page.includes('الدور'), 'the role label is Arabic');
  assert.ok(page.includes('الفرع'), 'and so is the branch label');
  // A phone number on an Arabic page needs its own direction, or the leading +
  // jumps to the far end and the digits read backwards.
  assert.ok(page.includes('class="num-ltr" dir="ltr"'), 'the phone number is isolated from the Arabic around it');
  for (const english of ['My profile', 'The branch and the role', 'in total', 'Sales employee']) {
    assert.ok(!page.includes(english), `no English left: ${english}`);
  }
});

test('a sales employee cannot open somebody else', async (t) => {
  const { app, sales } = await ready(t);
  const other = app.db
    .prepare('SELECT EmployeeID FROM Employee WHERE EmployeeID <> (SELECT EmployeeID FROM StaffAccount WHERE Email = ?) LIMIT 1')
    .get(ACCOUNTS.sales.email).EmployeeID;
  assert.equal((await sales.request(`/staff/profile/${other}`)).status, 403, 'refused');
});

test('an admin opens any staff account and gets the team list', async (t) => {
  const { app, admin } = await ready(t);
  const employee = app.db.prepare("SELECT EmployeeID, Name FROM Employee WHERE Role = 'Sales Employee' ORDER BY EmployeeID LIMIT 1").get();
  const page = await (await admin.request(`/staff/profile/${employee.EmployeeID}`)).text();

  assert.ok(page.includes(employee.Name), 'the person is named');
  assert.ok(page.includes('الفريق'), 'the team list is there');
  assert.ok(page.includes('كل حسابات الموظفين، بالفرع'), 'with its Arabic subtitle');
  assert.ok(page.includes('خصومات مستنية موافقة صاحب المعرض') || !page.includes('Discounts waiting'), 'any pending count reads in Arabic');
});
