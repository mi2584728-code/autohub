/**
 * QR codes for car pages (approved extra).
 *
 * The encoder itself is Project Nayuki's MIT-licensed library, vendored in
 * src/vendor/qrcodegen.js so the project still runs with no npm install. This
 * file only turns a QR matrix into an SVG string the server can return.
 */
const { qrcodegen } = require('./vendor/qrcodegen.js');

function qrMatrix(text) {
  const qr = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM);
  const rows = [];
  for (let y = 0; y < qr.size; y++) {
    const row = [];
    for (let x = 0; x < qr.size; x++) row.push(qr.getModule(x, y));
    rows.push(row);
  }
  return rows;
}

/**
 * Returns an SVG document for `text`. `quiet` is the number of blank modules
 * around the code (the QR spec asks for 4), `px` the rendered size.
 */
function qrSvg(text, { px = 240, quiet = 4, dark = '#101828', light = '#ffffff' } = {}) {
  const rows = qrMatrix(text);
  const n = rows.length;
  const dim = n + quiet * 2;
  let path = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (rows[y][x]) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${dim}" height="${dim}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

function qrDataUri(text, opts) {
  return `data:image/svg+xml;base64,${Buffer.from(qrSvg(text, opts)).toString('base64')}`;
}

module.exports = { qrMatrix, qrSvg, qrDataUri };
