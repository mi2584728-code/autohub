#!/usr/bin/env node
/**
 * 340: a lint pass with no unused variables, and no extra package to install.
 *
 *   node scripts/lint.mjs
 *
 * Two things the interpreter will not tell you on its own: a file that does not
 * parse (node --check does that), and a name imported at the top of a file and
 * never used again, which is how a require survives a refactor that removed its
 * only caller. Anything found is printed as file:line and the script exits 1, so
 * tests/lint.test.mjs can hold the count at zero.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', 'node_modules', 'data', 'docs']);
const problems = [];

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(js|mjs|cjs)$/.test(entry.name)) yield full;
  }
}

for (const file of walk(root)) {
  const rel = path.relative(root, file);
  try {
    execFileSync('node', ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    problems.push(`${rel}: does not parse - ${String(error.stderr || '').split('\n')[0]}`);
    continue;
  }

  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    const plain = /^\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*require\(/.exec(line);
    const destructured = /^\s*const\s*\{([^}]+)\}\s*=\s*require\(/.exec(line);
    const names = [];
    if (plain) names.push(plain[1]);
    if (destructured) {
      for (const part of destructured[1].split(',')) {
        const name = part.split(':').pop().trim().replace(/=.*$/, '').trim();
        if (name) names.push(name);
      }
    }
    for (const name of names) {
      const rest = lines.filter((_, i) => i !== index).join('\n');
      const used = new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`).test(rest);
      if (!used) problems.push(`${rel}:${index + 1}: ${name} is imported and never used`);
    }
  });
}

if (problems.length) {
  for (const problem of problems) console.error(problem);
  console.error(`\n${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log('No unused imports and every file parses.');
