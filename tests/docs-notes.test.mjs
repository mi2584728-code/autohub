import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { root, startApp } from './helpers.mjs';

const require = createRequire(import.meta.url);

/**
 * 363, 364 and 367: what the app was tested on, and how to import the Postman
 * collection.
 *
 * A "tested on" note is only worth having if it names the versions the project
 * actually ran, so this checks the README against the Node version the suite
 * runs on and the SQLite the app loads, and that the import steps are there.
 */
test('the README says what the app was tested on', () => {
  const readme = fs.readFileSync(`${root}/README.md`, 'utf8');
  const major = process.versions.node.split('.')[0];
  assert.match(readme, new RegExp(`Node ${major}\\.`), 'the Node version the suite runs on is named');
  assert.match(readme, /SQLite 3\./, 'and the SQLite version');
  assert.match(readme, /Chrome/, 'and the browser the pages were checked in');
});

test('the Postman import steps are in the README', () => {
  const readme = fs.readFileSync(`${root}/README.md`, 'utf8');
  const start = readme.indexOf('### Importing the Postman collection');
  assert.ok(start > 0, 'there is an import section');
  const block = readme.slice(start, readme.indexOf('##', start + 4));
  for (const step of ['Import', 'baseUrl', 'Get token', 'Refresh a token']) {
    assert.ok(block.includes(step), `the steps mention ${step}`);
  }
});

test('the appendix lists every table the schema creates', () => {
  // The appendix said "the forty-one tables" while the schema created sixty-one,
  // and twenty of them had no row: a number in a document is a claim, and a reader
  // who counts finds it wrong. The count in the tree and the heading are checked
  // too, so the three cannot drift apart again.
  const schema = fs.readFileSync(`${root}/db/schema.sqlite.sql`, 'utf8');
  const tables = [...schema.matchAll(/^CREATE TABLE (\w+)/gm)].map((match) => match[1]);
  assert.ok(tables.length > 40, `the schema has its tables (${tables.length})`);

  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  const start = doc.indexOf('## 21. Appendix');
  assert.ok(start > 0, 'the appendix is there');
  const section = doc.slice(start);
  for (const table of tables) {
    assert.match(section, new RegExp(`^\\| ${table} \\|`, 'm'), `the appendix has no row for ${table}`);
  }
  const listed = [...section.matchAll(/^\| (\w+) \|/gm)].map((match) => match[1]).filter((name) => name !== 'Table');
  assert.equal(listed.length, tables.length, 'the appendix lists as many tables as the schema creates');
  assert.ok(doc.includes(`(${tables.length} tables)`), 'the file tree says the same number');
});

test('the documentation says how many route modules the server loads', () => {
  const server = fs.readFileSync(`${root}/server.js`, 'utf8');
  const modules = (server.match(/require\('\.\/src\/routes\//g) || []).length;
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  assert.ok(doc.includes(`imports ${words[modules]} modules`), `the document should say ${words[modules]} modules; server.js loads ${modules}`);
});

test('the README counts the supporting tables it lists', () => {
  // It said "Four supporting tables" over a list of fifteen. A reader who counts
  // finds it wrong, so the word and the list are checked against each other.
  const readme = fs.readFileSync(`${root}/README.md`, 'utf8');
  const start = readme.search(/^\w+ supporting tables are added/m);
  assert.ok(start > 0, 'the supporting-tables paragraph is there');
  const block = readme.slice(start, readme.indexOf('`db/schema.sql` is the MySQL version', start));
  const word = /^(\w+) supporting tables/.exec(block)[1].toLowerCase();
  const cells = [...block.matchAll(/^\| ([^|]+)\|/gm)].map((match) => match[1]);
  const names = cells.flatMap((cell) => [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1]));
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen'];
  assert.ok(words.includes(word), `the count is a number word ("${word}")`);
  assert.equal(word, words[names.length], `the README says ${word} and lists ${names.length}`);
});

test('the documentation counts the test files that are there', () => {
  // Section 18 said "three test files, fifteen tests" long after the suite had
  // grown to a file per area: a reader who runs the suite sees a different number.
  const files = fs.readdirSync(`${root}/tests`).filter((name) => name.endsWith('.test.mjs')).length;
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  assert.ok(doc.includes(`${files} files, node --test`), `the file tree should say ${files} files`);
  assert.ok(doc.includes(`over ${files} test files`), `section 18 should say ${files} test files`);
  assert.doesNotMatch(doc, /three test files/, 'and not the number it had when it was written');
  const photos = fs.readdirSync(`${root}/public/photos/cars`).length;
  assert.ok(doc.includes(`${photos} pictures`), `the file tree should count the ${photos} photographs`);
});

test('the catalogue numbers in the documentation are the catalogue numbers', async () => {
  // The document names the size of the catalogue and of the seeded stock: 695
  // models, 92 brands, 3,046 cars. Each of those is a claim a reader can check in
  // one query, so the test checks them instead of trusting the prose.
  const { FULL_CATALOG } = require('../src/catalog.js');
  const { MODEL_PHOTOS } = require('../src/car-photos.js');
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');

  const models = FULL_CATALOG.length;
  const brands = new Set(FULL_CATALOG.map((row) => row[0])).size;
  assert.ok(doc.includes('695 models, 92 brands'), 'the section heading counts the catalogue');
  assert.equal(models, 695, `the catalogue holds ${models} models`);
  assert.equal(brands, 92, `across ${brands} brands`);

  // Every model has a photograph of that model: the document says so, and a car
  // without one falls back to the drawn artwork rather than to a stand-in.
  const without = FULL_CATALOG.map((row) => `${row[0]} ${row[1]}`).filter((name) => !MODEL_PHOTOS[name]);
  assert.deepEqual(without, [], 'every catalogue model has a photograph of itself');

  const app = await startApp();
  try {
    const cars = app.db.prepare('SELECT COUNT(*) AS n FROM Car').get().n;
    assert.equal(cars, 3046, `the seed writes ${cars} cars`);
    assert.ok(doc.includes('3,046 cars'), 'and the document says the same');
    const available = app.db.prepare("SELECT COUNT(*) AS n FROM Car WHERE Status = 'Available' AND DeletedAt IS NULL").get().n;
    assert.ok(doc.includes(`${available.toLocaleString('en-US')} are available`), `the document should say ${available} are available`);
  } finally {
    await app.close();
  }

  const { REPORTS } = require('../src/reports.js');
  const reports = Object.keys(REPORTS).length;
  assert.equal(reports, 12, `there are ${reports} reports`);
  assert.ok(doc.includes('Twelve reports'), 'and the document says twelve');

  const { ROLES } = require('../src/permissions.js');
  assert.equal(ROLES.length, 4, `there are ${ROLES.length} roles`);
  assert.ok(doc.includes('**Roles.** Four:'), 'and the document says four');
});

test('the documentation states the login lock the code keeps', () => {
  // The "known gaps" paragraph said there is no rate limiting on the login form.
  // There is: five wrong passwords lock that email for fifteen minutes. A gap the
  // code has already closed undersells the project, so the numbers are read from
  // the guard and checked against the sentence.
  const src = fs.readFileSync(`${root}/src/login-guard.js`, 'utf8');
  const max = Number(/const MAX_FAILS = (\d+)/.exec(src)[1]);
  const minutes = Number(/const LOCK_MINUTES = (\d+)/.exec(src)[1]);
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  assert.ok(doc.includes(`${words[max]} wrong passwords`), `the document should say ${words[max]} wrong passwords`);
  assert.ok(doc.includes(`${words[minutes]} minutes`), `and ${words[minutes]} minutes`);
  assert.doesNotMatch(doc, /no rate limiting on the login form/, 'and must not claim the lock does not exist');
});

test('the documentation lists the security headers the app sends', () => {
  // The security bullet claimed "a referrer policy and a content security policy".
  // Neither is sent: src/security-headers.js lists them under NOT_SENT with the
  // reason. A document that claims a protection the app does not have is worse
  // than one that undersells it, so the list and the sentence are checked together.
  const { SENT, NOT_SENT } = require('../src/security-headers.js');
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  const bullet = doc.slice(doc.indexOf('- **Response headers.**'), doc.indexOf('\n', doc.indexOf('- **Response headers.**')));
  for (const [name] of SENT) {
    assert.ok(bullet.includes(name), `the document should name ${name}`);
  }
  for (const [name] of NOT_SENT) {
    assert.ok(bullet.includes(name), `the document should say ${name} is not sent`);
  }
  assert.doesNotMatch(bullet, /a referrer policy and a content security policy/, 'and must not claim them');
});

test('the security table says four roles, and the PDF row says Arabic', () => {
  // Two rows of the same document were written before the manager role and before
  // the Arabic PDF writer existed: "three roles" and "Helvetica text, Latin only".
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  assert.doesNotMatch(doc, /three roles \(/, 'the roles are four, in the table as well as the prose');
  assert.ok(doc.includes('`requireStaff`'), 'the staff guard is named the way the code names it');
  const pdf = fs.readFileSync(`${root}/src/pdf.js`, 'utf8');
  assert.match(pdf, /NotoNaskhArabic/, 'the writer embeds the Arabic font');
  assert.ok(doc.includes('Noto Naskh Arabic'), 'and the document says so');
  assert.doesNotMatch(doc, /Helvetica text, Latin only/, 'the Latin-only claim is gone');
});

test('section 7.2 groups every supporting table, and the heading says how many', () => {
  // The heading said "thirty-four" while the prose above it said fifty-four, and the
  // grouping named only 31 of the 54 tables the schema creates beyond the seven
  // entities. A reader counting rows in that table got a different answer each time.
  const doc = fs.readFileSync(`${root}/docs/AutoHub-Documentation.md`, 'utf8');
  const lines = doc.split('\n');
  const start = lines.findIndex((l) => l.startsWith('### 7.2'));
  assert.ok(start > 0, 'section 7.2 is there');
  const end = lines.findIndex((l, i) => i > start && l.startsWith('### '));
  const block = lines.slice(start, end).join('\n');
  assert.match(lines[start], /fifty-four supporting tables/);

  const schema = fs.readFileSync(`${root}/db/schema.sqlite.sql`, 'utf8');
  const tables = [...schema.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?"?([A-Za-z_]+)/gi)].map((m) => m[1]);
  assert.equal(tables.length, 61, 'the schema creates sixty-one tables');
  const originals = ['Branch', 'Employee', 'Customer', 'Car', 'Sale', 'TestDrive', 'Maintenance'];
  const supporting = tables.filter((t) => !originals.includes(t));
  assert.equal(supporting.length, 54, 'fifty-four of them are supporting');
  const named = new Set([...block.matchAll(/`([A-Z][A-Za-z]+)`/g)].map((m) => m[1]));
  assert.deepEqual(supporting.filter((t) => !named.has(t)), [], 'every supporting table is grouped');
});
