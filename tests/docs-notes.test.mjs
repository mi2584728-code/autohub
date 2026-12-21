import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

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
