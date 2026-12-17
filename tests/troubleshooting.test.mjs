import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { root } from './helpers.mjs';

/**
 * 373 and 374: the failures a person actually meets, and the cold start.
 *
 * A troubleshooting section is only useful if it names the messages the app
 * really prints, so this checks the README against the strings in the code: the
 * SQLite message, the upload message, the config guard, the cold-start banner.
 */
test('the troubleshooting section names the messages the app prints', () => {
  const readme = fs.readFileSync(`${root}/README.md`, 'utf8');
  const start = readme.indexOf('## When something goes wrong');
  assert.ok(start > 0, 'there is a troubleshooting section');
  const block = readme.slice(start, readme.indexOf('## ', start + 4));

  const db = fs.readFileSync(`${root}/src/db.js`, 'utf8');
  assert.ok(block.includes('Auto Hub needs SQLite support'), 'the SQLite message is quoted as it is printed');
  assert.ok(db.includes('Auto Hub needs SQLite support'), 'and the code prints it');

  const app = fs.readFileSync(`${root}/src/app.js`, 'utf8');
  assert.ok(block.includes('That upload is too large'), 'the upload message is quoted');
  assert.ok(app.includes('That upload is too large'), 'and the code prints it');

  assert.match(block, /EADDRINUSE/, 'the port clash is named');
  assert.match(block, /--restore latest/, 'and the restore command');
  assert.match(block, /cold start/i, 'with the free host cold start explained');
});

test('the app really says the server just woke up', () => {
  const ui = fs.readFileSync(`${root}/src/ui.js`, 'utf8');
  assert.match(ui, /cold-start/, 'the cold-start banner exists');
  assert.match(ui, /The server just woke up/, 'and says so in words');
});
