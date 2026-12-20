'use strict';
/**
 * Arabic text for the PDF writer.
 *
 * A PDF has no text layout: it is told which glyph to draw, in which order.
 * So this file does the two things a layout engine would do for us:
 *
 *   - shaping: pick the right form of each letter. Arabic letters change shape
 *     with their neighbours, and the forms live in the Unicode presentation
 *     forms block (U+FE70-U+FEFC), which Noto Naskh Arabic covers. That is why
 *     no OpenType shaping engine is needed here.
 *   - bidi: put the pieces in visual order. A line that mixes Arabic with
 *     Latin or digits is laid out right to left as a whole, while the Latin
 *     and digit pieces keep their own left-to-right order.
 *
 * It also reads the font file: the glyph id for a character comes from the
 * font's cmap table, and the width of a glyph from hmtx, so right-aligned
 * numbers stay right-aligned.
 */
const fs = require('node:fs');
const path = require('node:path');
const { FORMS, LIGATURES, JOINING } = require('./arabic-forms');

const DEFAULT_FONT = path.join(__dirname, 'vendor', 'NotoNaskhArabic.ttf');

/* ---------------------------------------------------------------------------
 * Reading the font
 * ------------------------------------------------------------------------- */

function readTables(buf) {
  const count = buf.readUInt16BE(4);
  const tables = {};
  for (let i = 0; i < count; i += 1) {
    const at = 12 + i * 16;
    const tag = buf.toString('ascii', at, at + 4);
    tables[tag] = { offset: buf.readUInt32BE(at + 8), length: buf.readUInt32BE(at + 12) };
  }
  return tables;
}

/** Every (format 4 or 12) cmap subtable, so a lookup can try each in turn. */
function cmapSubtables(buf, tables) {
  const base = tables.cmap.offset;
  const count = buf.readUInt16BE(base + 2);
  const found = [];
  for (let i = 0; i < count; i += 1) {
    const record = base + 4 + i * 8;
    const platform = buf.readUInt16BE(record);
    const encoding = buf.readUInt16BE(record + 2);
    const offset = base + buf.readUInt32BE(record + 4);
    const format = buf.readUInt16BE(offset);
    if (format !== 4 && format !== 12) continue;
    if (platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10))) {
      found.push({ format, offset });
    }
  }
  // Format 12 covers the whole range, so try it first.
  return found.sort((a, b) => b.format - a.format);
}

function lookupCmap(buf, subtable, cp) {
  const { format, offset } = subtable;
  if (format === 12) {
    const groups = buf.readUInt32BE(offset + 12);
    for (let i = 0; i < groups; i += 1) {
      const at = offset + 16 + i * 12;
      const start = buf.readUInt32BE(at);
      const end = buf.readUInt32BE(at + 4);
      if (cp < start || cp > end) continue;
      return buf.readUInt32BE(at + 8) + (cp - start);
    }
    return 0;
  }
  const segCountX2 = buf.readUInt16BE(offset + 6);
  const ends = offset + 14;
  const starts = ends + segCountX2 + 2;
  const deltas = starts + segCountX2;
  const ranges = deltas + segCountX2;
  for (let i = 0; i < segCountX2 / 2; i += 1) {
    const end = buf.readUInt16BE(ends + i * 2);
    if (cp > end) continue;
    const start = buf.readUInt16BE(starts + i * 2);
    if (cp < start) return 0;
    const delta = buf.readInt16BE(deltas + i * 2);
    const rangeOffset = buf.readUInt16BE(ranges + i * 2);
    if (rangeOffset === 0) return (cp + delta) & 0xffff;
    const at = ranges + i * 2 + rangeOffset + (cp - start) * 2;
    if (at + 1 >= buf.length) return 0;
    const glyph = buf.readUInt16BE(at);
    return glyph ? (glyph + delta) & 0xffff : 0;
  }
  return 0;
}

/**
 * Load the Arabic font once and answer the two questions the writer asks:
 * which glyph draws this character, and how wide is that glyph.
 */
function loadFont(file = DEFAULT_FONT) {
  const buf = fs.readFileSync(file);
  const tables = readTables(buf);
  const head = tables.head.offset;
  const hhea = tables.hhea.offset;
  const maxp = tables.maxp.offset;
  const hmtx = tables.hmtx.offset;

  const unitsPerEm = buf.readUInt16BE(head + 18);
  const ascent = buf.readInt16BE(hhea + 4);
  const descent = buf.readInt16BE(hhea + 6);
  const numberOfHMetrics = buf.readUInt16BE(hhea + 34);
  const numGlyphs = buf.readUInt16BE(maxp + 4);
  const bbox = [
    buf.readInt16BE(head + 36),
    buf.readInt16BE(head + 38),
    buf.readInt16BE(head + 40),
    buf.readInt16BE(head + 42),
  ];
  const subtables = cmapSubtables(buf, tables);
  const widths = new Map();
  for (let gid = 0; gid < numGlyphs; gid += 1) {
    const at = hmtx + Math.min(gid, numberOfHMetrics - 1) * 4;
    widths.set(gid, buf.readUInt16BE(at));
  }
  const cache = new Map();
  const glyphFor = (cp) => {
    if (cache.has(cp)) return cache.get(cp);
    let gid = 0;
    for (const subtable of subtables) {
      gid = lookupCmap(buf, subtable, cp);
      if (gid) break;
    }
    cache.set(cp, gid);
    return gid;
  };
  return {
    file,
    buffer: buf,
    unitsPerEm,
    ascent,
    descent,
    bbox,
    numGlyphs,
    glyphFor,
    widthFor: (gid) => widths.get(gid) || 0,
  };
}

/* ---------------------------------------------------------------------------
 * Shaping and bidi
 * ------------------------------------------------------------------------- */

const isArabicLetter = (cp) => Boolean(FORMS[cp]);
const isArabicChar = (cp) =>
  (cp >= 0x0600 && cp <= 0x06ff) ||
  (cp >= 0x0750 && cp <= 0x077f) ||
  (cp >= 0x08a0 && cp <= 0x08ff) ||
  (cp >= 0xfb50 && cp <= 0xfdff) ||
  (cp >= 0xfe70 && cp <= 0xfeff);
/* Arabic-Indic digits are digits: they are written left to right, like Latin
   ones. Classified as Arabic they were reversed with the run they sat in, so
   41 El Nasr Street printed as ١٤ and the tax law's ٢٠١٦ printed as ٦١٠٢ on
   every Arabic document. */
/* Punctuation that ends a sentence: in a right-to-left line it belongs on the
   left of a number, not on its right. */
const CLOSERS = new Set([0x2e, 0x2c, 0x3b, 0x3a, 0x21, 0x3f, 0x60c, 0x61b, 0x61f]);

const isDigit = (cp) =>
  (cp >= 0x30 && cp <= 0x39) || (cp >= 0x660 && cp <= 0x669) || (cp >= 0x6f0 && cp <= 0x6f9);
const isLatin = (cp) =>
  (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a) || (cp >= 0xc0 && cp <= 0x24f);

const joinType = (cp) => JOINING[cp] || 'U';

/** Choose the form of every letter in one Arabic run, in logical order. */
function shapeLogical(cps) {
  const out = [];
  for (let i = 0; i < cps.length; i += 1) {
    const cp = cps[i];
    if (!isArabicLetter(cp)) {
      out.push({ cp, code: cp });
      continue;
    }
    // Lam followed by an alef is written as a single glyph.
    const ligature = cp === 0x0644 ? LIGATURES[cps[i + 1]] : null;
    if (ligature) {
      const previous = i > 0 ? joinType(cps[i - 1]) : 'U';
      const joinsBefore = previous === 'D' || previous === 'L' || previous === 'C';
      out.push({ cp, code: joinsBefore ? ligature.final : ligature.isolated });
      i += 1;
      continue;
    }
    const previous = i > 0 ? joinType(cps[i - 1]) : 'U';
    const next = i + 1 < cps.length ? joinType(cps[i + 1]) : 'U';
    const mine = joinType(cp);
    const joinsBefore = (previous === 'D' || previous === 'L' || previous === 'C') && (mine === 'D' || mine === 'R' || mine === 'C');
    const joinsAfter = (mine === 'D' || mine === 'L' || mine === 'C') && (next === 'D' || next === 'R' || next === 'C');
    const form = joinsBefore && joinsAfter ? 'medial' : joinsBefore ? 'final' : joinsAfter ? 'initial' : 'isolated';
    const forms = FORMS[cp];
    out.push({ cp, code: forms[form] || forms.isolated || cp });
  }
  return out;
}

/**
 * Split a line into runs: Arabic (right to left) and Latin or digits (left to
 * right). Spaces and punctuation stay with the run they follow, so a number
 * keeps its commas and its thousand separators together, and a sign in front
 * of a number travels with the number instead of jumping to the other end.
 */
function runsOf(text) {
  const cps = Array.from(text, (ch) => ch.codePointAt(0));
  const kindOf = (cp, index) => {
    // Digits first: ٠-٩ live inside the Arabic block, so an Arabic test ahead of
    // this one swallowed them and the whole number came out backwards.
    if (isDigit(cp)) return 'ltr';
    if (isArabicChar(cp)) return 'rtl';
    if (isLatin(cp)) return 'ltr';
    if ((cp === 0x2b || cp === 0x2d) && isDigit(cps[index + 1])) return 'ltr';
    return 'neutral';
  };

  const runs = [];
  for (let i = 0; i < cps.length; i += 1) {
    const kind = kindOf(cps[i], i);
    const last = runs[runs.length - 1];
    if (!last) {
      runs.push({ kind: kind === 'neutral' ? 'ltr' : kind, cps: [cps[i]] });
      continue;
    }
    if (kind === 'neutral') {
      last.cps.push(cps[i]);
      continue;
    }
    if (last.kind === kind) {
      last.cps.push(cps[i]);
      continue;
    }
    if (last.kind === 'neutral') {
      last.kind = kind;
      last.cps.push(cps[i]);
      continue;
    }
    runs.push({ kind, cps: [cps[i]] });
  }
  return runs;
}

/** Does this string need the Arabic font at all? */
function hasArabic(text) {
  return Array.from(String(text)).some((ch) => isArabicChar(ch.codePointAt(0)));
}

/**
 * The glyphs to draw, in the order to draw them, for one line of text.
 * Latin and digits keep their own order; an Arabic run is reversed, because
 * the line reads right to left.
 */
function shapeLine(text) {
  const str = String(text);
  if (!hasArabic(str)) return { glyphs: [], rtl: false };

  const runs = runsOf(str);
  /* The line reads right to left because it contains Arabic - that is the only
     way into this function. It must not be decided by the first run that is not
     neutral: a line that opens with a number ("٤١ شارع النصر") would then be
     laid out left to right, and the number would jump to the wrong end. */
  const rtl = true;

  const shapedRuns = runs.map((run) =>
    run.kind === 'rtl'
      ? { kind: 'rtl', pieces: shapeLogical(run.cps) }
      : { kind: 'ltr', pieces: run.cps.map((cp) => ({ cp, code: cp })) },
  );
  const ordered = rtl ? shapedRuns.slice().reverse() : shapedRuns;

  const glyphs = [];
  for (const run of ordered) {
    let pieces;
    if (run.kind === 'rtl') {
      pieces = run.pieces.slice().reverse();
    } else if (rtl) {
      // In a right-to-left line the space that followed a number sits on its
      // left, so it is drawn before the digits rather than after them. So does
      // the full stop that ends the sentence: "… لسنة ٢٠١٦." put the dot on the
      // wrong side of the year until it was treated the same way.
      const trailing = [];
      pieces = run.pieces.slice();
      while (pieces.length && (pieces[pieces.length - 1].cp === 0x20 || CLOSERS.has(pieces[pieces.length - 1].cp))) {
        trailing.push(pieces.pop());
      }
      pieces = trailing.concat(pieces);
    } else {
      pieces = run.pieces;
    }
    for (const piece of pieces) glyphs.push(piece);
  }
  return { glyphs, rtl };
}

module.exports = { loadFont, shapeLine, hasArabic, DEFAULT_FONT };
