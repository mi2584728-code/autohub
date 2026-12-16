import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 218: work done under a warranty the workshop already gave is free to the
 * customer, so the invoice they sign carries no prices at all - and the parts are
 * still listed, because they are entitled to know what was fitted.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

function finishedJobWithParts(app) {
  return app.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.Cost FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE s.Status = 'Completed' AND EXISTS (SELECT 1 FROM JobPart p WHERE p.MaintenanceID = m.MaintenanceID)
       ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get();
}

test('a warranty repair prints no prices, and still lists the parts', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJobWithParts(app);
  assert.ok(job, 'the demo has a finished job with parts on it');
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), months: '', warrantyRepair: '1' }),
  });
  assert.equal(Number(app.db.prepare('SELECT WarrantyRepair FROM Maintenance WHERE MaintenanceID = ?').get(job.id).WarrantyRepair), 1);

  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const sheet = html.slice(html.indexOf('class="sheet"'), html.indexOf('</dl>'));
  assert.match(sheet, /شغل ضمان/, 'the sheet says the work is under warranty');
  assert.ok(!/ج\.م/.test(sheet), 'and prints no amount at all');
  assert.match(html, /القطع/, 'the parts are still listed');
});

test('a job that is not under warranty keeps its prices', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJobWithParts(app);
  app.db.prepare('UPDATE Maintenance SET WarrantyRepair = 0 WHERE MaintenanceID = ?').run(job.id);
  const html = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const sheet = html.slice(html.indexOf('class="sheet"'), html.indexOf('</dl>'));
  assert.match(sheet, /ج\.م/, 'the prices are on the sheet');
  assert.ok(!html.includes('شغل ضمان'), 'and nothing claims warranty work');
});

test('turning the flag off again brings the prices back', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = finishedJobWithParts(app);
  const page = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), months: '', warrantyRepair: '1' }),
  });
  const on = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  await admin.request(`/staff/maintenance/${job.id}/warranty`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(on), months: '', warrantyRepair: '0' }),
  });
  const off = await (await admin.request(`/staff/maintenance/${job.id}/card`)).text();
  const sheet = off.slice(off.indexOf('class="sheet"'), off.indexOf('</dl>'));
  assert.match(sheet, /ج\.م/, 'the price is back');
});
