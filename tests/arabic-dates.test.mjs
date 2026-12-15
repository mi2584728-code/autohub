import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { translateText } = require('../src/i18n.js');

/**
 * Weekday and month names in Arabic.
 *
 * They all come from one place, and they end up on a printed sheet a customer
 * signs, so a spelling mistake is not a typo in a comment. «الاثنين» takes a
 * hamzat wasl: the alef carries no hamza. «الأربعاء» and «الأحد» do.
 */

const WEEKDAYS = {
  Mon: 'الاثنين',
  Tue: 'الثلاثاء',
  Wed: 'الأربعاء',
  Thu: 'الخميس',
  Fri: 'الجمعة',
  Sat: 'السبت',
  Sun: 'الأحد',
};

const MONTHS = {
  Jan: 'يناير',
  Feb: 'فبراير',
  Mar: 'مارس',
  Apr: 'أبريل',
  May: 'مايو',
  Jun: 'يونيو',
  Jul: 'يوليو',
  Aug: 'أغسطس',
  Sep: 'سبتمبر',
  Oct: 'أكتوبر',
  Nov: 'نوفمبر',
  Dec: 'ديسمبر',
};

test('every weekday reads in Arabic', () => {
  for (const [english, arabic] of Object.entries(WEEKDAYS)) {
    const line = translateText(`${english}, 14 Dec 2026, 10:00 am`);
    assert.ok(line.startsWith(arabic), `${english} should read ${arabic}, got ${line}`);
  }
});

test('«الاثنين» is hamzat wasl: the alef after the article carries no hamza', () => {
  const word = translateText('Mon, 14 Dec 2026, 10:00 am').split('،')[0].trim();
  const points = [...word].map((letter) => letter.codePointAt(0).toString(16));
  assert.deepEqual(points, ['627', '644', '627', '62b', '646', '64a', '646'], `الاثنين, got ${word} (${points.join(' ')})`);
});

test('every month reads in Arabic', () => {
  for (const [english, arabic] of Object.entries(MONTHS)) {
    const line = translateText(`14 ${english} 2026`);
    assert.ok(line.includes(arabic), `${english} should read ${arabic}, got ${line}`);
  }
});

test('a full date on a printed sheet is Arabic, digits and all', () => {
  const line = translateText('Mon, 14 Dec 2026, 10:00 am');
  assert.equal(line, 'الاثنين، ١٤ ديسمبر ٢٠٢٦،\u00A0١٠:٠٠\u00A0ص');
});
