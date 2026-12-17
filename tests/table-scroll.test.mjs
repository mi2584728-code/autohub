import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodePath from 'node:path';
import { root } from './helpers.mjs';

/**
 * 394: no table scrolls the page sideways on a phone.
 *
 * A wide table cannot be made narrow without losing columns, so the page must
 * never be the thing that scrolls: every data table sits in .table-wrap, which
 * takes the sideways scroll itself. The printed documents are the exception -
 * a contract is laid out for paper and is not read on a phone - and they say so
 * by using .doc-table.
 */

function sourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(nodePath.join(root, dir), { withFileTypes: true })) {
    const next = nodePath.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(next, out);
    else if (entry.name.endsWith('.js')) out.push(next);
  }
  return out;
}

test('every table in the app sits inside a wrapper that takes the scroll', () => {
  const naked = [];
  let seen = 0;
  for (const file of sourceFiles('src')) {
    const text = fs.readFileSync(nodePath.join(root, file), 'utf8');
    for (const match of text.matchAll(/<table[^>]*>/g)) {
      seen += 1;
      const before = text.slice(Math.max(0, match.index - 240), match.index);
      const printed = /class="[^"]*(doc-table|print-table|sheet-parts-table)/.test(match[0]);
      if (!printed && !before.includes('table-wrap')) naked.push(`${file}: ${match[0]}`);
    }
  }
  assert.ok(seen > 20, `found ${seen} tables to check`);
  assert.deepEqual(naked, [], `these tables would push the page sideways instead of scrolling inside their box:\n${naked.join('\n')}`);
});

test('the wrapper is the thing that scrolls, and the page never does', () => {
  assert.match(css(), /\.table-wrap \{ overflow-x: auto; margin: 0 -6px; \}/, 'the wrapper scrolls sideways');
  assert.match(css(), /html, body \{ overflow-x: clip; \}/, 'and the page itself cannot');
});

function css() {
  return fs.readFileSync(nodePath.join(root, 'public', 'styles.css'), 'utf8');
}
