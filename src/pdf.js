'use strict';
/**
 * A very small PDF writer.
 *
 * The invoice and the contract can be downloaded as PDF without adding a
 * dependency: this file writes the PDF file format directly. A PDF is a header,
 * a handful of numbered objects (catalogue, pages, one page, two fonts, a
 * content stream) and a cross-reference table with the byte offset of each
 * object. Text is drawn with the built-in Helvetica fonts, so no font file has
 * to be embedded.
 *
 * Coordinates here are measured from the top-left of an A4 page, which is how
 * you think about a document; build() flips them to PDF's bottom-left origin.
 */

const { shapeLine, hasArabic } = require('./pdf-arabic');

const PAGE = { width: 595, height: 842 };

/**
 * Naskh draws smaller than Helvetica at the same point size, because its letters
 * sit lower in a taller em box. Setting Arabic a little larger makes a bilingual
 * line look like one line rather than two different sizes.
 */
const ARABIC_SCALE = 1.14;

/** Naskh sits a little lower on the line than Helvetica, so it is nudged up. */
const ARABIC_RISE = 1.6;

/** Escape the characters that are special inside a PDF string. */
function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '?'); // Helvetica's WinAnsi range
}

class PdfDoc {
  /**
   * @param {object|null} arabic a font loaded by pdf-arabic.loadFont(). When it
   *   is given, any line containing Arabic is drawn with it instead of
   *   Helvetica, which has no Arabic letters at all.
   */
  constructor(arabic = null) {
    this.ops = [];
    this.arabic = arabic;
    /** glyph id -> the character it came from, for the ToUnicode map */
    this.usedGlyphs = new Map();
  }

  /** Draw one line of text at (x, y) from the top-left corner. */
  text(value, x, y, { size = 11, bold = false } = {}) {
    const yFlip = (PAGE.height - y).toFixed(2);
    const str = String(value);

    // Arabic goes through the embedded font as glyph ids, in visual order.
    if (this.arabic && hasArabic(str)) {
      const { glyphs } = shapeLine(str);
      let hex = '';
      for (const glyph of glyphs) {
        const gid = this.arabic.glyphFor(glyph.code);
        if (!gid) continue;
        this.usedGlyphs.set(gid, glyph.cp);
        hex += gid.toString(16).padStart(4, '0');
      }
      const arabicSize = (size * ARABIC_SCALE).toFixed(2);
      const arabicY = (PAGE.height - y + (size * ARABIC_RISE) / 11).toFixed(2);
      this.ops.push(
        `BT /FA ${arabicSize} Tf 1 0 0 1 ${Number(x).toFixed(2)} ${arabicY} Tm <${hex}> Tj ET`,
      );
      return this;
    }

    this.ops.push(
      `BT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${Number(x).toFixed(2)} ${yFlip} Tm (${escapeText(str)}) Tj ET`,
    );
    return this;
  }

  /** Right-aligned text, measured with the font that will draw it. */
  right(value, rightEdge, y, { size = 11, bold = false } = {}) {
    const width = this.widthOf(value, { size, bold });
    return this.text(value, rightEdge - width, y, { size, bold });
  }

  /** Width of a string: measured glyph by glyph for Arabic, estimated for Helvetica. */
  widthOf(value, { size = 11, bold = false } = {}) {
    const str = String(value);
    if (this.arabic && hasArabic(str)) {
      const { glyphs } = shapeLine(str);
      let units = 0;
      for (const glyph of glyphs) {
        units += this.arabic.widthFor(this.arabic.glyphFor(glyph.code));
      }
      return (units * size * ARABIC_SCALE) / this.arabic.unitsPerEm;
    }
    return str.length * size * (bold ? 0.54 : 0.5);
  }

  /** Shorten a string with an ellipsis so it can never reach the next column. */
  fit(value, maxWidth, { size = 11, bold = false } = {}) {
    let text = String(value);
    if (this.widthOf(text, { size, bold }) <= maxWidth) return text;
    while (text.length > 1 && this.widthOf(`${text}...`, { size, bold }) > maxWidth) {
      text = text.slice(0, -1);
    }
    return `${text}...`;
  }

  /**
   * Resolve the right edge of every cell in a right-aligned row so that no two
   * labels can overlap, however long they are. Cells are given left to right
   * with the right edge you would like; a cell that would reach into the next
   * one is pushed left by exactly the space it needs.
   */
  resolveRow(cells, { gap = 14 } = {}) {
    const laid = cells.map((cell) => ({ ...cell, width: this.widthOf(cell.value, cell) }));
    for (let i = laid.length - 2; i >= 0; i -= 1) {
      const limit = laid[i + 1].right - laid[i + 1].width - gap;
      if (laid[i].right > limit) laid[i].right = limit;
    }
    return laid;
  }

  /** Draw a row returned by resolveRow(). */
  row(laid, y, { size = 10, bold = false } = {}) {
    for (const cell of laid) {
      this.right(cell.value, cell.right, y, { size: cell.size || size, bold: cell.bold === undefined ? bold : cell.bold });
    }
    return this;
  }

  line(x1, y1, x2, y2, width = 0.8) {
    this.ops.push(
      `${width} w ${Number(x1).toFixed(2)} ${(PAGE.height - y1).toFixed(2)} m ${Number(x2).toFixed(2)} ${(PAGE.height - y2).toFixed(2)} l S`,
    );
    return this;
  }

  /** A filled rectangle, used for the table header band. */
  rect(x, y, width, height, grey = 0.94) {
    this.ops.push(
      `${grey} g ${Number(x).toFixed(2)} ${(PAGE.height - y - height).toFixed(2)} ${Number(width).toFixed(2)} ${Number(height).toFixed(2)} re f 0 g`,
    );
    return this;
  }

  /** The embedded font objects: the file, its descriptor, the CID font, the Type0 face and the ToUnicode map. */
  fontObjects() {
    const font = this.arabic;
    const scale = 1000 / font.unitsPerEm;
    const scaled = (value) => Math.round(value * scale);
    const gids = [...this.usedGlyphs.keys()].sort((a, b) => a - b);
    const widths = gids
      .map((gid) => `${gid} [${Math.round(font.widthFor(gid) * scale)}]`)
      .join(' ');

    const bbox = font.bbox.map(scaled);
    const descriptor =
      `<< /Type /FontDescriptor /FontName /NotoNaskhArabic /Flags 4 ` +
      `/FontBBox [${Math.min(bbox[0], -200)} ${Math.min(bbox[1], -300)} ${Math.max(Math.min(bbox[2], 2000), 1000)} ${Math.max(Math.min(bbox[3], 1200), 800)}] ` +
      `/ItalicAngle 0 /Ascent ${scaled(font.ascent)} /Descent ${scaled(font.descent)} /CapHeight 700 /StemV 80 ` +
      `/FontFile2 7 0 R >>`;

    const cidFont =
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /NotoNaskhArabic ` +
      `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
      `/FontDescriptor 8 0 R /DW 600 /W [${widths}] /CIDToGIDMap /Identity >>`;

    const type0 =
      '<< /Type /Font /Subtype /Type0 /BaseFont /NotoNaskhArabic /Encoding /Identity-H ' +
      '/DescendantFonts [9 0 R] /ToUnicode 11 0 R >>';

    // Without this map a copied line comes out as nonsense; it also lets the
    // reader search the text.
    let cmap =
      '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
      '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
      '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    const pairs = gids.map((gid) => [gid, this.usedGlyphs.get(gid)]);
    for (let i = 0; i < pairs.length; i += 100) {
      const chunk = pairs.slice(i, i + 100);
      cmap += `${chunk.length} beginbfchar\n`;
      for (const [gid, cp] of chunk) {
        cmap += `<${gid.toString(16).padStart(4, '0')}> <${String(cp.toString(16)).padStart(4, '0')}>\n`;
      }
      cmap += 'endbfchar\n';
    }
    cmap += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';

    const fontFile = Buffer.concat([
      Buffer.from(`<< /Length ${font.buffer.length} /Length1 ${font.buffer.length} >>\nstream\n`, 'latin1'),
      font.buffer,
      Buffer.from('\nendstream', 'latin1'),
    ]);

    return [
      fontFile,
      Buffer.from(descriptor, 'latin1'),
      Buffer.from(cidFont, 'latin1'),
      Buffer.from(type0, 'latin1'),
      Buffer.from(`<< /Length ${Buffer.byteLength(cmap, 'latin1')} >>\nstream\n${cmap}endstream`, 'latin1'),
    ];
  }

  build() {
    const content = this.ops.join('\n');
    const parts = [
      Buffer.from('<< /Type /Catalog /Pages 2 0 R >>', 'latin1'),
      Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>', 'latin1'),
      Buffer.from(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
          `/Resources << /Font << /F1 4 0 R /F2 5 0 R${this.arabic ? ' /FA 10 0 R' : ''} >> >> /Contents 6 0 R >>`,
        'latin1',
      ),
      Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', 'latin1'),
      Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>', 'latin1'),
      Buffer.from(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`, 'latin1'),
    ];
    if (this.arabic) parts.push(...this.fontObjects());

    let pdf = Buffer.from('%PDF-1.4\n', 'latin1');
    const offsets = [];
    parts.forEach((body, index) => {
      offsets.push(pdf.length);
      pdf = Buffer.concat([
        pdf,
        Buffer.from(`${index + 1} 0 obj\n`, 'latin1'),
        body,
        Buffer.from('\nendobj\n', 'latin1'),
      ]);
    });

    const xrefStart = pdf.length;
    let tail = `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) {
      tail += `${String(offset).padStart(10, '0')} 00000 n \n`;
    }
    tail += `trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    return Buffer.concat([pdf, Buffer.from(tail, 'latin1')]);
  }
}

module.exports = { PdfDoc, PAGE };
