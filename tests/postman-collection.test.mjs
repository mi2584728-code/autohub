import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './helpers.mjs';

/**
 * 366: the Postman collection matches the endpoints the docs promise.
 *
 * A collection is the first thing a reviewer imports, so a path it does not
 * carry is a path they will not try. This reads the endpoint table out of
 * docs/api.md and fails when the collection has no request for one of them, and
 * when the file on disk is not what scripts/postman.mjs would write now.
 */

const collection = () =>
  JSON.parse(fs.readFileSync(path.join(root, 'postman/AutoHub.postman_collection.json'), 'utf8'));

function requests(items, out = []) {
  for (const item of items) {
    if (item.item) requests(item.item, out);
    else if (item.request) {
      const url = item.request.url;
      const raw = typeof url === 'string' ? url : url && url.raw ? url.raw : '';
      out.push({ method: item.request.method, path: String(raw).replace(/\{\{baseUrl\}\}/, '') });
    }
  }
  return out;
}

function documentedPaths() {
  const text = fs.readFileSync(path.join(root, 'docs/api.md'), 'utf8');
  const block = text.slice(text.indexOf('## Endpoints'), text.indexOf('## Examples'));
  return [...block.matchAll(/\| `([A-Z]+)` \| `([^`]+)` \|/g)].map((m) => ({ method: m[1], path: m[2] }));
}

/* A documented path writes :id where the collection has a real one (1) or a
   collection variable ({{newCarId}}); the shape is what has to match. */
const shape = (path) =>
  path
    .split('?')[0]
    .split('/')
    .map((part) => (/^:(\w+)$/.test(part) || /^\{\{\w+\}\}$/.test(part) || /^\d+$/.test(part) ? ':id' : part))
    .join('/');

test('every documented endpoint has a request in the collection', () => {
  const calls = requests(collection().item);
  assert.ok(calls.length >= 15, `the collection carries the requests (found ${calls.length})`);
  const missing = documentedPaths().filter(
    (row) => !calls.some((call) => call.method === row.method && shape(call.path) === shape(row.path)),
  );
  assert.deepEqual(missing, [], `endpoints without a request: ${missing.map((row) => `${row.method} ${row.path}`).join(', ')}`);
});

test('the collection on disk is the one the script writes', () => {
  const before = fs.readFileSync(path.join(root, 'postman/AutoHub.postman_collection.json'), 'utf8');
  execFileSync('node', [path.join(root, 'scripts/postman.mjs')], { cwd: root, stdio: 'ignore', timeout: 60000 });
  const after = fs.readFileSync(path.join(root, 'postman/AutoHub.postman_collection.json'), 'utf8');
  assert.equal(after, before, 'the collection is current: run node scripts/postman.mjs');
});
