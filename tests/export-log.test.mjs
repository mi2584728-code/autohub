import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 189: every file that leaves the shop leaves a line behind.
 *
 * The activity log records writes, and an export is a read, so the one act that
 * copies the books out of the building would otherwise be the only one with no
 * record of it. Each file route writes a row: who, what, how many rows, when.
 */

async function ready(t) {
  const app = await startApp();
  t.after(() => app.close());
  return {
    app,
    admin: await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password),
    sales: await login(app.base, ACCOUNTS.sales.email, ACCOUNTS.sales.password),
    manager: await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password),
  };
}

test('an export writes who took it, what and when', async (t) => {
  const { app, admin } = await ready(t);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM ExportLog').get().n;
  const response = await admin.request('/staff/export/sales.csv');
  assert.equal(response.status, 200, 'the admin takes the file');
  const rows = app.db.prepare('SELECT * FROM ExportLog ORDER BY ExportID DESC LIMIT 1').all();
  assert.equal(rows.length, 1, 'a line on record');
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM ExportLog').get().n, before + 1, 'exactly one line added');
  assert.equal(rows[0].Format, 'csv');
  assert.equal(rows[0].ReportKey, 'sales');
  assert.ok(rows[0].StaffName, 'the name is on the line');
  assert.ok(Number(rows[0].Rows) >= 0, 'and how many rows went out');
});

test('the inventory file and the stock list are logged too', async (t) => {
  const { app, admin } = await ready(t);
  await admin.request('/staff/inventory/export.csv');
  await admin.request('/staff/cars/export.csv');
  const keys = app.db
    .prepare('SELECT ReportKey FROM ExportLog ORDER BY ExportID DESC LIMIT 2')
    .all()
    .map((row) => row.ReportKey)
    .reverse();
  assert.deepEqual(keys, ['inventory', 'stock'], 'both files are on the record');
});

test('a refused export writes nothing', async (t) => {
  const { app, manager } = await ready(t);
  const before = app.db.prepare('SELECT COUNT(*) AS n FROM ExportLog').get().n;
  const refused = await manager.request('/staff/export/sales.csv');
  assert.equal(refused.status, 403, 'the manager may not export by default');
  assert.equal(
    app.db.prepare('SELECT COUNT(*) AS n FROM ExportLog').get().n,
    before,
    'and nothing is logged for a file that never left',
  );
  assert.equal(
    app.db.prepare("SELECT COUNT(*) AS n FROM ExportLog WHERE StaffName = 'مدير الفرع'").get().n,
    0,
    'the manager has no line on the record',
  );
});

test('the owner reads the log on its own page, in Arabic', async (t) => {
  const { admin, sales } = await ready(t);
  await sales.request('/staff/cars/export.csv');
  const page = await admin.request('/admin/exports');
  assert.equal(page.status, 200, 'the page opens for an admin');
  const html = await page.text();
  assert.ok(html.includes('كل ملف خرج من المعرض'), 'the page is Arabic');
  assert.ok(html.includes('كريم عادل'), 'and names the person who took the file');
  assert.match(html, /[٠-٩]/, 'with the time in Arabic digits');

  /* No English left on the page: the headings, the count badge and the times are
     all Arabic, and the only Latin left is the format name itself (csv). */
  const words = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
  const latin = [...new Set(words.match(/\b[A-Za-z]{3,}\b/g) || [])];
  /* A person's name and the format name are the only things allowed to stay in
     Latin; every label around them reads in Arabic. */
  /* 286 wrapped the card title in a card head, so the slice now carries the
     closing tag and the &middot; entity the head prints: markup, not prose. */
  const allowed = ['Auto', 'Hub', 'csv', 'Mohamed', 'Ibrahem', 'Karim', 'Adel', 'middot'];
  assert.deepEqual(latin.filter((word) => !allowed.includes(word)), [], `the page reads in Arabic: ${latin.join(', ')}`);
  for (const heading of ['الصيغة', 'السطور', 'الوقت', 'قائمة المخزون']) {
    assert.ok(html.includes(heading), `the page carries ${heading}`);
  }
  /* The badge follows the number: one row, two, five, eleven all read in Arabic
     (this file keeps one database, so the count depends on the tests before it). */
  assert.match(html, /(سطر واحد|سطرين|سطور|سطر) في السجل/, 'the count badge is in Arabic and agrees with the number');

  const asSales = await sales.request('/admin/exports');
  assert.equal(asSales.status, 403, 'a salesperson cannot read it');
});
