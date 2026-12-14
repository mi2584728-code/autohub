#!/usr/bin/env node
/**
 * Writes docs/schema-notes.md from db/schema.sql, so the notes can never drift
 * away from the schema they describe.
 *
 *   node scripts/schema-notes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = ['Branch', 'Employee', 'Customer', 'Car', 'Sale', 'TestDrive', 'Maintenance'];

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const char of text) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

const sql = fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf8');
const tables = [];
const re = /CREATE TABLE (\w+)\s*\(([\s\S]*?)\n\)\s*ENGINE/g;
let match;
while ((match = re.exec(sql))) {
  // Strip -- comments before splitting on commas: a comment can carry a comma
  // ("removed, cleared on restore"), and splitting first turned its tail into a
  // column row called "cleared / on" in the published notes.
  const [, name, rawBody] = match;
  const body = rawBody.replace(/--[^\n]*/g, ' ');
  const table = { name, columns: [], fks: [] };
  for (const raw of splitTopLevel(body)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const fk = /CONSTRAINT \w+ FOREIGN KEY \((\w+)\) REFERENCES (\w+) \((\w+)\)/.exec(line);
    if (fk) {
      table.fks.push({ column: fk[1], to: fk[2] });
      continue;
    }
    if (/^(PRIMARY KEY|UNIQUE|KEY|INDEX|CONSTRAINT|CHECK|FOREIGN)\b/.test(line)) continue;
    const col = /^(\w+)\s+([A-Za-z]+(?:\([^)]*\))?)(.*)$/.exec(line);
    if (!col) continue;
    const flags = [];
    if (/PRIMARY KEY/.test(col[3])) flags.push('PK');
    if (/UNIQUE/.test(col[3])) flags.push('unique');
    if (/NOT NULL/.test(col[3])) flags.push('not null');
    const auto = /AUTO_INCREMENT/.test(col[3]) ? 'auto' : '';
    table.columns.push({ name: col[1], type: col[2], flags: flags.join(', '), auto });
  }
  tables.push(table);
}

const byName = new Map(tables.map((t) => [t.name, t]));
const core = CORE.map((name) => byName.get(name));
const support = tables.filter((t) => !CORE.includes(t.name));

const tableBlock = (table, heading) => {
  const rows = table.columns.map((column) => {
    const role = column.flags.includes('PK')
      ? 'primary key'
      : table.fks.some((fk) => fk.column === column.name)
        ? `foreign key to ${table.fks.find((fk) => fk.column === column.name).to}`
        : column.flags || '';
    return `| \`${column.name}\` | ${column.type} | ${role} |`;
  });
  return [
    `${heading}`,
    '',
    '| Attribute | Type | Role |',
    '| --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
};

const relations = [];
const supportRelations = [];
for (const table of tables) {
  for (const fk of table.fks) {
    const row = `| ${fk.to} | ${table.name} | one to many | \`${table.name}.${fk.column}\` |`;
    if (CORE.includes(table.name) && CORE.includes(fk.to)) relations.push(row);
    else supportRelations.push(row);
  }
}

const doc = `# Auto Hub - schema notes

Companion to the two diagrams in this folder:

* \`er-diagram.svg\` / \`er-diagram.png\` - the seven entities of the assignment diagram.
* \`er-supporting.svg\` / \`er-supporting.png\` - the supporting tables the application needs.
* \`er-diagram.mmd\` - the same model as Mermaid text, for editing in any Mermaid viewer.

Both images and this file are generated from \`db/schema.sql\`, so they cannot drift
away from the schema that is submitted:

\`\`\`bash
node scripts/er-diagram.mjs
node scripts/schema-notes.mjs
\`\`\`

## 1. The seven entities, exactly as drawn

The assignment's database diagram gives seven entities. Their names, primary keys,
foreign keys and attributes are reproduced here without a single addition or rename.

${core.map((table) => tableBlock(table, `### ${table.name}`)).join('\n')}
## 2. The relationships of the diagram

| Parent | Child | Cardinality | Foreign key |
| --- | --- | --- | --- |
${relations.join('\n')}

Read the table as: one row of the parent can be referenced by many rows of the child,
which is what the crow's foot in the diagram marks. Every child holds at most one
parent, because the foreign key column is a single value.

## 3. The supporting tables

The diagram has no place for a staff login, for a purchase that has not been confirmed
yet, or for the workshop state of a service job. Rather than adding columns to the
seven entities, everything extra lives in its own table that references them. The
seven stay byte for byte what the document specifies, and the extra behaviour is
visible as extra tables.

${support.map((table) => tableBlock(table, `### ${table.name}`)).join('\n')}
### How the supporting tables attach

| Parent | Child | Cardinality | Foreign key |
| --- | --- | --- | --- |
${supportRelations.join('\n')}

## 4. Rules the schema enforces

* **One sale per car.** A car with a sale is \`Sold\`, and every screen refuses to sell or
  book it again (the API answers 409). The diagram's \`Sale\` table carries no unique
  constraint, so this rule lives in the workflow rather than in the table; the tests
  cover it.
* **Payment methods and statuses are closed lists.** \`ENUM\` in MySQL and \`CHECK\`
  constraints in SQLite reject any value outside the list.
* **A purchase request is not a sale.** \`PurchaseRequest\` becomes a \`Sale\` only when a
  sales employee confirms it; \`PurchaseRequest.SaleID\` then points at the sale it
  became.
* **The car's status is derived, never typed.** It is recomputed from sales, requests,
  test drives and service jobs after every change (\`src/cars.js\`), so it cannot
  disagree with the records.
* **Money is \`DECIMAL(12,2)\`.** Never a float, so totals do not drift.
* **Deletes are guarded.** A branch with cars, or a car with a sale, cannot be deleted;
  the foreign keys refuse it and the route reports the reason in the interface.

## 5. Normalisation

Every table is in third normal form: each attribute depends on the key, the whole key
and nothing but the key. Two deliberate exceptions, both documented above:

* \`Sale.Amount\` repeats the car's price at the moment of sale. It is not redundant:
  the price of the car can change later, and the contract must keep the number that
  was agreed.
* \`PurchaseRequest.Amount\` does the same for a request that has not been confirmed yet.

## 6. Indexes

Primary keys are indexed by the engine. Foreign keys are indexed explicitly
(\`idx_*\` in \`db/schema.sql\`) because every list screen filters on them: cars by
branch, sales by customer, maintenance by car, and so on.
`;

fs.writeFileSync(path.join(root, 'docs/schema-notes.md'), doc);
fs.mkdirSync(path.join(root, 'public/docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'public/docs/schema-notes.md'), doc);
console.log('wrote docs/schema-notes.md:', tables.length, 'tables,', core.length, 'core,', support.length, 'supporting');
