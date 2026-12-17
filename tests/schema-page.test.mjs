import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, login, ACCOUNTS } from './helpers.mjs';

/**
 * 449: the schema page, read out of the database.
 *
 * The diagrams say what the tables mean. This part says what the build actually
 * holds - every table, its columns, its types and what it points at - read from
 * sqlite_master and PRAGMA, so the page cannot describe a table that does not
 * exist or miss one that does. The search box filters the cards without the
 * server, and the page is the whole list without the script.
 */

test('every table in the database is on the page, with its columns', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const html = await (await admin.request('/staff/schema')).text();

  const tables = app.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);
  assert.ok(tables.length > 20, `the build has ${tables.length} tables`);
  for (const name of tables) {
    assert.ok(html.includes(`id="table-${name}"`), `${name} has its own card`);
  }
  assert.equal((html.match(/data-schema-table/g) || []).length, tables.length, 'and nothing else does');

  /* One table's columns, read the way the page reads them. */
  const sample = 'Car';
  const columns = app.db.prepare('PRAGMA table_info(Car)').all().map((c) => c.name);
  assert.ok(columns.length > 5, 'the car table has columns');
  for (const column of columns) assert.ok(html.includes(`<code>${column}</code>`), `Car.${column} is listed`);
});

test('it shows the foreign keys, so the diagram and the tables agree', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const html = await (await admin.request('/staff/schema')).text();
  const keys = app.db.prepare('PRAGMA foreign_key_list(Car)').all();
  assert.ok(keys.length > 0, 'a car points at its branch');
  for (const key of keys) {
    assert.ok(html.includes(`${key.from}</code> &rarr; <code>${key.table}.${key.to}`), `Car.${key.from} points at ${key.table}.${key.to}`);
  }
});

test('the search box and the jump list are there, and the script filters the cards', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await admin.request('/language?lang=en&next=%2F');
  const html = await (await admin.request('/staff/schema')).text();
  assert.match(html, /<input class="input" type="search" data-schema-search/, 'there is a search field');
  assert.match(html, /data-schema-count>[^<]*tables</, 'and a count');
  assert.match(html, /href="#table-Car"/, 'the jump list links to a table');
  const js = (await import('node:fs')).readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(js, /document\.querySelector\('\[data-schema-search\]'\)/, 'the script finds the field');
  assert.match(js, /card\.hidden = !match;/, 'and hides the cards that do not match');
});

test('the page is in Arabic for an Arabic session', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/schema')).text();
  assert.ok(html.includes('كل جدول زي ما الداتابيز فيه'), 'the heading is Arabic');
  assert.ok(html.includes('دور على جدول أو عمود'), 'and the search label');
});
