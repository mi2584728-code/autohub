import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { startApp, client, login, useEnglish, ACCOUNTS, root } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { translateText } = require('../src/i18n.js');

/**
 * The showroom opens in Arabic, so an Arabic screen with an English label in the
 * middle of it is the bug a visitor actually sees. These tests keep the two
 * screens that used to leak English (the service record and the price history)
 * fully Arabic, and keep the Arabic translator from mangling sentences that
 * only happen to end in a word it knows.
 */

test('the service record of a car reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const response = await customer.request('/cars/1/history');
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const label of ['الزيارات', 'إجمالي المصروف', 'الشغل اللي اتعمل', 'رجوع للعربية', 'تحميل PDF']) {
    assert.ok(html.includes(label), `the service record shows "${label}"`);
  }
  for (const leftover of ['Visits', 'Total spent', 'Work done', 'Back to the car', 'Download PDF']) {
    assert.ok(!html.includes(`>${leftover}<`), `the service record no longer shows "${leftover}"`);
  }
});

test('the price history screen reads in Arabic, including its empty state', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  // 481 gave a few aged cars a markdown in the seed, so the car read here is one
  // that has no price history - the point of this test is the empty state.
  const car = app.db.prepare('SELECT CarID FROM Car WHERE CarID NOT IN (SELECT CarID FROM CarPriceHistory) LIMIT 1').get();
  const html = await (await admin.request(`/staff/cars/${car.CarID}/price-history`)).text();
  assert.ok(html.includes('سجل السعر'), 'the title is Arabic');
  assert.ok(html.includes('السعر القديم'), 'the old price column is Arabic');
  // The empty state is one sentence. It ends in "added.", which used to match
  // the "X added." confirmation and come out as "تم إضافة This car has not
  // changed price since it was."
  assert.ok(html.includes('سعر العربية دي ما اتغيرش من ساعة ما اتضافت.'), 'the empty state is translated as a whole');
  assert.ok(!/تم إضافة This car/.test(html), 'the sentence is not cut in half');
});

test('the translator keeps a sentence whole, and an action name in the audit log too', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { translateText } = require('../src/i18n.js');

  // "Saved search" is the name of an action in the audit log, not a saved
  // search with a name, so the word after "Saved" must not be translated.
  assert.equal(translateText('Saved search'), 'بحث محفوظ');
  assert.equal(translateText('Saved Toyota Corolla'), 'محفوظ Toyota Corolla');

  // A sentence that only ends in "added." is not a confirmation, so it is
  // translated as a whole sentence and never cut in half.
  assert.equal(
    translateText('This car has not changed price since it was added.'),
    'سعر العربية دي ما اتغيرش من ساعة ما اتضافت.',
  );
  // A model name is a value someone reads off and types elsewhere, so its
  // digits stay Latin even inside an Arabic sentence.
  assert.equal(translateText('Toyota Corolla 2024 added.'), 'تم إضافة Toyota Corolla 2024.');
});

test('the service form opens on a slot that is still ahead', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const page = await customer.request('/cars/1');
  const html = await page.text();
  const form = /<form method="post" action="\/maintenance"[\s\S]*?<\/form>/.exec(html);
  assert.ok(form, 'the car page offers the service form to its owner');
  const date = /name="date" value="([^"]*)"/.exec(form[0])[1];
  const time = /name="time" value="([^"]*)"/.exec(form[0])[1];
  const csrf = /name="_csrf" value="([^"]+)"/.exec(html)[1];

  // Submitting the form exactly as it opens has to work: the defaults are a
  // real appointment, not one that has already passed.
  const response = await customer.request('/maintenance', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: csrf, carId: '1', date, time, description: 'Periodic check' }),
  });
  assert.equal(response.status, 303, 'the booking is accepted');

  const booked = await (await customer.request('/account')).text();
  assert.ok(booked.includes('Periodic check'), 'the appointment shows in the account');
});

test('a visitor who does not own the car still gets the service section, in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const free = app.db
    .prepare("SELECT CarID FROM Car WHERE Status = 'Available' AND CarID NOT IN (SELECT CarID FROM Sale) ORDER BY CarID LIMIT 1")
    .get();

  // Logged out: the section is on the page, it explains how service booking
  // works, and it offers the way in. Before this the whole service side of the
  // car page only rendered for the person who owned that exact car.
  const visitor = client(app.base);
  const html = await (await visitor.request(`/cars/${free.CarID}`)).text();
  assert.ok(html.includes('id="service"'), 'the car page has a service section');
  assert.ok(html.includes('الصيانة والخدمة'), 'the service title is Arabic');
  assert.ok(html.includes('حجز الصيانة بيكون لعربية اشتريتها من أوتو هاب'), 'a visitor is told how booking works');
  assert.ok(html.includes('href="/login?next=%2Faccount"'), 'and gets a way to sign in');
  assert.ok(!html.includes('Book appointment'), 'no English is left in the section');

  // Signed in as a customer who does not own this car: the section points at
  // his own account instead of at a form that would refuse him.
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);
  const signedIn = await (await customer.request(`/cars/${free.CarID}`)).text();
  assert.ok(signedIn.includes('عربياتك وسجل صيانتها في حسابك'), 'the note points at his own cars');
  assert.ok(!signedIn.includes('action="/maintenance"'), 'no booking form for a car he does not own');
});

test('the owner service form on the car page reads in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const customer = await login(app.base, ACCOUNTS.customer.email, ACCOUNTS.customer.password);

  const html = await (await customer.request('/cars/1')).text();
  for (const label of ['الصيانة والخدمة', 'سجل الصيانة', 'احجز صيانة', 'محتاجة إيه؟', 'احجز الموعد']) {
    assert.ok(html.includes(label), `the owner's service section shows "${label}"`);
  }
  assert.ok(!html.includes('What needs doing?'), 'the description label is Arabic');
});

test('the price-drop line keeps its meaning when the page is in Arabic', async () => {
  // Old price first, then the arrow, then the new price - in DOM order. In RTL
  // the glyph itself flips, because a right arrow reads as "back to the old
  // price", and the words are there for a screen reader either way. The demo
  // fixture has no saved search, so this reads the template rather than a page.
  const src = await readFile(new URL('../src/routes/customer.js', import.meta.url), 'utf8');
  assert.match(src, /const arrow = ar \? '&larr;' : '&rarr;'/, 'the arrow follows the writing direction');
  assert.match(src, /aria-hidden="true">\$\{arrow\}/, 'the arrow is decorative');
  assert.match(src, /sr-only"> \(\$\{said\}/, 'the meaning is also written out in words');
  const line = src.slice(src.indexOf('class="drop-price"'));
  assert.ok(line.indexOf('hit.OldPrice') < line.indexOf('hit.NewPrice'), 'old price comes first');
});

test('the demo badge stays on one line and never crowds the header', async () => {
  const js = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(js, /\.ah-demo-badge\{[^}]*white-space:nowrap/);
  assert.match(js, /@media \(max-width:1200px\)\{\.ah-demo-badge\{display:none\}\}/);
});

test('the spoken price-drop sentence is Arabic too, not only the visible one', async () => {
  const src = await readFile(new URL('../src/routes/customer.js', import.meta.url), 'utf8');
  assert.match(src, /const spoken = \(value\) => \(ar \? money\(value\)\.replace\(\/\^EGP/, 'the hidden sentence formats its amounts itself');
  assert.ok(!/sr-only"> \(\$\{said\} \$\{money/.test(src), 'the hidden sentence does not use the page translator');
});

test('no Latin letter is left in the text of a page that carries no car names', async (t) => {
  // "No English sentence" was too weak a measure: a path segment printed as
  // "login" is not a sentence, and it still reads as a half-translated site.
  // These pages carry no car names, so any Latin word in the visible text is a
  // leftover - an untranslated label, a path, a placeholder.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  // Pages whose text is all labels. The activity feed is not one of them: the
  // rows it prints are data, and the action names are still logged in English
  // ("Service booked"), which is its own piece of work.
  const pages = ['/login', '/register', '/password', '/staff/roles'];
  for (const path of pages) {
    const response = await admin.request(path);
    assert.equal(response.status, 200, `${path} answers`);
    const html = await response.text();
    const main = /<main[\s\S]*?<\/main>/.exec(html);
    assert.ok(main, `${path} has a body`);
    const text = main[0]
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<code[\s\S]*?<\/code>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z]+;/g, ' ');
    // A person's own name is not a leftover: the signed-in staff member is
    // called Mohamed Ibrahem and that is how the header greets them.
    const latin = (text.replace(/Mohamed Ibrahem/g, ' ').match(/[A-Za-z]{3,}/g)) || [];
    assert.deepEqual(latin, [], `${path} shows no Latin word in its text (found ${latin.slice(0, 5).join(', ')})`);
  }
});

test('every table heading and card label has an Arabic word', async () => {
  // The stock-by-branch table on the dashboard read "Workshop" and "Total" above
  // an otherwise Arabic page, and the phone card headings read the same way
  // because data-label was never translated at all. Checking one page missed
  // them, so this walks the source: every heading a person can read - a <th> on
  // a wide screen, a data-label once the row becomes a card - has to translate.
  // CSV, Excel and VIN stay Latin on purpose: they are a file format and a
  // chassis number, and an Egyptian showroom writes them that way.
  const allowed = new Set(['CSV', 'Excel', 'VIN']);
  const headings = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (file.endsWith('.js')) {
        const source = readFileSync(file, 'utf8');
        for (const m of source.matchAll(/data-label="([^"$]*?)"/g)) if (m[1].trim()) headings.add(m[1].trim());
        for (const m of source.matchAll(/<th[^>]*>([^<$]*?)<\/th>/g)) if (m[1].trim()) headings.add(m[1].trim());
      }
    }
  };
  walk(`${root}/src`);
  const left = [...headings]
    .filter((word) => /[A-Za-z]/.test(word) && !allowed.has(word))
    .filter((word) => translateText(word) === word);
  assert.deepEqual(left, [], `headings with no Arabic word: ${left.join(', ')}`);
});

test('the branch chart names every branch in full, in Arabic', async (t) => {
  // The chart drew five vertical bars, so each label got one narrow column and was
  // cut to fourteen characters before the page was translated. A cut name no longer
  // matches the dictionary, so "Auto Hub Alexandria" printed as "Auto Hub Alex…" on
  // an Arabic dashboard. Horizontal bars give the name its own column.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff')).text();
  const chart = /<ul class="hbar">[\s\S]*?<\/ul>/.exec(html);
  assert.ok(chart, 'the branch chart is drawn as horizontal bars');
  assert.ok(!chart[0].includes('…'), 'no branch name is cut short');
  assert.ok(chart[0].includes('أوتو هب الإسكندرية'), 'the longest name is printed whole');
  const labels = [...chart[0].matchAll(/<span class="hbar-label">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.ok(labels.length >= 5, 'every branch has a row');
  const latin = labels.filter((label) => /[A-Za-z]/.test(label));
  assert.deepEqual(latin, [], `a branch name is still English: ${latin.join(', ')}`);
});

test('the dashboard stock table reads in Arabic, heading and card label alike', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const manager = await login(app.base, ACCOUNTS.manager.email, ACCOUNTS.manager.password);
  const html = await (await manager.request('/staff')).text();
  const table = /<h2>المخزون حسب الفرع<\/h2>[\s\S]*?<\/table>/.exec(html);
  assert.ok(table, 'the stock table is on the dashboard and its title is Arabic');
  const latin = (table[0].match(/[A-Za-z]{3,}/g) || []).filter(
    /* 286 moved the title into a card head, so the slice now carries the
       closing </div> of that head: a tag name, not a word of prose. */
    /* 394 put the table inside .table-wrap, so the slice carries that class
       name too - a tag attribute, not a word of prose. */
    (w) => !['class', 'data', 'label', 'num', 'span', 'table', 'thead', 'tbody', 'section', 'card', 'div', 'wrap'].includes(w),
  );
  assert.deepEqual(latin, [], `no English word is left in the stock table (found ${latin.slice(0, 5).join(', ')})`);
  for (const label of ['الفرع', 'متاحة', 'محجوزة', 'الورشة', 'الإجمالي']) {
    assert.ok(table[0].includes(`data-label="${label}"`), `the phone card heading is ${label}`);
  }
});

test('the dashboard ratios and the chart note read in Arabic, with the number still readable', async (t) => {
  // The ratio under a funnel step used to come out as "Bought 110% of drives":
  // the words either side of the number were their own text nodes, so the
  // dictionary never saw them and the label stayed half English.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const html = await (await admin.request('/staff')).text();
  assert.ok(html.includes('من الاستفسارات'), 'the test-drive step explains its ratio in Arabic');
  assert.ok(html.includes('من تجارب القيادة'), 'the sales step explains its ratio in Arabic');
  assert.ok(!/of (enquiries|drives)/.test(html), 'no English ratio wording is left');
  // The whole ratio is one string, so the number sits at the start of the
  // Arabic line instead of being pushed to the far end by the bidi order.
  // A percentage is a quantity, so it is written in Arabic digits now.
  assert.match(html, /<em>[٠-٩]+% من تجارب القيادة<\/em>/, 'the sales ratio reads number first, in Arabic digits');
  assert.ok(html.includes('نسبة العربيات اللي اتباعت، لكل موديل.'), 'the chart note is one Arabic sentence');
});

test('the bulk edit bar starts in Arabic before anything is ticked', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);

  const html = await (await admin.request('/staff/cars')).text();
  // Only the rendered counter counts: the same English words sit in the inline
  // script as the string the browser swaps in, and that copy is the fallback
  // for a page served in English.
  const counter = /<strong id="bulk-count">([^<]*)<\/strong>/.exec(html);
  assert.ok(counter, 'the bulk bar has its counter');
  assert.equal(counter[1].trim(), 'مفيش عربيات مختارة', 'the counter starts in Arabic');
});

test('a change with a sign keeps the sign and writes the number in Arabic digits', async () => {
  const { translateText } = await import('../src/i18n.js');
  assert.equal(translateText('+200%'), '+٢٠٠%');
  assert.equal(translateText('-5%'), '-٥%');
  // and a phone number is still a phone number
  assert.equal(translateText('+20 100 222 3344'), '+20 100 222 3344');
  // a discount is a negative amount: it used to fall through to English
  assert.equal(translateText('EGP -300'), '(٣٠٠ ج.م)');
});

test('a signed-out visitor on the catalogue is told about saving a search in Arabic', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const visitor = client(app.base);
  const html = await (await visitor.request('/cars')).text();
  assert.ok(html.includes('سجّل دخول كعميل وتحفظ البحث ده'), 'the hint reads in Arabic');
  assert.ok(!html.includes('Signed in as a customer you can save this search'), 'and no English is left beside it');
});

/**
 * A phone number on a right-to-left page.
 *
 * The bidi algorithm reads "+20 3 425 7788" inside an Arabic paragraph and puts
 * the plus at the end of the run, which reads as a broken number to anyone who
 * would dial it. Every number on an Arabic page is therefore isolated left to
 * right - the same rule the safety rating follows.
 */
test('every phone number on an Arabic page reads left to right', async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  const browser = client(app.base);
  await browser.request('/language?lang=ar&next=/cars');

  const car = app.db.prepare('SELECT CarID FROM Car WHERE Status = ? AND DeletedAt IS NULL LIMIT 1').get('Available');
  const slug = app.db.prepare('SELECT Slug FROM BranchDetail WHERE Slug IS NOT NULL LIMIT 1').get();
  const paths = [`/cars/${car.CarID}`, '/branches', `/b/${slug.Slug}`];

  for (const path of paths) {
    const html = await (await browser.request(path)).text();
    assert.match(html, /dir="ltr">\+20/, `${path} should show a phone number, isolated left to right`);
    // Every number that is wrapped comes out first; an attribute value cannot
    // reorder anything, so it is dropped too. What is left must hold no number.
    const loose = html
      .replace(/<(bdi|span)[^>]*dir="ltr"[^>]*>\+20[^<]*<\/\1>/g, '')
      .replace(/\s[a-zA-Z-]+="[^"]*"/g, '');
    assert.doesNotMatch(loose, /\+20[\s\d]{4,}/, `${path}: a phone number is outside a left-to-right wrapper, so the plus jumps to the end`);
  }
});

test('no word is translated twice in the dictionary', () => {
  // A second entry for the same English word does not fail loudly: the later one
  // simply wins, so a page somewhere starts saying something else. It happened
  // twice in one day here - "Today" and "Back to my account" - and only a whole
  // run noticed. This catches it in the file instead.
  const source = readFileSync(`${root}/src/i18n.js`, 'utf8');
  const start = source.indexOf('const EXACT = {');
  const block = source.slice(start, source.indexOf('\n});', start));
  const keys = [...block.matchAll(/^\s{2}(?:'([^']+)'|"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\s*:/gm)].map(
    (m) => m[1] || m[2] || m[3],
  );
  const seen = new Map();
  const twice = [];
  for (const key of keys) {
    if (seen.has(key)) twice.push(key);
    seen.set(key, true);
  }
  assert.deepEqual(twice, [], `words translated more than once: ${twice.join(', ')}`);
});

test('the car a person is moving says its branch in Arabic', async (t) => {
  // The picker builds one string - brand, model, year, branch - and the page pass
  // translates a text node as a whole, so a proper noun inside a sentence it does
  // not know stayed English: an Arabic page listed "Abarth 595 2026 - Auto Hub
  // Alexandria" while the branch switcher above it read in Arabic. The branch is
  // now translated before it goes into the sentence.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/staff/inventory')).text();
  const picker = /<select[^>]*name="carId"[\s\S]*?<\/select>/.exec(html);
  assert.ok(picker, 'the inventory page offers a car to move');
  const options = [...picker[0].matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]);
  assert.ok(options.length > 0, 'the picker has cars in it');
  const latinBranch = options.filter((label) => /Auto Hub/.test(label));
  assert.deepEqual(latinBranch, [], `a branch name is still English: ${latinBranch[0]}`);
  assert.ok(options.some((label) => label.includes('أوتو هب')), 'and the branch reads in Arabic');
  assert.ok(options.some((label) => /^[A-Za-z]/.test(label)), 'the car keeps the maker’s own name');
});

test('the car page says which branch it is at, in Arabic', async (t) => {
  // "Where to find it" printed the phone and then the branch name in one text
  // node, so the Arabic pass saw "· Auto Hub Alexandria" as a sentence it did
  // not know and left it in English, two lines under a branch name that had
  // translated. The name is its own node now, like the one in the header.
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const html = await (await admin.request('/cars/1')).text();
  const body = html.slice(html.indexOf('<body')).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '');
  const latinBranch = /Auto Hub (Alexandria|Cairo|Giza|New Cairo)/.exec(body);
  assert.equal(latinBranch, null, `a branch name is still English: ${latinBranch && latinBranch[0]}`);
  assert.match(body, /أوتو هب/, 'and the page names the branch in Arabic');
});

test('the showroom is named once, not twice', async (t) => {
  // The English description and the structured data both put "Auto Hub" in
  // front of a branch name that already begins with it, so every car's search
  // result read "at Auto Hub Auto Hub Alexandria".
  const app = await startApp();
  t.after(() => app.close());
  const admin = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  for (const pathname of ['/cars/1', '/cars']) {
    const html = await (await admin.request(pathname)).text();
    const twice = /Auto Hub Auto Hub/.exec(html);
    assert.equal(twice, null, `${pathname} says the name twice`);
  }
  const car = await (await admin.request('/cars/1')).text();
  assert.match(car, /content="[^"]*at Auto Hub Alexandria[^"]*"/, 'the description still says where the car is');
  assert.match(car, /"seller":\{"@type":"AutoDealer","name":"Auto Hub Alexandria"\}/, 'and the structured data names the seller once');
});

test('the contract names the showroom in the language it is written in', async (t) => {
  // The line under the salesperson's name ended in "- Auto Hub", built into the
  // same sentence, so an Arabic contract carried the Latin name at the foot of
  // an otherwise Arabic page. The branch lines above it had translated all along.
  const app = await startApp();
  t.after(() => app.close());

  const arabic = await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  const arabicPage = await (await arabic.request('/staff/sales/1/contract')).text();
  const arabicBody = arabicPage.slice(arabicPage.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/gi, '');
  assert.equal(/Auto Hub/.test(arabicBody), false, 'no Latin showroom name on the Arabic contract');
  assert.match(arabicBody, /أوتو هب/, 'and it is named in Arabic');

  const english = await useEnglish(await login(app.base, ACCOUNTS.admin.email, ACCOUNTS.admin.password));
  const englishPage = await (await english.request('/staff/sales/1/contract')).text();
  assert.match(englishPage, / - Auto Hub<\/p>/, 'the English contract still ends that line with the name');
});

test('the showroom is spelled the same way everywhere in Arabic', () => {
  // The PDF builders spelled it أوتو هوب in eight places - the invoice, the
  // contract, the receipt and the tax invoice all printed the showroom's name
  // wrong on paper - while every page on the site said أوتو هب. The two are one
  // letter apart and neither reads as a mistake to an English reader, which is
  // why it lasted: only the printed page showed it.
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (file.endsWith('.js')) files.push(file);
    }
  };
  walk(`${root}/src`);
  const wrong = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    if (source.includes('أوتو هوب')) wrong.push(file.replace(`${root}/`, ''));
  }
  assert.deepEqual(wrong, [], `the showroom's name is misspelled in: ${wrong.join(', ')}`);
  assert.ok(files.length > 10, 'and the scan really read the source');
});
