import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * Idea 80: an English and an Arabic run guide, kept in step.
 *
 * Two guides drift the moment one of them is edited alone, and the person who
 * finds out is the one who cannot read the other language. These tests compare
 * the two files on the things that must match: the numbered steps, the demo
 * accounts, and the numbers that describe the demo data.
 */

const arabic = fs.readFileSync(nodePath.join(root, 'docs', 'run-guide-ar.md'), 'utf8');
const english = fs.readFileSync(nodePath.join(root, 'docs', 'run-guide-en.md'), 'utf8');

function numbered(text) {
  return [...text.matchAll(/^## (\d+)\. /gm)].map((match) => Number(match[1]));
}

test('both guides walk through the same numbered steps', () => {
  const a = numbered(arabic);
  const e = numbered(english);
  assert.ok(a.length >= 10, `the Arabic guide has only ${a.length} numbered steps`);
  assert.deepEqual(e, a, 'the two guides do not have the same numbered steps');
});

test('both guides sign the reader in with the same accounts', () => {
  for (const account of ['admin@autohub.eg', 'karim@autohub.eg', 'customer@autohub.eg']) {
    assert.ok(arabic.includes(account), `the Arabic guide does not mention ${account}`);
    assert.ok(english.includes(account), `the English guide does not mention ${account}`);
  }
});

test('both guides state the same size of demo data', () => {
  for (const number of ['3,046', '696', '93']) {
    assert.ok(arabic.includes(number), `the Arabic guide does not state ${number}`);
    assert.ok(english.includes(number), `the English guide does not state ${number}`);
  }
});

test('both guides carry the same extra sections', () => {
  const a = (arabic.match(/^## /gm) || []).length;
  const e = (english.match(/^## /gm) || []).length;
  assert.equal(e, a, `the Arabic guide has ${a} sections and the English one ${e}`);
});

test('the README links both guides', () => {
  const readme = fs.readFileSync(nodePath.join(root, 'README.md'), 'utf8');
  assert.match(readme, /run-guide-ar\.md/, 'the README does not link the Arabic guide');
  assert.match(readme, /run-guide-en\.md/, 'the README does not link the English guide');
});
