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
