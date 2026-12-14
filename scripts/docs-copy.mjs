#!/usr/bin/env node
/**
 * Copies the generated documents into public/docs, so the running app can serve
 * them (the schema page, the API page and the download links).
 *
 *   node scripts/docs-copy.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'public/docs');
fs.mkdirSync(target, { recursive: true });

const files = [
  ['docs/api.md', 'api.md'],
  ['docs/schema-notes.md', 'schema-notes.md'],
  ['docs/index-review.md', 'index-review.md'],
  ['docs/er-diagram.svg', 'er-diagram.svg'],
  ['docs/er-supporting.svg', 'er-supporting.svg'],
  ['postman/AutoHub.postman_collection.json', 'AutoHub.postman_collection.json'],
];

for (const [from, to] of files) {
  const source = path.join(root, from);
  if (!fs.existsSync(source)) {
    console.log('missing (run the generator first):', from);
    continue;
  }
  fs.copyFileSync(source, path.join(target, to));
  console.log('public/docs/' + to);
}
