'use strict';
/**
 * 444: a barcode for the job card.
 *
 * The parts store reads a job card off the paper rather than off a screen, so
 * the card carries its number as a barcode. This is Code 39: it needs no
 * checksum, it is the one every hand scanner is set to out of the box, and it
 * holds exactly what a job number is made of - digits, letters, a dash.
 *
 * Nine elements per character, five bars and four spaces, three of them wide.
 * A wide element is three modules and a narrow one is one, with one module
 * between characters. The start and stop character is '*', which is what tells
 * a scanner where the code begins and ends.
 */
const PATTERNS = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn',
};

const WIDE = 3;
const NARROW = 1;
const GAP = 1;
const HEIGHT = 40;

/** The characters this module can draw, in the order a scanner expects. */
function canEncode(value) {
  return String(value)
    .toUpperCase()
    .split('')
    .every((char) => Object.prototype.hasOwnProperty.call(PATTERNS, char));
}

/** Every bar of the code as { x, w } in modules, start and stop included. */
function bars(value) {
  const text = String(value).toUpperCase();
  if (!text.length) throw new Error('a barcode needs something to encode');
  const unknown = text.split('').find((char) => !PATTERNS[char]);
  if (unknown) throw new Error(`Code 39 cannot draw ${JSON.stringify(unknown)}`);
  const out = [];
  let x = 0;
  for (const char of `*${text}*`) {
    const pattern = PATTERNS[char];
    pattern.split('').forEach((element, index) => {
      const width = element === 'w' ? WIDE : NARROW;
      /* Even indexes are bars, odd ones are the spaces between them. */
      if (index % 2 === 0) out.push({ x, w: width });
      x += width;
    });
    x += GAP;
  }
  return { bars: out, width: x - GAP };
}

/**
 * The code as an SVG: bars only, on the page's own paper. It carries a title
 * for a screen reader, because a barcode is a picture of a number.
 */
function svg(value, { height = 48, label = true } = {}) {
  const { bars: rects, width } = bars(value);
  const shape = rects.map((bar) => `<rect x="${bar.x}" y="0" width="${bar.w}" height="${HEIGHT}"/>`).join('');
  const caption = label
    ? `<text x="${width / 2}" y="${HEIGHT + 9}" text-anchor="middle" font-size="9" font-family="monospace">${String(value).toUpperCase()}</text>`
    : '';
  const box = label ? HEIGHT + 14 : HEIGHT;
  return `<svg class="barcode" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${box}" width="${Math.round(width * 1.6)}" height="${Math.round((height / HEIGHT) * box)}" role="img" aria-label="Barcode ${String(value).toUpperCase()}"><g fill="#000">${shape}</g>${caption}</svg>`;
}

module.exports = { canEncode, bars, svg, PATTERNS };
