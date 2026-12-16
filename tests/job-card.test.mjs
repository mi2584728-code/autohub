import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startApp, client, login, useEnglish, ACCOUNTS, root } from './helpers.mjs';

/**
 * 203: a job card that can be printed.
 *
 * The maintenance list is a screen. What a workshop actually works from is a
 * sheet clipped to a clipboard: which car, whose it is, what was asked for, and
 * two lines to sign when the work is done.
 */

function aJob(app) {
  return app.db
    .prepare(
      `SELECT m.*, c.BranchID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE c.DeletedAt IS NULL ORDER BY m.MaintenanceID DESC LIMIT 1`,
    )
    .get();
}

test('the card carries the job, the car and the customer', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);

  const response = await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`);
  assert.equal(response.status, 200, 'the card answers');
  const html = await response.text();
  // The description is a display value: the workshop's own phrases are translated
  // with the page, so the card is compared against what a reader sees.
  const { translateText } = await import('../src/i18n.js');
  assert.ok(html.includes(translateText(job.Description)), 'the work asked for is on it');
  assert.match(html, /رقم أمر الشغل/, 'it says what it is, in Arabic');
  assert.match(html, /JOB-\d{5}/, 'and carries a job number');
  assert.match(html, new RegExp(`AH-${String(job.CarID).padStart(4, '0')}`), 'the stock number a branch files it by');
  const customer = app.db.prepare('SELECT Name FROM Customer WHERE CustomerID = ?').get(job.CustomerID);
  assert.ok(html.includes(customer.Name), 'the customer it belongs to');
  assert.match(html, /الفني/, 'with a line for the technician to sign');
  assert.match(html, /توقيع العميل/, 'and one for the customer');
});

test('the card is a sheet, not a page of the site', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = aJob(app);
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  assert.doesNotMatch(html, /class="topbar"/, 'no navigation');
  assert.doesNotMatch(html, /class="footer"/, 'no footer');
  assert.match(html, /<meta name="robots" content="noindex">/, 'and it is not a page for a search engine');
  assert.match(html, /href="\/assets\/styles\.css\?v=[a-z0-9]+"/, 'the stylesheet carries the build version, or it prints unstyled');
});

test('the English card is in English', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const session = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const english = await useEnglish(session);
  const job = aJob(app);
  const html = await (await english.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  assert.match(html, /Work to be done/, 'the heading is English on the English site');
  assert.match(html, /Technician/, 'and so is the signature line');
});

test('a job that is not there, or not at this branch, is a 404', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  assert.equal((await admin.request('/staff/maintenance/999999/card')).status, 404, 'no such job');

  // A branch manager sees their own branch's paperwork and nothing else.
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const elsewhere = app.db
    .prepare(
      `SELECT m.MaintenanceID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       JOIN StaffAccount sa ON sa.Email = ? WHERE c.BranchID <> (SELECT BranchID FROM Employee WHERE EmployeeID = sa.EmployeeID)
       LIMIT 1`,
    )
    .get(ACCOUNTS.manager.email);
  if (elsewhere) {
    assert.equal((await manager.request(`/staff/maintenance/${elsewhere.MaintenanceID}/card`)).status, 404, "another branch's job card is not readable");
  }
});

test('a customer cannot open a job card', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const job = aJob(app);
  const response = await customer.request(`/staff/maintenance/${job.MaintenanceID}/card`);
  assert.ok(response.status === 403 || response.status === 302, `a customer is turned away (got ${response.status})`);
});

test('the maintenance list offers the card for each job', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/maintenance')).text();
  assert.match(html, /href="\/staff\/maintenance\/\d+\/card"/, 'each row links its card');
  assert.match(html, />أمر شغل</, 'and the link reads in Arabic');
});

test('printing the card keeps its own header and footer', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // app.js injects a print stylesheet that used to hide every header, footer and
  // nav on the page - including the ones a printed sheet carries its branch name,
  // stock number and address in. Only the site's own chrome may be hidden.
  const js = fs.readFileSync(`${root}/public/app.js`, 'utf8');
  const rule = /@media print\{([^}]*)\}/.exec(js);
  assert.ok(rule, 'app.js still carries a print rule');
  assert.doesNotMatch(rule[1], /(^|,)\s*(header|footer|nav)\s*(,|\{)/, 'it does not hide the bare elements');
  assert.match(rule[1], /\.topbar/, 'it hides the site header by its class');
  assert.match(rule[1], /\.footer/, 'and the site footer');
});

test('a job description the workshop wrote reads in Arabic on the card', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // A description that is one of the workshop's own phrases is a display value:
  // it is translated with the page, not printed in English on an Arabic sheet.
  const job = app.db.prepare("SELECT MaintenanceID FROM Maintenance WHERE Description = 'Oil change' LIMIT 1").get();
  assert.ok(job, 'the seed has an oil change');
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  assert.match(html, /تغيير زيت/, 'the work reads in Arabic');
  assert.doesNotMatch(html, />Oil change</, 'and not in English');
});

test('a cancelled job that was never charged says so, instead of printing a zero', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // A printed «التكلفة ٠ ج.م» on a sheet the customer signs reads as "the work was
  // free". A cancelled job with no charge keeps its row and says «بدون تكلفة».
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Cancelled' AND m.Cost = 0 LIMIT 1`,
    )
    .get();
  assert.ok(job, 'the seed has a cancelled job with no charge');
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  assert.match(html, /بدون تكلفة/, 'the total row says there is no charge');
  assert.doesNotMatch(html, /٠ ج\.م/, 'and no zero is printed next to it');
  // 205: the sheet's money row is now one total, and it stays on the sheet.
  assert.match(html, /الإجمالي/, 'the total row itself stays on the sheet');
});

test('a charged job still prints its figure', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = app.db
    .prepare(
      `SELECT m.MaintenanceID, m.Cost FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status <> 'Cancelled' AND m.Cost > 0 ORDER BY m.Cost DESC LIMIT 1`,
    )
    .get();
  assert.ok(job, 'the seed has a charged job');
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  assert.doesNotMatch(html, /بدون تكلفة/, 'a charged job never says there is no charge');
  const { money } = await import('../src/ui.js');
  const { translateText } = await import('../src/i18n.js');
  // money() writes the amount in English; the sheet a reader holds is translated.
  assert.ok(html.includes(translateText(money(job.Cost))), 'the amount is on the sheet');
});
