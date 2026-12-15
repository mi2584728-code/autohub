import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startApp, client, login, ACCOUNTS, root } from './helpers.mjs';

/**
 * Idea 55: a number must look the same on every machine.
 *
 * The site carries its own digits - a tiny font of the ten characters 0-9 and
 * nothing else - and asks for it by code point, so a price, a mileage and a
 * date come from one face on Windows, macOS, Android and iOS while every letter
 * still comes from the reader's own font. The files are checked here so a
 * deleted or broken font fails the build instead of quietly falling back.
 */

const FONTS = ['numerals-regular.woff', 'numerals-bold.woff'];

test('the digit font is shipped, small and really a font', async (t) => {
  for (const name of FONTS) {
    const file = path.join(root, 'public', 'fonts', name);
    assert.ok(fs.existsSync(file), `${name} is missing`);
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'wOFF', `${name} is not a WOFF file`);
    assert.ok(bytes.length < 12 * 1024, `${name} is ${bytes.length} bytes, too heavy for ten digits`);
  }
  const licence = path.join(root, 'public', 'fonts', 'LICENSE-carlito.txt');
  assert.ok(fs.existsSync(licence), 'the font licence must travel with the font');
  assert.match(fs.readFileSync(licence, 'utf8'), /OFL|SIL Open Font License/i);
});

test('the stylesheet asks for the digits only, never for letters', async () => {
  const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');
  const faces = css.match(/@font-face\s*\{[^}]*\}/g) || [];
  const numeric = faces.filter((face) => face.includes('AutoHub Numerals'));
  assert.equal(numeric.length, 2, 'one face for regular and one for bold');
  for (const face of numeric) {
    assert.match(face, /unicode-range:\s*U\+0030-0039/, 'the face must cover digits and nothing else');
    assert.match(face, /format\("woff"\)/, 'the format must be declared');
  }
  // Both stacks that a page can inherit from must ask for it first.
  assert.match(css, /--font:\s*"AutoHub Numerals",/, 'the Latin stack must lead with the digit face');
  const rtl = /\[dir="rtl"\] body\s*\{[^}]*\}/.exec(css);
  assert.ok(rtl, 'the Arabic body rule must exist');
  assert.match(rtl[0], /font-family:\s*"AutoHub Numerals",/, 'the Arabic stack must lead with the digit face');
});

test('the font is served with a font content type and cached offline', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);

  for (const name of FONTS) {
    const response = await browser.request(`/assets/fonts/${name}`);
    assert.equal(response.status, 200, `${name} did not load`);
    assert.match(response.headers.get('content-type') || '', /^font\/woff/, `${name} was served as something else`);
  }

  const worker = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
  for (const name of FONTS) {
    assert.ok(worker.includes(`/assets/fonts/${name}`), `${name} must be cached for offline use`);
  }
});

/**
 * 503: no figure a person has to read is set below 14px.
 *
 * The Arabic-Indic zero is a dot. At 13.5px the car count said ٣٠٤٦ and read as
 * ٣٤٦ - the digits were all there and the number was still wrong to the eye.
 * Size is the lever, so the elements that carry a figure - counts, ages, page
 * positions, a money difference under a price, the value labels on a chart -
 * are held at 14px or more here. The list is the point: a new small rule that
 * carries a number is meant to be added to it.
 */
test('the value above a bar is the whole number, in Arabic digits, with no abbreviation', async (t) => {
  // The maintenance chart put «13k» above a bar in the middle of an Arabic page.
  // An abbreviation carries a letter, and the digit rule leaves any string with a
  // letter alone, so the label stayed Latin. The full number fits above a bar at
  // 390 (measured 32px in a 51px slot), so it is the number itself, grouped.
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const html = await (await manager.request('/staff')).text();
  const values = [...html.matchAll(/<text class="chart-value"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.ok(values.length > 0, 'the dashboard draws value labels');
  const latin = values.filter((value) => /[A-Za-z]/.test(value));
  assert.deepEqual(latin, [], `a value label is abbreviated: ${latin.join(', ')}`);
  assert.ok(values.some((value) => /^[٠-٩]{1,3}(,[٠-٩]{3})+$/.test(value)), 'a four-figure value reads ١٣,٤٠٠');
});

test('a chart gives its axis room below the drawing', () => {
  // The month labels sat flush on the card's lower edge and the bottom of their
  // glyphs was cut by the rounded border. The plot reserves a band for them.
  const source = fs.readFileSync(path.join(root, 'src', 'charts.js'), 'utf8');
  const pad = /const pad = \{ top: \d+, right: \d+, bottom: (\d+), left: \d+ \}/.exec(source);
  assert.ok(pad, 'the chart has padding');
  assert.ok(Number(pad[1]) >= 50, `the axis band is ${pad[1]} units, too shallow for a descender`);
  const baseline = /class="chart-label"[^>]*y="\$\{height - (\d+)\}"/.exec(source);
  assert.ok(baseline, 'the label has a baseline');
  assert.ok(Number(baseline[1]) >= 24, `the label sits ${baseline[1]} units above the bottom edge, too close`);
});

test('a month under a chart axis is written in the same digits as the value above it', async (t) => {
  // «١» sat above «2026-07» on the sales chart: the value label took Arabic
  // digits and the month under it kept Latin, on the same drawing.
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const html = await (await manager.request('/staff')).text();
  const labels = [...html.matchAll(/<text class="chart-label"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
  assert.ok(labels.length > 0, 'the dashboard draws labelled bars');
  const latin = labels.filter((label) => /[0-9]/.test(label) && /[A-Za-z]/.test(label) === false && /[٠-٩]/.test(label) === false);
  assert.deepEqual(latin, [], `axis labels still in Latin digits: ${latin.join(', ')}`);
  assert.ok(labels.some((label) => /[٠-٩]{4}-[٠-٩]{2}/.test(label)), 'a month reads ٢٠٢٦-٠٧');
});

test('the catalogue count chip writes its digits the way the line above it does', () => {
  // «٣,٠٢٨ سيارة في المخزون» sat directly above «3,028 عربية مطابقة»: the server
  // writes Arabic digits and the chip is built in the browser, so it kept Latin.
  // Two numeral systems on one screen is the mixed page the whole rule is about.
  const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
  assert.match(app, /count\.textContent = arDigits\(total\.toLocaleString\('en-US'\)\)/, 'the chip passes its number through the Arabic digit mapping');
  assert.match(app, /function arDigits\(/, 'and that mapping exists');
});

const NUMERIC_SELECTORS = [
  '.toolbar-count',
  '.page-info',
  '.car-card-age',
  '.car-spin-count',
  '.below-note',
  '.chart-value',
  '.small',
];

function fontSizeOf(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rule = new RegExp(`(^|\\n)\\s*${escaped}\\s*(,[^{]*)?\\{([^}]*)\\}`, 'g');
  let size = null;
  let match;
  while ((match = rule.exec(css))) {
    const found = /font-size:\s*([\d.]+)px/.exec(match[3]);
    if (found) size = Number(found[1]);
  }
  return size;
}

test('no figure a person reads is set below 14px', () => {
  const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');
  for (const selector of NUMERIC_SELECTORS) {
    const size = fontSizeOf(css, selector);
    assert.ok(size !== null, `${selector} has a size to check`);
    assert.ok(size >= 14, `${selector} carries a figure and is ${size}px, below the 14px floor`);
  }
});

/**
 * 504: a label inside a scaled drawing is not the size it says.
 *
 * The chart is drawn 520 units wide and the card used to scale it down to about
 * 308 on a phone, so a 14px value rendered at roughly 8px. Below 620px the
 * drawing now keeps its own width and the card scrolls, which keeps every value
 * at the size the stylesheet promises.
 */
test('the chart divides its label size by the scale the card applies', () => {
  const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
  assert.match(css, /\.chart-value \{[^}]*font-size: calc\(14px \/ var\(--chart-scale, 1\)\)/, 'the value label divides by the scale');
  assert.match(css, /\.chart-label \{[^}]*calc\(12px \/ var\(--chart-scale, 1\)\)/, 'and so does the category label');
  assert.match(js, /--chart-scale/, 'the page records the scale on the drawing');
  assert.match(css, /\.car-card-foot \{[^}]*flex-wrap: wrap/, 'a card footer wraps rather than pushing a button out of the card');
});
