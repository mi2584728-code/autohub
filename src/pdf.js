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

const PAGE = { width: 595, height: 842 };

/** Escape the characters that are special inside a PDF string. */
function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '?'); // Helvetica's WinAnsi range
}

class PdfDoc {
  constructor() {
    this.ops = [];
  }

  /** Draw one line of text at (x, y) from the top-left corner. */
  text(value, x, y, { size = 11, bold = false } = {}) {
    const yFlip = (PAGE.height - y).toFixed(2);
    this.ops.push(
      `BT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${Number(x).toFixed(2)} ${yFlip} Tm (${escapeText(value)}) Tj ET`,
    );
    return this;
  }

  /** Right-aligned text: Helvetica averages about half the font size per character. */
  right(value, rightEdge, y, { size = 11, bold = false } = {}) {
    const width = String(value).length * size * 0.5;
    return this.text(value, rightEdge - width, y, { size, bold });
  }

  /** Estimated width of a string in the built-in Helvetica fonts. */
  widthOf(value, { size = 11, bold = false } = {}) {
    return String(value).length * size * (bold ? 0.54 : 0.5);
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

  build() {
    const content = this.ops.join('\n');
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
        '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    ];

    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objects.forEach((body, index) => {
      offsets.push(Buffer.byteLength(pdf, 'latin1'));
      pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });

    const xrefStart = Buffer.byteLength(pdf, 'latin1');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) {
      pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

    return Buffer.from(pdf, 'latin1');
  }
}

module.exports = { PdfDoc, PAGE };
