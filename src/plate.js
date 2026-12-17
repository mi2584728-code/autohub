'use strict';
/**
 * 223: a plate, checked against the shape its country uses.
 *
 * A plate is not free text: Egypt writes three Arabic letters and four digits, and
 * a plate that does not fit that shape is either a typo at the desk or a car from
 * somewhere else. The check normalises first - spaces anywhere, Arabic-Indic digits
 * typed instead of Latin ones - and then holds the value to the country's pattern.
 *
 * A country nobody has described is not checked at all: refusing a plate because
 * this file has never heard of the country would be worse than accepting it.
 */

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** The letters an Egyptian plate can carry, in the order the traffic office uses. */
const EG_LETTERS = 'أبجدهوزحطيكلمنسعفصقرشتثخذضظغ';

const COUNTRIES = {
  EG: {
    name: 'Egypt',
    // Three letters from the series, then four digits: «أ ب ج 1234».
    pattern: /^[أبجدهوزحطيكلمنسعفصقرشتثخذضظغ]{3}[0-9]{4}$/,
    example: 'أ ب ج 1234',
    reason: 'An Egyptian plate is three Arabic letters and four digits, like أ ب ج 1234.',
  },
  SA: {
    name: 'Saudi Arabia',
    // The Saudi plate carries the same three letters and four digits twice, once
    // in Arabic and once in Latin, so a plate read off either half is accepted.
    pattern: /^(?:[أبجدهوزحطيكلمنسعفصقرشتثخذضظغ]{3}|[A-Za-z]{3})[0-9]{4}$/,
    example: 'ABC 1234',
    reason: 'A Saudi plate is three letters and four digits, like ABC 1234 or أ ب ج 1234.',
  },
};

/** The countries this file can check, as choices for the car form. */
function countries() {
  return Object.entries(COUNTRIES).map(([code, rule]) => ({ value: code, label: rule.name }));
}

/** The country a plate is checked against when nobody says otherwise. */
const DEFAULT_COUNTRY = 'EG';

/** Digits typed in Arabic become the digits the pattern expects. */
function normalize(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/\s+/g, '')
    .trim();
}

/**
 * The plate as it should be stored and shown: the letters, then the digits.
 * Arabic letters are spaced one by one, the way the plate is printed and the way
 * someone reads it out; Latin letters stay together as a word.
 */
function formatPlate(value) {
  const raw = String(value === null || value === undefined ? '' : value).trim();
  const bare = normalize(raw);
  if (!/^.{3}[0-9]{4}$/.test(bare)) return raw;
  const letters = bare.slice(0, 3);
  const arabic = Array.from(letters).some((ch) => EG_LETTERS.includes(ch));
  const shown = arabic ? Array.from(letters).join(' ') : letters.toUpperCase();
  return `${shown} ${bare.slice(3)}`;
}

/**
 * @returns {ok: true, plate} or {ok: false, reason} - the reason is a sentence a
 *   person at the desk can act on, not a regular expression.
 */
function checkPlate(value, country = DEFAULT_COUNTRY) {
  const rule = COUNTRIES[String(country || '').toUpperCase()];
  const raw = String(value === null || value === undefined ? '' : value).trim();
  if (!raw) return { ok: false, reason: 'A plate is required.' };
  if (!rule) return { ok: true, plate: raw, unchecked: true };
  const bare = normalize(raw);
  if (rule.pattern.test(bare)) return { ok: true, plate: formatPlate(bare), country: String(country).toUpperCase() };
  return { ok: false, reason: rule.reason };
}

module.exports = { COUNTRIES, DEFAULT_COUNTRY, checkPlate, countries, formatPlate, normalize };
