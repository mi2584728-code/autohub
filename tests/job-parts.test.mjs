import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, login, ACCOUNTS, toNumber } from './helpers.mjs';

/**
 * 204: a parts list on a job.
 *
 * A job was one description and one cost. A workshop needs to say which parts
 * went into the car, what each cost and what they add up to - and the customer
 * needs to see that on the card they are given.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

async function aJob(app) {
  // A job that is still open: the empty-parts line differs for a finished one,
  // and that case has its own test below.
  return app.db
    .prepare(
      `SELECT m.MaintenanceID, m.Cost FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE c.DeletedAt IS NULL AND COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress')
       ORDER BY m.MaintenanceID DESC LIMIT 1`,
    )
    .get();
}

/** A job the seed gave parts to, for the tests that need one. */
async function aJobWithParts(app) {
  return app.db
    .prepare(
      // 218: a job done under warranty prints no prices at all, so the price tests
      // take an ordinary job.
      `SELECT m.MaintenanceID, m.Cost FROM Maintenance m JOIN JobPart p ON p.MaintenanceID = m.MaintenanceID
       WHERE m.WarrantyRepair = 0 GROUP BY m.MaintenanceID ORDER BY m.MaintenanceID DESC LIMIT 1`,
    )
    .get();
}

test('a part added on the card is listed with its line total and the sum', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = await aJob(app);
  app.db.prepare('DELETE FROM JobPart WHERE MaintenanceID = ?').run(job.MaintenanceID);

  const page = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  assert.match(page, /مفيش قطع على أمر الشغل ده لسه/, 'the card says there are no parts yet');

  const added = await admin.request(`/staff/maintenance/${job.MaintenanceID}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), description: 'Oil filter', quantity: '2', unitPrice: '320' }),
  });
  assert.ok([302, 303].includes(added.status), 'adding a part redirects back to the card');

  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  // A part name the dictionary knows reads in Arabic like the rest of the sheet.
  assert.match(html, /فلتر زيت/, 'the part is on the card, in the page\'s language');
  assert.match(html, /٢/, 'with its quantity');
  // Every number in the parts table, as the page writes it: 2 x 320 is on it.
  // The currency label carries a full stop, which toNumber keeps: strip it first.
  const cells = [...html.matchAll(/<td class="num">([^<]*)<\/td>/g)].map((m) => toNumber(m[1].replace(/ج\.م/g, '')));
  assert.ok(cells.includes(2), `the quantity is on it (${cells.join(', ')})`);
  assert.ok(cells.includes(320), 'the unit price is on it');
  assert.ok(cells.includes(640), 'and the line total is quantity times price');

  // 205: the job's total is its lines added up, so adding a part raises it by the
  // part's line total - the figure and the sheet can no longer disagree.
  const cost = app.db.prepare('SELECT Cost FROM Maintenance WHERE MaintenanceID = ?').get(job.MaintenanceID).Cost;
  assert.equal(Number(cost), Number(job.Cost) + 640, 'the job total moved by the part line');
});

test('a part can be taken off the card again', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = await aJobWithParts(app);
  const page = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  const part = app.db.prepare('SELECT PartID FROM JobPart WHERE MaintenanceID = ? LIMIT 1').get(job.MaintenanceID);
  assert.ok(part, 'the seed has a part on a job');
  await admin.request(`/staff/maintenance/${job.MaintenanceID}/parts/${part.PartID}/remove`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page) }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM JobPart WHERE PartID = ?').get(part.PartID).n, 0, 'the part is gone');
});

test('a part with no name, or a zero quantity, is refused', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = await aJob(app);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM JobPart WHERE MaintenanceID = ?').get(job.MaintenanceID).n;
  const page = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();

  await admin.request(`/staff/maintenance/${job.MaintenanceID}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), description: '', quantity: '0', unitPrice: '100' }),
  });
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM JobPart WHERE MaintenanceID = ?').get(job.MaintenanceID).n, before, 'nothing was written');
});

test('a customer cannot put a part on a job', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const job = await aJob(app);
  const response = await customer.request(`/staff/maintenance/${job.MaintenanceID}/parts`, {
    method: 'POST',
    body: new URLSearchParams({ description: 'Free tyres', quantity: '1', unitPrice: '0' }),
  });
  assert.ok([302, 400, 403].includes(response.status), `turned away (${response.status})`);
});

test('the add form is on screen only, and the parts table prints', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = await aJobWithParts(app);
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  const form = /<div class="card no-print sheet-add-part">/.exec(html);
  assert.ok(form, 'the form is marked no-print, because a printed card cannot be typed on');
  assert.match(html, /class="sheet-parts-table"/, 'and the table itself is part of the sheet');
});

test('the parts total is labelled as part of the cost, not a second charge', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const job = await aJobWithParts(app);
  const html = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
  // Two money figures on a sheet a customer signs is an argument at the counter
  // unless the sheet says how they relate.
  assert.match(html, /إجمالي القطع \(داخل التكلفة\)/, 'the parts total says it sits inside the job cost');
  assert.doesNotMatch(html, />Parts total</, 'and not as a bare second figure');
});

test('a finished job says it has no parts, without the "yet"', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // «لسه» is "not yet", which promises parts will be fitted. A cancelled job will
  // never have any, so the same line has to say what is true of it.
  // The rule is not about which status it is, but whether the job can still have
  // parts fitted: a completed job and a cancelled one cannot, an open one can.
  for (const finished of ['Cancelled', 'Completed']) {
    const job = app.db
      .prepare(
        `SELECT m.MaintenanceID FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
         WHERE s.Status = ? LIMIT 1`,
      )
      .get(finished);
    assert.ok(job, `the seed has a ${finished.toLowerCase()} job`);
    app.db.prepare('DELETE FROM JobPart WHERE MaintenanceID = ?').run(job.MaintenanceID);
    const page = await (await admin.request(`/staff/maintenance/${job.MaintenanceID}/card`)).text();
    assert.match(page, /مفيش قطع على أمر الشغل ده\./, `${finished}: it says there are no parts on this job`);
    assert.doesNotMatch(page, /مفيش قطع على أمر الشغل ده لسه/, `${finished}: it does not promise parts later`);
  }

  const open = await aJob(app);
  const openPage = await (await admin.request(`/staff/maintenance/${open.MaintenanceID}/card`)).text();
  assert.match(openPage, /مفيش قطع على أمر الشغل ده لسه/, 'a job still being worked on keeps the "yet"');
});
