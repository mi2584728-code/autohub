#!/usr/bin/env node
/**
 * Draws the ER diagrams from db/schema.sql.
 *
 *   node scripts/er-diagram.mjs
 *
 * Writes:
 *   docs/er-diagram.svg     the seven entities of the assignment diagram
 *   docs/er-supporting.svg  the supporting tables and how they hang off the seven
 *   docs/er-diagram.mmd     the same model as Mermaid text, for editing
 *
 * No dependencies: the schema is parsed, laid out in layers and written as SVG.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = ['Branch', 'Employee', 'Customer', 'Car', 'Sale', 'TestDrive', 'Maintenance'];

/* ------------------------------------------------------------------ parsing */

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

function parseSchema(file) {
  const sql = fs.readFileSync(file, 'utf8');
  const tables = [];
  const re = /CREATE TABLE (\w+)\s*\(([\s\S]*?)\n\)\s*ENGINE/g;
  let match;
  while ((match = re.exec(sql))) {
    // Strip -- comments before splitting on commas: a comment can carry a comma
    // ("removed, cleared on restore"), and splitting first turned its tail into a
    // column called "on cleared" on the published diagram.
    const [, name, rawBody] = match;
    const body = rawBody.replace(/--[^\n]*/g, ' ');
    const table = { name, columns: [], fks: [] };
    for (const raw of splitTopLevel(body)) {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!line) continue;
      const fk = /CONSTRAINT \w+ FOREIGN KEY \((\w+)\) REFERENCES (\w+) \((\w+)\)/.exec(line);
      if (fk) {
        table.fks.push({ column: fk[1], to: fk[2], toColumn: fk[3] });
        continue;
      }
      if (/^(PRIMARY KEY|UNIQUE|KEY|INDEX|CONSTRAINT|CHECK|FOREIGN)\b/.test(line)) continue;
      const col = /^(\w+)\s+([A-Za-z]+(?:\([^)]*\))?)(.*)$/.exec(line);
      if (!col) continue;
      table.columns.push({
        name: col[1],
        type: col[2].replace(/^ENUM.*$/, 'ENUM'),
        pk: /PRIMARY KEY/.test(col[3]),
        notNull: /NOT NULL/.test(col[3]),
        unique: /UNIQUE/.test(col[3]),
      });
    }
    tables.push(table);
  }
  return tables;
}

/* ------------------------------------------------------------------- layout */

const BOX_W = 236;
const HEAD_H = 30;
const ROW_H = 17;
const GAP_X = 58;
const GAP_Y = 92;
const PAD = 34;

const boxHeight = (table) => HEAD_H + table.columns.length * ROW_H + 8;

function layerOf(tables, byName, name, seen = new Set()) {
  const table = byName.get(name);
  if (!table) return 0;
  if (seen.has(name)) return 0;
  seen.add(name);
  let layer = 0;
  for (const fk of table.fks) {
    if (fk.to === name) continue;
    layer = Math.max(layer, layerOf(tables, byName, fk.to, seen) + 1);
  }
  return layer;
}

function layout(tables) {
  const byName = new Map(tables.map((t) => [t.name, t]));
  const layers = new Map();
  for (const table of tables) {
    const index = layerOf(tables, byName, table.name);
    if (!layers.has(index)) layers.set(index, []);
    layers.get(index).push(table);
  }
  // Keep the assignment's own order inside a layer, then the rest alphabetically.
  const rank = (name) => {
    const at = CORE.indexOf(name);
    return at === -1 ? 100 : at;
  };
  const boxes = new Map();
  let y = PAD + 52;
  for (const index of [...layers.keys()].sort((a, b) => a - b)) {
    const row = layers.get(index).sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
    const rowWidth = row.length * BOX_W + (row.length - 1) * GAP_X;
    let x = PAD;
    let tallest = 0;
    for (const table of row) {
      boxes.set(table.name, { table, x, y, w: BOX_W, h: boxHeight(table) });
      tallest = Math.max(tallest, boxHeight(table));
      x += BOX_W + GAP_X;
    }
    void rowWidth;
    y += tallest + GAP_Y;
  }
  const width = Math.max(...[...boxes.values()].map((b) => b.x + b.w)) + PAD;
  const height = Math.max(...[...boxes.values()].map((b) => b.y + b.h)) + PAD - 52;
  return { boxes, width, height };
}

/* -------------------------------------------------------------------- SVG */

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function crowFoot(x, y, direction, many) {
  // direction: 'up' means the line arrives from above the box.
  const size = 7;
  const spread = many ? size : 0;
  const lines = [];
  const tip = direction === 'up' ? `M ${x} ${y} l 0 ${-size}` : `M ${x} ${y} l 0 ${size}`;
  const base = direction === 'up' ? y - size : y + size;
  if (many) {
    lines.push(`M ${x} ${base} l ${-spread} ${direction === 'up' ? size : -size}`);
    lines.push(`M ${x} ${base} l ${spread} ${direction === 'up' ? size : -size}`);
  } else {
    lines.push(`M ${x - 6} ${base} l 12 0`);
  }
  return `<path d="${tip}" stroke="#475569" stroke-width="1.4" fill="none"/>${lines
    .map((d) => `<path d="${d}" stroke="#475569" stroke-width="1.4" fill="none"/>`)
    .join('')}`;
}

function render(tables, { title, subtitle, file, showOnly }) {
  const subset = tables.filter((t) => showOnly.includes(t.name));
  const { boxes, width, height } = layout(subset);
  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height + 62}" width="${width}" height="${height + 62}" font-family="Segoe UI, Helvetica, Arial, sans-serif">`,
  );
  parts.push('<defs><marker id="dot" markerWidth="4" markerHeight="4" refX="2" refY="2"><circle cx="2" cy="2" r="1.6" fill="#475569"/></marker></defs>');
  parts.push(`<rect width="100%" height="100%" fill="#ffffff"/>`);
  parts.push(`<text x="${PAD}" y="30" font-size="19" font-weight="600" fill="#0f172a">${esc(title)}</text>`);
  parts.push(`<text x="${PAD}" y="50" font-size="12" fill="#64748b">${esc(subtitle)}</text>`);

  // Relationships first, so the boxes cover the lines that pass behind them.
  const edges = [];
  for (const table of subset) {
    for (const fk of table.fks) {
      const from = boxes.get(table.name);
      const to = boxes.get(fk.to);
      if (from && to) edges.push({ from, to, column: fk.column });
    }
  }
  // Spread the ends along each box edge so several relationships do not share one point.
  const spread = (list, key) => {
    const groups = new Map();
    for (const edge of list) {
      const box = edge[key];
      if (!groups.has(box)) groups.set(box, []);
      groups.get(box).push(edge);
    }
    for (const group of groups.values()) {
      group.sort((a, b) => (key === 'from' ? a.to.x - b.to.x : a.from.x - b.from.x));
      group.forEach((edge, index) => {
        const box = edge[key];
        edge[`${key}X`] = group.length === 1
          ? box.x + box.w / 2
          : box.x + 46 + (index * (box.w - 92)) / (group.length - 1);
      });
    }
  };
  spread(edges, 'from');
  spread(edges, 'to');
  for (const edge of edges) {
    const y1 = edge.from.y;
    const y2 = edge.to.y + edge.to.h;
    const x1 = edge.fromX;
    const x2 = edge.toX;
    const bend = Math.max(30, Math.abs(y1 - y2) / 3);
    parts.push(
      `<path d="M ${x1} ${y1} C ${x1} ${y1 - bend}, ${x2} ${y2 + bend}, ${x2} ${y2}" fill="none" stroke="#94a3b8" stroke-width="1.3"/>`,
    );
    parts.push(crowFoot(x1, y1, 'up', true));
    parts.push(crowFoot(x2, y2, 'down', false));
  }

  for (const box of boxes.values()) {
    const { table } = box;
    const isCore = CORE.includes(table.name);
    parts.push(`<g><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="9" fill="#ffffff" stroke="${isCore ? '#1d4ed8' : '#94a3b8'}" stroke-width="${isCore ? 1.8 : 1.2}"/>`);
    parts.push(`<path d="M ${box.x} ${box.y + HEAD_H} h ${box.w}" stroke="${isCore ? '#1d4ed8' : '#cbd5e1'}" stroke-width="1"/>`);
    parts.push(
      `<text x="${box.x + 12}" y="${box.y + 20}" font-size="13" font-weight="600" fill="${isCore ? '#1e3a8a' : '#334155'}">${esc(table.name)}</text>`,
    );
    if (!isCore) parts.push(`<text x="${box.x + box.w - 12}" y="${box.y + 20}" font-size="9" fill="#94a3b8" text-anchor="end">supporting</text>`);
    table.columns.forEach((column, index) => {
      const rowY = box.y + HEAD_H + 12 + index * ROW_H;
      const mark = column.pk ? 'PK' : table.fks.some((fk) => fk.column === column.name) ? 'FK' : '';
      if (mark) {
        parts.push(
          `<text x="${box.x + 10}" y="${rowY}" font-size="8.5" font-weight="700" fill="${mark === 'PK' ? '#b45309' : '#0e7490'}">${mark}</text>`,
        );
      }
      parts.push(`<text x="${box.x + 32}" y="${rowY}" font-size="11" fill="#0f172a">${esc(column.name)}</text>`);
      parts.push(
        `<text x="${box.x + box.w - 10}" y="${rowY}" font-size="10" fill="#64748b" text-anchor="end">${esc(column.type.toLowerCase())}${column.notNull ? '' : ''}</text>`,
      );
    });
    parts.push('</g>');
  }

  parts.push(
    `<text x="${PAD}" y="${height + 40}" font-size="10.5" fill="#64748b">One line to many: the crow's foot marks the table that holds the foreign key. Blue boxes are the seven entities of the assignment diagram.</text>`,
  );
  parts.push('</svg>');
  const svg = parts.join('\n');
  fs.writeFileSync(path.join(root, file), svg);
  fs.mkdirSync(path.join(root, 'public/docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'public/docs', path.basename(file)), svg);
  return { file, width, height: height + 62 };
}


/* ------------------------------------------------ tree layout (supporting) */

function renderTree(tables, { title, subtitle, file }) {
  const byName = new Map(tables.map((t) => [t.name, t]));
  const children = new Map();
  const parentOf = new Map();
  for (const table of tables) {
    if (CORE.includes(table.name)) continue;
    const fk = table.fks.find((f) => byName.has(f.to)) || null;
    if (!fk) continue;
    parentOf.set(table.name, fk.to);
    if (!children.has(fk.to)) children.set(fk.to, []);
    children.get(fk.to).push(table.name);
  }
  for (const list of children.values()) list.sort();

  const COL_W = 236;
  const COL_GAP = 96;
  const ROW_GAP = 30;
  const nodes = new Map();
  let cursor = PAD + 52;
  const xOf = (depth) => PAD + depth * (COL_W + COL_GAP);

  const place = (name, depth) => {
    const table = byName.get(name);
    const h = boxHeight(table);
    nodes.set(name, { table, x: xOf(depth), y: cursor, w: COL_W, h });
    cursor += h + ROW_GAP;
    const kids = children.get(name) || [];
    const start = nodes.get(name).y;
    kids.forEach((kid, index) => {
      if (index === 0) cursor = Math.max(cursor, start);
      place(kid, depth + 1);
    });
  };
  for (const name of CORE) place(name, 0);
  // Tables with no foreign key at all are roots of their own little tree.
  for (const table of tables) {
    if (!nodes.has(table.name)) place(table.name, 0);
  }

  const width = Math.max(...[...nodes.values()].map((n) => n.x + n.w)) + PAD;
  const height = Math.max(...[...nodes.values()].map((n) => n.y + n.h)) + PAD;
  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height + 40}" width="${width}" height="${height + 40}" font-family="Segoe UI, Helvetica, Arial, sans-serif">`,
  );
  parts.push('<rect width="100%" height="100%" fill="#ffffff"/>');
  parts.push(`<text x="${PAD}" y="30" font-size="19" font-weight="600" fill="#0f172a">${esc(title)}</text>`);
  parts.push(`<text x="${PAD}" y="50" font-size="12" fill="#64748b">${esc(subtitle)}</text>`);

  // One elbow per relationship, from the parent's right edge to the child's left edge.
  // The links between the seven entities are in er-diagram.svg, so only the
  // relationships that involve a supporting table are drawn here.
  const corridor = new Map();
  for (const table of tables) {
    if (CORE.includes(table.name)) continue;
    const child = nodes.get(table.name);
    for (const fk of table.fks) {
      const parent = nodes.get(fk.to);
      if (!child || !parent) continue;
      const x1 = parent.x + parent.w;
      const y1 = parent.y + parent.h / 2;
      const x2 = child.x;
      const y2 = child.y + child.h / 2;
      if (!corridor.has(fk.to)) corridor.set(fk.to, x1 + 20 + corridor.size * 7);
      const midX = corridor.get(fk.to);
      parts.push(
        `<path d="M ${x1} ${y1} H ${midX} V ${y2} H ${x2}" fill="none" stroke="#94a3b8" stroke-width="1.3"/>`,
      );
      parts.push(`<path d="M ${x1} ${y1 - 6} v 12" stroke="#475569" stroke-width="1.4"/>`);
      parts.push(
        `<path d="M ${x2} ${y2} l -8 -7 M ${x2} ${y2} l -8 7 M ${x2} ${y2} l -8 0" stroke="#475569" stroke-width="1.4" fill="none"/>`,
      );
    }
  }

  for (const node of nodes.values()) {
    const { table } = node;
    const isCore = CORE.includes(table.name);
    parts.push(
      `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="9" fill="#ffffff" stroke="${isCore ? '#1d4ed8' : '#94a3b8'}" stroke-width="${isCore ? 1.8 : 1.2}"/>`,
    );
    parts.push(`<path d="M ${node.x} ${node.y + HEAD_H} h ${node.w}" stroke="${isCore ? '#1d4ed8' : '#cbd5e1'}" stroke-width="1"/>`);
    parts.push(
      `<text x="${node.x + 12}" y="${node.y + 20}" font-size="13" font-weight="600" fill="${isCore ? '#1e3a8a' : '#334155'}">${esc(table.name)}</text>`,
    );
    if (!isCore) {
      parts.push(`<text x="${node.x + node.w - 12}" y="${node.y + 20}" font-size="9" fill="#94a3b8" text-anchor="end">supporting</text>`);
    }
    table.columns.forEach((column, index) => {
      const rowY = node.y + HEAD_H + 12 + index * ROW_H;
      const mark = column.pk ? 'PK' : table.fks.some((fk) => fk.column === column.name) ? 'FK' : '';
      if (mark) {
        parts.push(
          `<text x="${node.x + 10}" y="${rowY}" font-size="8.5" font-weight="700" fill="${mark === 'PK' ? '#b45309' : '#0e7490'}">${mark}</text>`,
        );
      }
      parts.push(`<text x="${node.x + 32}" y="${rowY}" font-size="11" fill="#0f172a">${esc(column.name)}</text>`);
      parts.push(
        `<text x="${node.x + node.w - 10}" y="${rowY}" font-size="10" fill="#64748b" text-anchor="end">${esc(column.type.toLowerCase())}</text>`,
      );
    });
  }
  parts.push('</svg>');
  fs.writeFileSync(path.join(root, file), parts.join('\n'));
  fs.mkdirSync(path.join(root, 'public/docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'public/docs', path.basename(file)), parts.join('\n'));
  return { file, width, height: height + 40, count: nodes.size };
}

/* ----------------------------------------------------------------- mermaid */

function mermaid(tables, names) {
  const lines = ['erDiagram'];
  for (const table of tables.filter((t) => names.includes(t.name))) {
    lines.push(`  ${table.name} {`);
    for (const column of table.columns) {
      const type = column.type.replace(/[(),]/g, '').replace(/ENUM.*/i, 'enum').toLowerCase() || 'text';
      lines.push(`    ${type} ${column.name}${column.pk ? ' PK' : ''}${table.fks.some((fk) => fk.column === column.name) ? ' FK' : ''}`);
    }
    lines.push('  }');
  }
  for (const table of tables.filter((t) => names.includes(t.name))) {
    for (const fk of table.fks) {
      if (!names.includes(fk.to)) continue;
      lines.push(`  ${fk.to} ||--o{ ${table.name} : "${fk.column}"`);
    }
  }
  return `${lines.join('\n')}\n`;
}

/* -------------------------------------------------------------------- main */

const tables = parseSchema(path.join(root, 'db/schema.sql'));
const all = tables.map((t) => t.name);
const support = all.filter((name) => !CORE.includes(name));

const core = render(tables, {
  title: 'Auto Hub - the seven entities of the assignment diagram',
  subtitle: 'Branch, Employee, Customer, Car, Sale, TestDrive, Maintenance, exactly as drawn in Assignment 2.',
  file: 'docs/er-diagram.svg',
  showOnly: CORE,
});
const extra = renderTree(tables, {
  title: 'Auto Hub - the supporting tables',
  subtitle: 'Everything the application needs beyond the diagram. The seven entities are untouched; each supporting table hangs off the table it references.',
  file: 'docs/er-supporting.svg',
});
fs.writeFileSync(path.join(root, 'docs/er-diagram.mmd'), mermaid(tables, all));
console.log('wrote', core.file, `${core.width}x${core.height}`, 'and', extra.file, `${extra.width}x${extra.height}`, `(${extra.count} tables)`, 'plus docs/er-diagram.mmd');
console.log('tables:', all.length, '| core:', CORE.length, '| supporting:', support.length);
