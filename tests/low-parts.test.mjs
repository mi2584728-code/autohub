import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 229: a part at or under its reorder level is a part somebody has to order. The
 * shelf puts those first and counts them above the table.
 */

const csrfOf = (html) => /name="_csrf" value="([^"]+)"/.exec(html)[1];

test('a part at its reorder level is marked, and counted above the table', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const part = app.db.prepare('SELECT PartID AS id, ReorderLevel FROM Part ORDER BY PartID LIMIT 1').get();
  app.db.prepare('UPDATE Part SET Stock = ? WHERE PartID = ?').run(Number(part.ReorderLevel), part.id);
  const html = await (await admin.request('/staff/parts')).text();
  assert.match(html, /قليل/, 'the part carries the low mark');
  assert.match(html, /عند حد إعادة الطلب أو أقل/, 'and the page counts how many are short');
});

test('a part above its reorder level is not marked', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const part = app.db.prepare('SELECT PartID AS id, ReorderLevel FROM Part ORDER BY PartID LIMIT 1').get();
  app.db.prepare('UPDATE Part SET Stock = ? WHERE PartID = ?').run(Number(part.ReorderLevel) + 5, part.id);
  const html = await (await admin.request('/staff/parts')).text();
  const line = html.split('<tr>').find((chunk) => chunk.includes(`/staff/parts/${part.id}/stock`));
  assert.ok(line, 'the part is on the page');
  assert.ok(!line.includes('قليل'), 'and is not marked low');
});

test('the shelf lists the short parts first', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const rows = app.db.prepare('SELECT PartID AS id, Stock, ReorderLevel FROM Part').all();
  for (const row of rows) app.db.prepare('UPDATE Part SET Stock = ? WHERE PartID = ?').run(Number(row.ReorderLevel) + 9, row.id);
  const short = rows[0];
  app.db.prepare('UPDATE Part SET Stock = 0 WHERE PartID = ?').run(short.id);
  const html = await (await admin.request('/staff/parts')).text();
  const firstRow = html.split('<tbody>')[1].split('<tr>')[1];
  assert.ok(firstRow.includes('قليل'), 'the short part heads the list');
});

test('the reorder level can be set when a part is added', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const page = await (await admin.request('/staff/parts')).text();
  await admin.request('/staff/parts', {
    method: 'POST',
    body: new URLSearchParams({ _csrf: csrfOf(page), name: 'طقم بوجيهات', stock: '2', unitPrice: '600', reorderLevel: '5' }),
  });
  const saved = app.db.prepare("SELECT Stock, ReorderLevel FROM Part WHERE Name = 'طقم بوجيهات' ORDER BY PartID DESC LIMIT 1").get();
  assert.equal(Number(saved.ReorderLevel), 5, 'the level is kept');
  assert.equal(Number(saved.Stock), 2, 'and the count');
  const html = await (await admin.request('/staff/parts')).text();
  const line = html.split('<tr>').find((chunk) => chunk.includes('طقم بوجيهات'));
  assert.ok(line && line.includes('قليل'), 'a part under its level is marked straight away');
});
