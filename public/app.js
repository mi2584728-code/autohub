/* Small progressive enhancements. The site works without JavaScript. */
var AR = document.documentElement.lang === 'ar';

/* Arabic writes its numbers with its own digits. The server does this for
   everything it renders; a figure this file works out itself - a count, a
   total - has to say it the same way, or the page reads «٣,٠٢٨ سيارة في المخزون»
   on one line and «3,028 عربية مطابقة» on the next. */
function arDigits(text) {
  if (!AR) return String(text);
  return String(text).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[Number(d)]; });
}
/* The date and time a customer books with.
 *
 * A native <input type="date"> formats itself from the browser's locale, never
 * from the page: on an Arabic page in an English browser the booking form asked
 * for 12/16/2026 and 10:00 AM while every other figure around it was ٠-٩. The
 * `lang` attribute does not change that - it was tried. So the fields marked
 * data-when get controls the page formats itself, and the native input stays in
 * the form as the value carrier the server already reads. If any of this fails,
 * the native input is left exactly as it was: the form never loses its field.
 */
(function () {
  var DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var MONTHS = AR
    ? ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
    : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function digits(value) {
    var text = String(value);
    return AR ? text.replace(/[0-9]/g, function (d) { return DIGITS[Number(d)]; }) : text;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function select(options, current, label) {
    var el = document.createElement('select');
    el.className = 'input when-part';
    el.setAttribute('aria-label', label);
    options.forEach(function (option) {
      var item = document.createElement('option');
      item.value = option.value;
      item.textContent = option.text;
      if (option.value === current) item.selected = true;
      el.appendChild(item);
    });
    return el;
  }

  function wrap(input, parts) {
    var box = document.createElement('span');
    box.className = 'when-parts';
    /* The order is the reading order: day, month, year from the inline start. The
       container says its own direction rather than inheriting one, so an Arabic
       page reads ١٦ ديسمبر ٢٠٢٦ and an English page 16 December 2026. */
    box.setAttribute('dir', AR ? 'rtl' : 'ltr');
    parts.forEach(function (part) { box.appendChild(part); });
    input.parentNode.insertBefore(box, input.nextSibling);
    input.classList.add('when-native');
    input.setAttribute('tabindex', '-1');
  }

  function upgradeDate(input) {
    var value = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.value || '');
    if (!value) return;
    var min = /^\d{4}-\d{2}-\d{2}$/.test(input.min || '') ? input.min : null;
    var max = /^\d{4}-\d{2}-\d{2}$/.test(input.max || '') ? input.max : null;
    var year = Number(value[1]);
    var month = Number(value[2]);
    var day = Number(value[3]);

    var days = [];
    for (var d = 1; d <= 31; d += 1) days.push({ value: String(d), text: digits(d) });
    var months = MONTHS.map(function (name, index) { return { value: String(index + 1), text: name }; });
    var years = [];
    for (var y = year - 1; y <= year + 2; y += 1) years.push({ value: String(y), text: digits(y) });

    var dayEl = select(days, String(day), AR ? 'اليوم' : 'Day');
    var monthEl = select(months, String(month), AR ? 'الشهر' : 'Month');
    var yearEl = select(years, String(year), AR ? 'السنة' : 'Year');

    function sync() {
      var iso = yearEl.value + '-' + pad(Number(monthEl.value)) + '-' + pad(Number(dayEl.value));
      var date = new Date(iso + 'T12:00:00');
      /* A day the month does not have (31 February) is pulled back to its last
         day rather than silently rolling into the next month. */
      if (date.getMonth() + 1 !== Number(monthEl.value)) {
        var last = new Date(Number(yearEl.value), Number(monthEl.value), 0).getDate();
        dayEl.value = String(last);
        return sync();
      }
      if ((min && iso < min) || (max && iso > max)) {
        input.setCustomValidity(AR ? 'اختار تاريخ داخل المدة المسموحة.' : 'Choose a date inside the allowed range.');
      } else {
        input.setCustomValidity('');
      }
      input.value = iso;
    }

    [dayEl, monthEl, yearEl].forEach(function (el) { el.addEventListener('change', sync); });
    wrap(input, [dayEl, monthEl, yearEl]);
    sync();
  }

  function upgradeTime(input) {
    var value = /^(\d{2}):(\d{2})/.exec(input.value || '');
    if (!value) return;
    var min = /^(\d{2}):(\d{2})/.exec(input.min || '');
    var max = /^(\d{2}):(\d{2})/.exec(input.max || '');
    var from = min ? Number(min[1]) * 60 + Number(min[2]) : 0;
    var to = max ? Number(max[1]) * 60 + Number(max[2]) : 24 * 60 - 1;

    var options = [];
    for (var minutes = 0; minutes < 24 * 60; minutes += 30) {
      if (minutes < from || minutes > to) continue;
      var hour = Math.floor(minutes / 60);
      var minute = minutes % 60;
      var shown = (hour % 12 === 0 ? 12 : hour % 12) + ':' + pad(minute);
      var suffix = AR ? (hour < 12 ? 'ص' : 'م') : hour < 12 ? 'am' : 'pm';
      options.push({ value: pad(hour) + ':' + pad(minute), text: digits(shown) + ' ' + suffix });
    }
    if (!options.length) return;

    var current = value[1] + ':' + value[2];
    var el = select(options, current, AR ? 'الوقت' : 'Time');
    if (!el.value) el.value = options[0].value;
    el.addEventListener('change', function () {
      input.value = el.value;
      input.setCustomValidity('');
    });
    wrap(input, [el]);
    input.value = el.value;
  }

  Array.prototype.forEach.call(document.querySelectorAll('input[data-when]'), function (input) {
    try {
      if (input.type === 'date') upgradeDate(input);
      else if (input.type === 'time') upgradeTime(input);
    } catch (e) {
      /* Half a control is worse than the browser's own: put it back. */
      var parts = input.parentNode.querySelector('.when-parts');
      if (parts) parts.parentNode.removeChild(parts);
      input.classList.remove('when-native');
      input.removeAttribute('tabindex');
    }
  });
})();

/* A number in a form, written in the page's own digits.
 *
 * The field is a text input with a numeric keyboard (src/ui.js), because a native
 * number input formats itself from the browser and showed 12 in Latin digits inside
 * an Arabic form. What is typed here goes to the server as written, and
 * src/validate.js reads Arabic-Indic digits back. English pages are untouched.
 */
(function () {
  if (!AR) return;
  var LATIN = '0123456789';
  var DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function toArabic(text) {
    return String(text).replace(/[0-9]/g, function (d) { return DIGITS[Number(d)]; });
  }
  function toLatin(text) {
    return String(text).replace(/[٠-٩]/g, function (d) { return LATIN[DIGITS.indexOf(d)]; });
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[data-number]'), function (input) {
    if (input.value) input.value = toArabic(input.value);
    input.addEventListener('input', function () {
      /* Accept a figure typed on either keyboard, and show it in the page's. */
      var mixed = toArabic(toLatin(input.value));
      if (mixed !== input.value) {
        var at = input.selectionStart;
        input.value = mixed;
        try { input.setSelectionRange(at, at); } catch (e) { /* not a text field */ }
      }
    });
  });
})();

document.addEventListener('click', function (event) {
  var toggle = event.target.closest('[data-menu-toggle]');
  if (toggle) {
    var open = document.body.classList.toggle('menu-open');
    // The button says out loud whether the menu it controls is open, so a
    // screen reader announces the state and not only the change.
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  // Car page gallery: a thumbnail swaps the main picture.
  var thumb = event.target.closest('[data-gallery-src]');
  if (thumb) {
    var gallery = thumb.closest('[data-gallery]');
    var main = gallery && gallery.querySelector('[data-gallery-main]');
    if (main) {
      main.src = thumb.getAttribute('data-gallery-src');
      main.alt = thumb.getAttribute('data-gallery-alt') || main.alt;
      var thumbs = gallery.querySelectorAll('[data-gallery-src]');
      for (var i = 0; i < thumbs.length; i += 1) {
        thumbs[i].classList.toggle('is-active', thumbs[i] === thumb);
      }
    }
  }
});

document.addEventListener('keydown', function (event) {
  if (event.key !== 'Escape') return;
  if (!document.body.classList.contains('menu-open')) return;
  document.body.classList.remove('menu-open');
  var toggle = document.querySelector('[data-menu-toggle]');
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
});

/* Instalment calculator on the car page: an annuity estimate, no dependencies. */
function updateInstalment(box) {
  var price = Number(box.getAttribute('data-price')) || 0;
  var down = Number(box.querySelector('[data-down]').value);
  var years = Number(box.querySelector('[data-years]').value);
  var rate = 0.215 / 12;
  var months = years * 12;
  var financed = price * (1 - down / 100);
  var monthly = rate > 0 ? (financed * rate) / (1 - Math.pow(1 + rate, -months)) : financed / months;
  /* The page's digits, not the browser's: the calculator used to write 20% and
     1,234 in Latin inside an Arabic card, while the figure the server rendered
     before the first touch was already ٢٠٪. */
  box.querySelector('[data-down-out]').textContent = arDigits(down) + '%';
  box.querySelector('[data-years-out]').textContent = arDigits(years);
  var amount = arDigits(Math.round(monthly).toLocaleString('en-US'));
  box.querySelector('[data-monthly]').textContent = AR ? amount + ' ج.م في الشهر' : 'EGP ' + amount + ' / month';

  /* 19: the monthly figure alone hides what the term costs. Show the total
     paid once the last instalment clears, and how much of it is the price of
     borrowing. Deposit plus every instalment, against the cash price. */
  /* Whole pounds, exactly as src/instalments.js computes them, so the total
     here is the number the written plan prints and the instalments add up to
     it: deposit rounded, monthly rounded, then multiplied. */
  var deposit = Math.round(price * (down / 100));
  var total = deposit + Math.round(monthly) * months;
  var extra = total - price;
  var money = function (n) {
    var v = arDigits(Math.round(n).toLocaleString('en-US'));
    return AR ? v + ' ج.م' : 'EGP ' + v;
  };
  var totalEl = box.querySelector('[data-total]');
  var extraEl = box.querySelector('[data-extra]');
  if (totalEl) totalEl.textContent = money(total);
  if (extraEl) extraEl.textContent = money(extra);
}

document.addEventListener('input', function (event) {
  var range = event.target.closest('[data-down], [data-years]');
  if (range) updateInstalment(range.closest('[data-instalment]'));
});

document.querySelectorAll('[data-instalment]').forEach(updateInstalment);

/* 445: the parts counter scans a job card. A hand scanner types the code and
   presses Enter by itself, so the field is the whole feature; where the browser
   can read a barcode from the camera, the button appears and fills the same
   field, which keeps one path to the job and no second way to get it wrong. */
(function () {
  var card = document.querySelector('[data-scan]');
  if (!card) return;
  var button = card.querySelector('[data-scan-camera]');
  var note = card.querySelector('[data-scan-note]');
  var field = card.querySelector('input[name="code"]');
  if (!button || !field) return;
  var scanText = (window.document.documentElement.lang || '').indexOf('ar') === 0
    ? { hold: 'خلي الباركود في الكادر.', unread: 'الكاميرا مقدرتش تقراه. اكتب الرقم.', refused: 'الكاميرا اترفضت. اكتب الرقم.' }
    : { hold: 'Hold the barcode in the frame.', unread: 'The camera could not read it. Type the number instead.', refused: 'The camera was refused. Type the number instead.' };
  var Detector = window.BarcodeDetector;
  if (!Detector || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  button.parentNode.hidden = false;
  button.addEventListener('click', function () {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (stream) {
      var video = document.createElement('video');
      video.setAttribute('playsinline', '');
      video.muted = true;
      video.srcObject = stream;
      video.style.maxWidth = '100%';
      video.style.borderRadius = '12px';
      button.parentNode.insertBefore(video, note);
      button.hidden = true;
      note.textContent = scanText.hold;
      var detector = new Detector({ formats: ['code_39'] });
      var stop = function () { stream.getTracks().forEach(function (t) { t.stop(); }); video.remove(); };
      var tick = function () {
        detector.detect(video).then(function (codes) {
          var hit = codes && codes[0];
          if (hit && hit.rawValue) {
            stop();
            field.value = hit.rawValue;
            field.form.submit();
            return;
          }
          requestAnimationFrame(tick);
        }).catch(function () { stop(); note.textContent = scanText.unread; });
      };
      video.play().then(tick).catch(stop);
    }).catch(function () {
      note.textContent = scanText.refused;
    });
  });
})();

/* ------------------------------------------------------------------ PWA
 * The app installs on a phone: the manifest is in the page head, and this
 * registers the service worker that keeps the design system and the offline
 * page available when the network is not.
 */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {
      /* an install that fails is not a reason to break the page */
    });
  });
}

/* ---------------------------------------------------------------------------
 * Lazy loading on the catalogue.
 *
 * The grid arrives with the first page; when the customer asks for more, the
 * next page is fetched, its cards are appended and the address bar follows, so
 * the list keeps growing instead of the page jumping. With JavaScript off the
 * Previous / Next links still work.
 * ------------------------------------------------------------------------- */
(function lazyCars() {
  var grid = document.querySelector('.car-grid');
  var pager = document.querySelector('.pagination');
  if (!grid || !pager) return;
  var links = pager.querySelectorAll('a.page-btn');
  var next = links.length ? links[links.length - 1] : null;
  if (!next || next.classList.contains('is-disabled')) return;
  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-ghost load-more';
  button.textContent = AR ? 'عرض المزيد من السيارات' : 'Load more cars';
  pager.parentNode.insertBefore(button, pager);
  button.addEventListener('click', function () {
    button.disabled = true;
    button.textContent = AR ? 'جارٍ التحميل...' : 'Loading...';
    fetch(next.href)
      .then(function (response) { return response.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var cards = doc.querySelectorAll('.car-grid .car-card');
        var fragment = document.createDocumentFragment();
        for (var i = 0; i < cards.length; i += 1) {
          fragment.appendChild(document.importNode(cards[i], true));
        }
        grid.appendChild(fragment);
        var fresh = doc.querySelectorAll('.pagination a.page-btn');
        var freshNext = fresh.length ? fresh[fresh.length - 1] : null;
        if (freshNext && !freshNext.classList.contains('is-disabled')) {
          next.href = freshNext.href;
          button.disabled = false;
          button.textContent = AR ? 'عرض المزيد من السيارات' : 'Load more cars';
        } else {
          button.remove();
        }
        window.history.replaceState(null, '', next.href);
      })
      .catch(function () {
        button.disabled = false;
        button.textContent = AR ? 'عرض المزيد من السيارات' : 'Load more cars';
      });
  });
})();


/* Hero video: it starts muted (browsers block autoplay with sound). The sound
   button unmutes it on a click and the choice is kept for the session. */
(function () {
  var video = document.querySelector('.hero-video');
  var button = document.querySelector('.hero-sound');
  if (!video || !button) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    video.pause();
    video.removeAttribute('autoplay');
    return;
  }
  var KEY = 'ah_hero_sound';
  function setSound(on) {
    video.muted = !on;
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    try { sessionStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* storage blocked */ }
  }
  button.addEventListener('click', function () {
    var on = button.getAttribute('aria-pressed') !== 'true';
    setSound(on);
    if (video.paused) video.play().catch(function () {});
  });
  var saved = null;
  try { saved = sessionStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
  if (saved === '1') {
    video.muted = false;
    var tried = video.play();
    if (tried && tried.then) {
      tried.then(function () { button.setAttribute('aria-pressed', 'true'); })
        .catch(function () { video.muted = true; video.play().catch(function () {}); });
    }
  }
})();

/* Catalogue filters on a phone: the panel starts closed so the first car is on
   screen without scrolling, and its title opens and closes it. Wider screens
   are untouched. If the visitor arrived with a filter already applied the
   panel starts open, so they can see why the list is short. */
(function () {
  var filters = document.querySelector('.filters');
  if (!filters) return;
  var title = filters.querySelector('.filters-title');
  if (!title) return;
  var narrow = window.matchMedia('(max-width: 720px)');

  var filtered = false;
  Array.prototype.forEach.call(filters.querySelectorAll('input, select'), function (el) {
    /* sort and status always carry a value, so they never mean "filtered" */
    if (el.name === 'sort' || el.name === 'status') return;
    if (el.type === 'checkbox' || el.type === 'radio') {
      if (el.checked) filtered = true;
    } else if (el.value && el.value !== '') {
      filtered = true;
    }
  });

  function setOpen(open) {
    filters.classList.toggle('open', open);
    title.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function sync() {
    if (narrow.matches) {
      filters.classList.add('js');
      title.setAttribute('role', 'button');
      title.setAttribute('tabindex', '0');
      setOpen(filtered);
    } else {
      title.removeAttribute('role');
      title.removeAttribute('tabindex');
      title.removeAttribute('aria-expanded');
      filters.classList.remove('open');
    }
  }

  title.addEventListener('click', function () {
    if (!narrow.matches) return;
    setOpen(!filters.classList.contains('open'));
  });

  title.addEventListener('keydown', function (e) {
    if (!narrow.matches) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    setOpen(!filters.classList.contains('open'));
  });

  sync();
  if (narrow.addEventListener) narrow.addEventListener('change', sync);
  else if (narrow.addListener) narrow.addListener(sync);
})();

/* ==========================================================================
   Small additions to the browser side. Every block checks that what it needs
   is on the page first, so a page without a catalogue or a gallery is left
   exactly as it was.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? {
    filters: 'آخر بحث ليك', apply: 'طبّقه', clear: 'امسح الفلاتر', share: 'انسخ لينك نضيف',
    copied: 'اتنسخ', copyFailed: 'اللينك النضيف', count: 'عربية مطابقة', list: 'قائمة', grid: 'شبكة',
    compare: 'قارن', tray: 'المقارنة', remove: 'شيل', print: 'اطبع الورقة',
    newest: 'الأحدث أولاً', empty: 'مفيش عربيات بالفلاتر دي.'
  } : {
    filters: 'Your last search', apply: 'Apply', clear: 'Clear filters', share: 'Copy a clean link',
    copied: 'Copied', copyFailed: 'The clean link', count: 'cars match', list: 'List', grid: 'Grid',
    compare: 'Compare', tray: 'Compare', remove: 'Clear', print: 'Print sheet',
    newest: 'Newest first', empty: 'No cars match these filters.'
  };

  var css = document.createElement('style');
  css.id = 'ah-extras-css';
  css.textContent =
    '.ah-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #cfd8e3;background:#fff;color:#12202e;' +
    'border-radius:999px;padding:5px 12px;font:13px system-ui,sans-serif;cursor:pointer;margin:4px 6px 4px 0}' +
    '.ah-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0}' +
    /* 109: a list is one car per row. The catalogue is a two-column grid, so
       restyling the card alone still left two cars side by side and read as a
       tighter grid rather than a list. */
    'body.ah-list .car-grid{grid-template-columns:1fr!important}' +
    'body.ah-list .car-card{display:grid;grid-template-columns:minmax(120px,200px) minmax(0,1fr);gap:14px;margin-bottom:12px;align-items:start}' +
    'body.ah-list .car-card-media img{height:120px;object-fit:cover}' +
    '.ah-compare-box{display:flex;gap:6px;align-items:center;font:12px system-ui;color:#33475b;margin-top:6px}' +
    '#ah-tray{position:fixed;left:0;right:0;bottom:0;z-index:60;background:#0f1b28;color:#eaf2fb;' +
    'padding:10px 14px;display:none;box-shadow:0 -4px 18px rgba(0,0,0,.25);max-height:45vh;overflow:auto}' +
    '#ah-tray.on{display:block}' +
    '#ah-tray a{color:#8fd3ff}' +
    '#ah-tray .ah-chip{background:#1b2c3d;color:#eaf2fb;border-color:#2c4157}' +
    '#ah-tray table{border-collapse:collapse;width:100%;font:12px system-ui;margin-top:6px}' +
    '#ah-tray td,#ah-tray th{border-bottom:1px solid #24384c;padding:4px 6px;text-align:start;vertical-align:top}' +
    '#ah-lightbox{position:fixed;inset:0;z-index:80;background:rgba(6,10,16,.94);display:none;align-items:center;justify-content:center}' +
    '#ah-lightbox.on{display:flex}' +
    '#ah-lightbox img{max-width:92vw;max-height:82vh;border-radius:10px}' +
    '#ah-lightbox button{position:absolute;background:#1b2c3d;color:#eaf2fb;border:1px solid #2c4157;border-radius:999px;' +
    'padding:8px 14px;font:14px system-ui;cursor:pointer}' +
    '#ah-lb-prev{inset-inline-start:16px;top:50%}' +
    '#ah-lb-next{inset-inline-end:16px;top:50%}' +
    '#ah-lb-close{inset-inline-end:16px;top:16px}' +
    '#ah-lb-count{position:absolute;bottom:18px;inset-inline:0;text-align:center;color:#eaf2fb;font:13px system-ui;' +
    'letter-spacing:.04em}' +
    // The site's own chrome, by class, not every header and footer on the page:
    // this rule was hiding the printed sheets' own header (the branch, the stock
    // number) and footer (the address), so a job card or a spec sheet came out of
    // the printer with neither.
    '@media print{.topbar,.footer,.nav,.ah-row,#ah-tray,#ah-lightbox{display:none!important}' +
    'body{background:#fff;color:#000}}';
  document.head.appendChild(css);

  function chip(text, id) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ah-chip'; b.textContent = text;
    if (id) b.id = id;
    return b;
  }
  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { return null; }
  }
  var main = document.querySelector('main.page') || document.querySelector('main') || document.body;
  /* 504: an SVG scales its own text with the drawing. Record the scale the card
     applies so the chart's value labels can divide by it and stay at the size
     the stylesheet promises. */
  function fitChartText() {
    document.querySelectorAll('.chart svg').forEach(function (svg) {
      var box = svg.viewBox && svg.viewBox.baseVal;
      if (!box || !box.width) return;
      var scale = svg.getBoundingClientRect().width / box.width;
      if (scale > 0) svg.style.setProperty('--chart-scale', String(scale));
    });
  }
  fitChartText();
  window.addEventListener('resize', fitChartText);

  var cards = main.querySelectorAll('.car-card');
  var firstCard = cards[0] || null;

  /* ---------------------------------------------------------------------
     2 / 5 - the last filter set, and newest-first for a returning visitor
     --------------------------------------------------------------------- */
  var filterRoot = document.querySelector('.filters');
  // The error page carries a search box into the catalogue, but it is not the
  // catalogue: the filter row and the sort chip have no business there.
  var qInput = document.querySelector('.error-page') ? null : document.querySelector('[name="q"]');
  if (!filterRoot && qInput) filterRoot = qInput.closest('div, section') || qInput.parentNode.parentNode;
  if (filterRoot && qInput) {
    // Every field the form actually has, so a remembered filter restores the
    // whole search and not half of it.
    var FIELDS = ['q', 'brand', 'model', 'branch', 'body', 'fuel', 'gearbox', 'status', 'sort', 'yearMin', 'yearMax', 'priceMax'];
    var saved = null;
    try { saved = JSON.parse(ls('ah-filters') || 'null'); } catch (e) { saved = null; }
    var hasQuery = location.search.length > 1;

    function hasSaved(o) {
      return !o || !FIELDS.some(function (n) { return o[n] !== undefined && o[n] !== '' && o[n] !== null; });
    }
    function currentValues() {
      var o = {};
      FIELDS.forEach(function (n) {
        var el = document.querySelector('[name="' + n + '"]');
        if (el) o[n] = el.value;
      });
      return o;
    }
    function urlFor(o) {
      var parts = [];
      FIELDS.forEach(function (n) {
        if (o[n] !== undefined && o[n] !== '' && o[n] !== null) parts.push(encodeURIComponent(n) + '=' + encodeURIComponent(o[n]));
      });
      return '/cars' + (parts.length ? '?' + parts.join('&') : '');
    }
    filterRoot.addEventListener('change', function () { ls('ah-filters', JSON.stringify(currentValues())); });
    filterRoot.addEventListener('input', function () { ls('ah-filters', JSON.stringify(currentValues())); });

    // 2: a visitor who filtered once comes back to the same list. The filters
    // are applied straight away on the bare /cars address, once per session, so
    // a deliberate "clear all" is not undone by this on the next page.
    if (saved && !hasQuery && !hasSaved(saved)) {
      try {
        if (!sessionStorage.getItem('ah-filter-restored')) {
          sessionStorage.setItem('ah-filter-restored', '1');
          var restored = urlFor(saved);
          if (restored !== '/cars') {
            location.replace(restored);
            return;
          }
        }
      } catch (e) { /* storage blocked: fall through to the chip */ }
    }

    var row = document.createElement('div');
    row.className = 'ah-row';
    row.id = 'ah-filter-row';
    if (saved && !hasQuery) {
      var apply = chip(T.filters + ' · ' + T.apply, 'ah-apply-filters');
      apply.addEventListener('click', function () { location.href = urlFor(saved); });
      row.appendChild(apply);
    }
    var newest = chip(T.newest, 'ah-newest');
    newest.addEventListener('click', function () { location.href = '/cars?sort=newest'; });
    row.appendChild(newest);
    /* 14: the filter panel stays put while the list scrolls under it */
    var field = qInput.closest('label') || qInput;
    var panel = field.parentNode;
    if (panel && panel !== main && panel !== document.body &&
        window.matchMedia && window.matchMedia('(min-width:900px)').matches) {
      panel.style.position = 'sticky';
      panel.style.top = '8px';
      panel.style.alignSelf = 'start';
      panel.id = panel.id || 'ah-filters-panel';
    }
    var anchorNode = firstCard ? firstCard : (filterRoot.nextSibling || null);
    if (firstCard && firstCard.parentNode) firstCard.parentNode.insertBefore(row, firstCard);
    else if (main) main.insertBefore(row, main.firstChild);
  }

  /* ---------------------------------------------------------------------
     10 / 13 / 15 - a clean link, the match count, and a grid or list switch
     --------------------------------------------------------------------- */
  /* The bar belongs to the catalogue: a clean link, a match count and a grid or
     list switch are about a list of cars being browsed. A car page also carries
     a grid - the similar cars, and the recently viewed strip - and the bar used
     to land above whichever card came first, saying "0 cars match" in the middle
     of a section that was not a search. */
  var isCatalogue = !!document.querySelector('.pagination, .filters, .filters-actions, .toolbar-count');
  if (firstCard && firstCard.parentNode && isCatalogue) {
    var bar = document.createElement('div');
    bar.className = 'ah-row';
    bar.id = 'ah-bar';

    /* 105: a link with no filter state on it. The address bar carries every
       filter, so a shared URL is a search someone else did not ask for; this
       copies the page without the query. A clipboard the browser refuses is
       said out loud rather than answered with a cheerful "Copied". */
    var copyText = function (text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      }
      return Promise.resolve(legacyCopy(text));
    };
    var legacyCopy = function (text) {
      try {
        var box = document.createElement('textarea');
        box.value = text;
        box.setAttribute('readonly', '');
        box.style.position = 'fixed';
        box.style.opacity = '0';
        document.body.appendChild(box);
        box.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(box);
        return ok;
      } catch (err) {
        return false;
      }
    };
    var share = chip(T.share, 'ah-share');
    share.addEventListener('click', function () {
      var clean = location.origin + location.pathname;
      copyText(clean).then(function (ok) {
        share.textContent = (ok ? T.copied : T.copyFailed) + ' · ' + clean.replace(location.origin, '');
        share.setAttribute('data-copied', ok ? 'yes' : 'no');
        setTimeout(function () { share.textContent = T.share; share.removeAttribute('data-copied'); }, 2600);
      });
    });

    var count = document.createElement('span');
    count.className = 'ah-chip'; count.id = 'ah-count'; count.style.cursor = 'default';

    var listBtn = chip(T.list, 'ah-list');
    var gridBtn = chip(T.grid, 'ah-grid');
    function applyMode(mode) {
      document.body.classList.toggle('ah-list', mode === 'list');
      ls('ah-mode', mode);
      listBtn.setAttribute('aria-pressed', mode === 'list' ? 'true' : 'false');
      gridBtn.setAttribute('aria-pressed', mode === 'grid' ? 'true' : 'false');
    }
    listBtn.addEventListener('click', function () { applyMode('list'); });
    gridBtn.addEventListener('click', function () { applyMode('grid'); });

    bar.appendChild(share); bar.appendChild(count); bar.appendChild(listBtn); bar.appendChild(gridBtn);
    firstCard.parentNode.insertBefore(bar, firstCard);

    /* 106: the count of cars that match, not the count of cards on this page.
       The page prints twenty-four cards but the search may have found three
       thousand, so the total comes from the server's own number on the grid. */
    var grid = main.querySelector('[data-total]');
    var total = grid ? Number(grid.getAttribute('data-total')) : NaN;
    if (!isFinite(total)) total = main.querySelectorAll('.car-card').length;
    count.textContent = arDigits(total.toLocaleString('en-US')) + ' ' + T.count;
    applyMode(ls('ah-mode') === 'list' ? 'list' : 'grid');


    /* -------------------------------------------------------------------
       3 - a compare tray that holds three cars side by side
       ------------------------------------------------------------------- */
    var picked = [];
    try { picked = JSON.parse(ls('ah-compare') || '[]') || []; } catch (e) { picked = []; }
    var tray = document.createElement('div');
    tray.id = 'ah-tray';
    tray.innerHTML = '<div class="ah-row" style="margin:0"><strong>' + T.tray + '</strong>' +
      '<span id="ah-tray-count"></span><button type="button" class="ah-chip" id="ah-tray-clear">' + T.remove + '</button></div>' +
      '<div id="ah-tray-table"></div>';
    document.body.appendChild(tray);

    function dataOf(card) {
      var link = card.querySelector('h3 a') || card.querySelector('a[href^="/cars/"]');
      var price = card.querySelector('strong');
      var meta = card.querySelector('p');
      return {
        id: link ? link.getAttribute('href') : '',
        title: link ? link.textContent.trim() : '',
        price: price ? price.textContent.trim() : '',
        meta: meta ? meta.textContent.trim() : ''
      };
    }
    function paintTray() {
      tray.classList.toggle('on', picked.length > 0);
      var c = document.getElementById('ah-tray-count');
      if (c) c.textContent = ' (' + picked.length + '/3)';
      var out = ['<table><tr><th></th>' + picked.map(function (p) { return '<th>' + p.title + '</th>'; }).join('') + '</tr>'];
      out.push('<tr><th></th>' + picked.map(function (p) { return '<td><a href="' + p.id + '">' + (AR ? 'افتح' : 'Open') + '</a></td>'; }).join('') + '</tr>');
      out.push('<tr><th>' + (AR ? 'السعر' : 'Price') + '</th>' + picked.map(function (p) { return '<td>' + p.price + '</td>'; }).join('') + '</tr>');
      out.push('<tr><th>' + (AR ? 'التفاصيل' : 'Specs') + '</th>' + picked.map(function (p) { return '<td>' + p.meta + '</td>'; }).join('') + '</tr>');
      out.push('</table>');
      var t = document.getElementById('ah-tray-table');
      if (t) t.innerHTML = out.join('');
      ls('ah-compare', JSON.stringify(picked));
    }
    var clearTray = document.getElementById('ah-tray-clear');
    if (clearTray) clearTray.addEventListener('click', function () {
      picked = []; paintTray();
      document.querySelectorAll('.ah-compare-box input').forEach(function (i) { i.checked = false; });
    });
    main.querySelectorAll('.car-card').forEach(function (card) {
      var body = card.querySelector('.car-card-body') || card;
      var d = dataOf(card);
      var box = document.createElement('label');
      box.className = 'ah-compare-box';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = picked.some(function (p) { return p.id === d.id; });
      cb.addEventListener('change', function () {
        if (cb.checked) {
          if (picked.length >= 3 || picked.some(function (p) { return p.id === d.id; })) { cb.checked = false; return; }
          picked.push(d); paintTray();
        } else {
          picked = picked.filter(function (p) { return p.id !== d.id; }); paintTray();
        }
      });
      box.appendChild(cb);
      box.appendChild(document.createTextNode(' ' + T.compare));
      body.appendChild(box);
    });
    paintTray();
  }

  /* ---------------------------------------------------------------------
     12 - an empty list offers to clear the filters in one tap
     --------------------------------------------------------------------- */
  var isCatalogue = /^\/cars\/?$/.test(location.pathname) && document.querySelector('.browse');
  if (isCatalogue && main.querySelectorAll('.car-card').length === 0) {
    var empty = document.createElement('div');
    empty.className = 'ah-row'; empty.id = 'ah-empty';
    var ep = document.createElement('p'); ep.textContent = T.empty;
    var clr = chip(T.clear, 'ah-clear');
    clr.addEventListener('click', function () { location.href = '/cars'; });
    empty.appendChild(ep); empty.appendChild(clr);
    var q0 = document.querySelector('[name="q"]');
    var lab0 = q0 ? q0.closest('label') : null;
    var anchor0 = lab0 ? lab0.parentNode : null;
    if (anchor0 && anchor0.parentNode) anchor0.parentNode.insertBefore(empty, anchor0.nextSibling);
    else main.insertBefore(empty, main.firstChild);
  }

  /* ---------------------------------------------------------------------
     7 / 11 - the gallery in full screen, and a printable sheet
     --------------------------------------------------------------------- */
  var gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    var gmain = gallery.querySelector('[data-gallery-main]');
    var srcs = [];
    gallery.querySelectorAll('[data-gallery-src]').forEach(function (t) {
      srcs.push({ src: t.getAttribute('data-gallery-src'), alt: t.getAttribute('data-gallery-alt') || '' });
    });
    if (gmain && srcs.length) {
      // 102: the labels a screen reader reads come from the page language. The
      // page translator only reaches the HTML the server sent, so these three
      // are the one place the browser has to pick the words itself.
      var lbLabels = AR
        ? { prev: 'الصورة السابقة', next: 'الصورة اللي بعدها', close: 'اقفل' }
        : { prev: 'Previous photo', next: 'Next photo', close: 'Close' };
      var lb = document.createElement('div');
      lb.id = 'ah-lightbox';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.setAttribute('aria-label', AR ? 'صور العربية بالحجم الكامل' : 'Car photos, full screen');
      lb.innerHTML = '<img id="ah-lb-img" alt="">' +
        '<button type="button" id="ah-lb-prev" aria-label="' + lbLabels.prev + '">‹</button>' +
        '<button type="button" id="ah-lb-next" aria-label="' + lbLabels.next + '">›</button>' +
        '<button type="button" id="ah-lb-close" aria-label="' + lbLabels.close + '">×</button>' +
        '<div id="ah-lb-count" dir="ltr"></div>';
      document.body.appendChild(lb);
      var at = 0;
      var show = function (i) {
        at = (i + srcs.length) % srcs.length;
        var img = document.getElementById('ah-lb-img');
        img.src = srcs[at].src; img.alt = srcs[at].alt;
        // A slash is the same word in both languages, and the count is kept
        // left to right so "3 / 11" never reads as "11 / 3" on an Arabic page.
        var count = document.getElementById('ah-lb-count');
        if (count) count.textContent = (at + 1) + ' / ' + srcs.length;
      };
      gmain.addEventListener('click', function (e) {
        e.preventDefault();
        var cur = 0;
        srcs.forEach(function (s, i) { if (gmain.getAttribute('src') === s.src) cur = i; });
        show(cur); lb.classList.add('on');
      });
      document.getElementById('ah-lb-next').addEventListener('click', function () { show(at + 1); });
      document.getElementById('ah-lb-prev').addEventListener('click', function () { show(at - 1); });
      document.getElementById('ah-lb-close').addEventListener('click', function () { lb.classList.remove('on'); });
      var tx = null;
      lb.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
      lb.addEventListener('touchend', function (e) {
        if (tx === null) return;
        var dx = e.changedTouches[0].clientX - tx;
        if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1));
        tx = null;
      });
      document.addEventListener('keydown', function (e) {
        if (!lb.classList.contains('on')) return;
        if (e.key === 'ArrowRight') show(at + 1);
        if (e.key === 'ArrowLeft') show(at - 1);
        if (e.key === 'Escape') lb.classList.remove('on');
      });

      var printRow = document.createElement('div');
      printRow.className = 'ah-row';
      var printBtn = chip(T.print, 'ah-print');
      printBtn.addEventListener('click', function () { window.print(); });
      printRow.appendChild(printBtn);
      if (gallery.parentNode) gallery.parentNode.insertBefore(printRow, gallery.nextSibling);
    }
  }
})();

/* ==========================================================================
   The second pass: keyboard, print, and a few honest signs about where you
   are. Same rule as above - if the page does not have what a block needs, the
   block does nothing.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? {
    demo: 'نسخة تجريبية · بيانات وهمية', back: 'رجوع للنتائج', print: 'اطبع',
    search: 'بحث', skeleton: 'بيحمّل…'
  } : {
    demo: 'Demo build · sample data', back: 'Back to results', print: 'Print',
    search: 'Search', skeleton: 'Loading…'
  };

  var css = document.createElement('style');
  css.id = 'ah-ui2-css';
  css.textContent =
    /* 273: a focus ring that survives both themes */
    'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,' +
    '[tabindex]:focus-visible{outline:3px solid #ffb703!important;outline-offset:2px!important;border-radius:6px}' +
    /* 276: the skeleton the grid shows while the next page arrives */
    '.ah-skel{border-radius:14px;background:linear-gradient(90deg,#e8eef5 25%,#f4f8fc 37%,#e8eef5 63%);' +
    'background-size:400% 100%;animation:ah-shimmer 1.2s ease-in-out infinite;min-height:210px;margin:0 0 14px}' +
    '@keyframes ah-shimmer{0%{background-position:100% 0}100%{background-position:0 0}}' +
    /* 308: the demo badge */
    '.ah-demo-badge{display:inline-flex;align-items:center;gap:6px;border:1px dashed #ffb703;color:#7a4b00;' +
    'background:#fff7e0;border-radius:999px;padding:3px 10px;font:12px system-ui,sans-serif;margin-inline-start:10px;' +
    /* it must stay one line: wrapped, it grew taller than the header and was clipped */
    'white-space:nowrap;flex:0 0 auto' +
    /* 299 / 300: print */
    '@media (max-width:1200px){.ah-demo-badge{display:none}}' +
    '@media print{header,footer,nav,.skip-link,.ah-row,#ah-tray,#ah-lightbox,.ah-demo-badge{display:none!important}' +
    'a[href]:after{content:""}body{background:#fff;color:#000}}';
  document.head.appendChild(css);

  /* 274: arrow keys walk the car grid, Home and End jump to the ends */
  var cards = Array.prototype.slice.call(document.querySelectorAll('.car-card'));
  if (cards.length) {
    cards.forEach(function (card, i) {
      var link = card.querySelector('h3 a') || card.querySelector('a');
      if (!link) return;
      if (!link.hasAttribute('data-ah-card')) link.setAttribute('data-ah-card', String(i));
    });
    var links = Array.prototype.slice.call(document.querySelectorAll('[data-ah-card]'));
    function focusAt(i) {
      var n = links.length;
      if (!n) return;
      var k = (i + n) % n;
      links[k].focus();
      if (links[k].scrollIntoView) links[k].scrollIntoView({ block: 'center' });
    }
    /* 110: the arrow keys have to follow the grid the reader is looking at.
       The catalogue is two columns on a laptop, one in list mode and three or
       four on a wide screen, so a fixed row length sent Down to the wrong car.
       And on an Arabic page the next car is to the left, so Right is previous. */
    function columnCount() {
      var grid = document.querySelector('.car-grid');
      if (!grid) return 1;
      var template = getComputedStyle(grid).gridTemplateColumns || '';
      var n = template.split(' ').filter(function (part) { return part && part !== 'none'; }).length;
      return Math.max(1, n);
    }
    var rtl = getComputedStyle(document.documentElement).direction === 'rtl';
    var nextKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    var prevKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t || !t.hasAttribute || !t.hasAttribute('data-ah-card')) return;
      var i = Number(t.getAttribute('data-ah-card'));
      var cols = columnCount();
      if (e.key === nextKey) { focusAt(i + 1); e.preventDefault(); }
      else if (e.key === prevKey) { focusAt(i - 1); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { focusAt(i + cols); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { focusAt(i - cols); e.preventDefault(); }
      else if (e.key === 'Home') { focusAt(0); e.preventDefault(); }
      else if (e.key === 'End') { focusAt(links.length - 1); e.preventDefault(); }
    });
  }

  /* 276: a skeleton while the next page of cars is on its way */
  var pager = document.querySelector('.pagination');
  var mainEl = document.querySelector('main.page') || document.querySelector('main');
  if (pager && mainEl) {
    pager.addEventListener('click', function (e) {
      var btn = e.target.closest('a.page-btn, button.page-btn');
      if (!btn) return;
      var wrap = document.createElement('div');
      wrap.className = 'ah-skel-wrap';
      wrap.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 3; i++) {
        var sk = document.createElement('div');
        sk.className = 'ah-skel';
        wrap.appendChild(sk);
      }
      mainEl.appendChild(wrap);
      var clear = function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); };
      setTimeout(clear, 4000);
      window.addEventListener('pageshow', clear);
    });
  }

  /* 294 / 295: remember the filtered list, and offer a way back to it */
  if (/^\/cars/.test(location.pathname) && location.pathname === '/cars') {
    try { sessionStorage.setItem('ah-last-list', location.pathname + location.search); } catch (e) {}
  }
  if (/^\/cars\/\d+/.test(location.pathname)) {
    var last = null;
    try { last = sessionStorage.getItem('ah-last-list'); } catch (e) { last = null; }
    var back = document.createElement('a');
    back.className = 'ah-chip';
    back.id = 'ah-back';
    back.textContent = '← ' + T.back;
    back.href = last || '/cars';
    var h1 = document.querySelector('main h1') || document.querySelector('main');
    if (h1 && h1.parentNode) h1.parentNode.insertBefore(back, h1);
  }

  /* 298: the slash key jumps to the search box */
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    var q = document.querySelector('[name="q"]');
    if (q) { q.focus(); q.select && q.select(); e.preventDefault(); }
  });

  /* 299: a print button on the pages where a printout makes sense */
  var printable = /^\/cars(\/\d+)?$/.test(location.pathname);
  if (printable && !document.getElementById('ah-print-any')) {
    var row = document.createElement('div');
    row.className = 'ah-row';
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ah-chip'; b.id = 'ah-print-any'; b.textContent = '🖨 ' + T.print;
    b.addEventListener('click', function () { window.print(); });
    row.appendChild(b);
    var anchor = document.querySelector('main h1') || mainEl;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling);
  }
})();

/* ==========================================================================
   The third pass: what a visitor can find out without asking. A search that
   shows what it matched, a short first-run tour, a help panel for the page you
   are on, the keys the app listens to, and a tap-target audit behind ?audit=1.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? {
    tour1: 'دور على عربيتك من هنا: الماركة والفرع والسعر.', tour2: 'افتح أي عربية تشوف الصور والمواصفات.',
    tour3: 'قارن لحد ٣ عربيات، أو احجز تست درايف.', next: 'التالي', skip: 'تخطى', done: 'تمام',
    help: 'مساعدة الصفحة', keys: 'المفاتيح', close: 'إغلاق', matched: 'نتيجة فيها',
    audit: 'أهداف صغيرة (أقل من ٤٠ بكسل)'
  } : {
    tour1: 'Find your car here: brand, branch, price.', tour2: 'Open any car for photos and specs.',
    tour3: 'Compare up to three, or book a test drive.', next: 'Next', skip: 'Skip', done: 'Done',
    help: 'Page help', keys: 'Keys', close: 'Close', matched: 'results match',
    audit: 'Small tap targets (under 40px)'
  };

  var css = document.createElement('style');
  css.id = 'ah-ui3-css';
  css.textContent =
    '.ah-hl{background:#fff1a8;border-radius:3px;padding:0 2px}' +
    '#ah-tour{position:fixed;inset:0;z-index:90;background:rgba(6,12,20,.72);display:flex;align-items:center;justify-content:center;padding:18px}' +
    '#ah-tour .ah-card{background:#fff;color:#12202e;border-radius:16px;max-width:420px;padding:18px 20px;font:15px/1.7 system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.35)}' +
    '#ah-tour h3{margin:0 0 8px;font-size:18px}' +
    '#ah-tour .ah-row{margin:14px 0 0}' +
    '.ah-panel{position:fixed;inset-inline-end:16px;bottom:16px;z-index:95;background:#fff;color:#12202e;border:1px solid #cfd8e3;' +
    'border-radius:14px;padding:14px 16px;max-width:340px;font:14px/1.7 system-ui,sans-serif;box-shadow:0 12px 34px rgba(10,20,35,.18)}' +
    '.ah-panel h4{margin:0 0 6px;font-size:15px}' +
    '.ah-panel ul{margin:6px 0 0;padding-inline-start:18px}' +
    '.ah-panel kbd{background:#eef3f8;border:1px solid #cfd8e3;border-radius:5px;padding:0 5px;font:12px ui-monospace,monospace}';
  document.head.appendChild(css);

  /* 297: show what the search matched */
  var q = new URLSearchParams(location.search).get('q');
  if (q && q.trim().length > 1) {
    var needle = q.trim();
    var marked = 0;
    document.querySelectorAll('.car-card h3 a, .car-card p').forEach(function (el) {
      if (!el || !el.textContent) return;
      var text = el.textContent;
      var at = text.toLowerCase().indexOf(needle.toLowerCase());
      if (at < 0) return;
      var before = text.slice(0, at), hit = text.slice(at, at + needle.length), after = text.slice(at + needle.length);
      el.innerHTML = '';
      el.appendChild(document.createTextNode(before));
      var mark = document.createElement('mark');
      mark.className = 'ah-hl'; mark.textContent = hit;
      el.appendChild(mark);
      el.appendChild(document.createTextNode(after));
      marked += 1;
    });
    if (marked) {
      var note = document.createElement('div');
      note.className = 'ah-row';
      note.id = 'ah-match-note';
      note.style.font = '13px system-ui';
      note.textContent = marked + ' ' + T.matched + ' «' + needle + '»';
      var firstCard = document.querySelector('.car-card');
      if (firstCard && firstCard.parentNode) firstCard.parentNode.insertBefore(note, firstCard);
    }
  }

  /* 303: a first-run tour, once, on the catalogue */
  var isCars = location.pathname === '/cars';
  var seenTour = null;
  try { seenTour = localStorage.getItem('ah-tour-done'); } catch (e) { seenTour = '1'; }
  if (isCars && !seenTour) {
    var steps = [T.tour1, T.tour2, T.tour3], at = 0;
    var tour = document.createElement('div');
    tour.id = 'ah-tour';
    tour.innerHTML = '<div class="ah-card"><h3>' + (AR ? 'جولة سريعة' : 'A quick tour') + '</h3>' +
      '<p id="ah-tour-text"></p><div class="ah-row"><button type="button" class="ah-chip" id="ah-tour-next">' + T.next +
      '</button><button type="button" class="ah-chip" id="ah-tour-skip">' + T.skip + '</button></div></div>';
    document.body.appendChild(tour);
    var paint = function () {
      var el = document.getElementById('ah-tour-text');
      if (el) el.textContent = steps[at];
      var b = document.getElementById('ah-tour-next');
      if (b) b.textContent = at === steps.length - 1 ? T.done : T.next;
    };
    paint();
    var closeTour = function () {
      try { localStorage.setItem('ah-tour-done', '1'); } catch (e) {}
      if (tour.parentNode) tour.parentNode.removeChild(tour);
    };
    document.getElementById('ah-tour-next').addEventListener('click', function () {
      if (at >= steps.length - 1) { closeTour(); return; }
      at += 1; paint();
    });
    document.getElementById('ah-tour-skip').addEventListener('click', closeTour);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeTour(); });
  }

  /* 304 / 305: the help panel for this page, and the keys it listens to */
  var HELP = AR ? {
    '/': 'الصفحة الرئيسية: الفروع والخدمات والسيارات المتاحة.',
    '/cars': 'كل السيارات. الفلاتر على الشمال، وتقدر ترتب أو تقارن ٣ عربيات.',
    '/login': 'الدخول. حسابات الديمو مكتوبة فوق النموذج.',
    '/account': 'حسابك: حجوزات التست درايف وعربياتك وخدماتها.',
    '/staff': 'لوحة الموظفين: المخزون والحجوزات والمبيعات.'
  } : {
    '/': 'Home: branches, services and the cars in stock.',
    '/cars': 'Every car. Filters on the left, sort, and compare up to three.',
    '/login': 'Sign in. The demo accounts are listed above the form.',
    '/account': 'Your account: test drives, your cars and their service.',
    '/staff': 'Staff dashboard: stock, bookings and sales.'
  };
  var page = location.pathname.replace(/\/$/, '') || '/';
  var helpText = HELP[page] || (page.indexOf('/cars/') === 0 ? (AR ? 'صفحة عربية: صور، مواصفات، حاسبة تقسيط، وحجز تست درايف.' : 'A car page: photos, specs, an instalment estimate and a test-drive booking.') : null);
  if (helpText) {
    var row = document.createElement('div');
    row.className = 'ah-row';
    var helpBtn = document.createElement('button');
    helpBtn.type = 'button'; helpBtn.className = 'ah-chip'; helpBtn.id = 'ah-help'; helpBtn.textContent = '؟ ' + T.help;
    row.appendChild(helpBtn);
    var mainEl = document.querySelector('main h1') || document.querySelector('main');
    if (mainEl && mainEl.parentNode) mainEl.parentNode.insertBefore(row, mainEl.nextSibling);

    var panel = null;
    helpBtn.addEventListener('click', function () {
      if (panel) { panel.parentNode.removeChild(panel); panel = null; return; }
      panel = document.createElement('div');
      panel.className = 'ah-panel';
      panel.id = 'ah-help-panel';
      panel.innerHTML = '<h4>' + T.help + '</h4><p>' + helpText + '</p>' +
        '<h4 style="margin-top:10px">' + T.keys + '</h4><ul>' +
        '<li><kbd>/</kbd> ' + (AR ? 'يروح لخانة البحث' : 'jump to search') + '</li>' +
        '<li><kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> ' + (AR ? 'تمشي بين العربيات' : 'walk the car grid') + '</li>' +
        '<li><kbd>Esc</kbd> ' + (AR ? 'يقفل أي نافذة' : 'close any panel') + '</li></ul>' +
        '<button type="button" class="ah-chip" id="ah-help-close">' + T.close + '</button>';
      document.body.appendChild(panel);
      document.getElementById('ah-help-close').addEventListener('click', function () {
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = null;
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel && panel.parentNode) {
        panel.parentNode.removeChild(panel); panel = null;
      }
    });
  }

  /* 272: a tap-target audit, only when asked for with ?audit=1 */
  if (/[?&]audit=1/.test(location.search)) {
    var small = [];
    document.querySelectorAll('a,button,input,select,[role="button"]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.height < 40 || r.width < 40) small.push({ tag: el.tagName, text: (el.textContent || el.value || '').trim().slice(0, 28), w: Math.round(r.width), h: Math.round(r.height) });
    });
    var box = document.createElement('div');
    box.className = 'ah-panel';
    box.id = 'ah-audit';
    box.innerHTML = '<h4>' + T.audit + ' (' + small.length + ')</h4><ul>' +
      small.slice(0, 20).map(function (s) { return '<li>' + s.tag + ' · ' + s.text + ' · ' + s.w + '×' + s.h + '</li>'; }).join('') +
      '</ul>';
    document.body.appendChild(box);
    window.ahAudit = small;
  }
})();

/* ==========================================================================
   The fourth pass: where you are, numbers that line up, and an honest check
   that no list is empty when the demo data says it should not be.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  // A path segment is not a page title: "/login" must not appear in a breadcrumb
  // as "login". Every page this site has is named here.
  var PAGES = AR
    ? { cars: 'السيارات', login: 'تسجيل الدخول', register: 'حساب جديد', account: 'حسابي',
        password: 'كلمة السر', sessions: 'الأجهزة المسجّلة', branch: 'الفرع', offline: 'بدون إنترنت',
        staff: 'لوحة الموظفين', inventory: 'المخزون', count: 'الجرد', guide: 'دلائل الاستخدام',
        admin: 'مدير', manager: 'مدير فرع', employee: 'موظف مبيعات', demo: 'جولة للقراءة بس' }
    : { cars: 'Cars', login: 'Log in', register: 'Create account', account: 'My account',
        password: 'Password', sessions: 'Signed-in devices', branch: 'Branch', offline: 'Offline',
        staff: 'Staff', inventory: 'Inventory', count: 'Stock count', guide: 'Training notes',
        admin: 'Admin', manager: 'Manager', employee: 'Sales employee', demo: 'Read-only tour' };
  var T = AR ? { home: 'الرئيسية', cars: 'السيارات', here: 'أنت هنا', emptyList: 'قائمة فاضية' }
             : { home: 'Home', cars: 'Cars', here: 'You are here', emptyList: 'empty list' };

  var css = document.createElement('style');
  css.id = 'ah-ui4-css';
  css.textContent =
    /* 280: Arabic-Indic digits keep their own width everywhere */
    'body{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1,"lnum" 0}' +
    '.car-card strong,.pill,td,th,time{font-variant-numeric:tabular-nums}' +
    /* 292: the breadcrumb */
    '.ah-crumbs{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:13px system-ui,sans-serif;color:#5b6b7c;margin:6px 0 2px}' +
    '.ah-crumbs a{color:#1a5fb4;text-decoration:none}' +
    '.ah-crumbs a:hover{text-decoration:underline}' +
    '.ah-crumbs span[aria-current]{color:#12202e;font-weight:600}';
  document.head.appendChild(css);

  /* 292: a breadcrumb built from the path, on every page but the home page */
  /**
   * 292: the trail from the address, as [home, ...the segments].
   *
   * Two neighbours with the same name say nothing - the page's own name twice in
   * a row - and an address the page list does not know falls back to the page's
   * heading, so that is easy to produce. The second one is dropped.
   */
  function crumbTrail(parts, PAGES, T, heading) {
    var trail = [{ label: T.home, href: '/' }];
    var running = '';
    parts.forEach(function (p, i) {
      running += '/' + p;
      var label = PAGES[p];
      if (i === 0 && p === 'cars') label = T.cars;
      else if (!label) label = /^\d+$/.test(p) && !heading ? '#' + p : (heading || p.replace(/-/g, ' '));
      trail.push({ label: label, href: running });
    });
    return trail.filter(function (crumb, i) {
      return i === 0 || crumb.label !== trail[i - 1].label;
    });
  }

  var path = location.pathname.replace(/\/+$/, '');
  // An error page is not a place in the site: a dead address has no trail, and
  // spelling the slug out put an English line on the Arabic 404.
  var onErrorPage = !!document.querySelector('.error-page');
  if (path && path !== '/' && !onErrorPage && !document.querySelector('.ah-crumbs')) {
    var parts = path.split('/').filter(Boolean);
    var crumbs = document.createElement('nav');
    crumbs.className = 'ah-crumbs';
    crumbs.setAttribute('aria-label', T.here);
    var h1El = document.querySelector('main h1');
    var heading = h1El ? h1El.textContent.trim().slice(0, 40) : '';
    var trail = crumbTrail(parts, PAGES, T, heading);
    var html = '';
    trail.forEach(function (crumb, i) {
      if (i) html += ' <span aria-hidden="true">›</span> ';
      html += (i === trail.length - 1)
        ? '<span aria-current="page">' + crumb.label + '</span>'
        : '<a href="' + crumb.href + '">' + crumb.label + '</a>';
    });
    crumbs.innerHTML = html;
    var mainEl = document.querySelector('main.page') || document.querySelector('main');
    if (mainEl) mainEl.insertBefore(crumbs, mainEl.firstChild);
  }

  /* 65: the console's menu opens on a tap instead of filling the first screen */
  document.querySelectorAll('[data-side-toggle]').forEach(function (btn) {
    var nav = document.getElementById(btn.getAttribute('aria-controls'));
    if (!nav) return;
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  /* 60: the reset takes a moment, so the button says it is working */
  document.querySelectorAll('[data-reset-form]').forEach(function (form) {
    form.addEventListener('submit', function () {
      var btn = form.querySelector('[data-reset-button]');
      if (!btn) return;
      setTimeout(function () {
        btn.disabled = true;
        btn.textContent = document.documentElement.lang === 'ar' ? 'بيتم الضبط…' : 'Resetting…';
      }, 0);
    });
  });

  /* 58: the one-page tour prints on demand, and the sheet is the page */
  document.querySelectorAll('[data-print]').forEach(function (btn) {
    btn.addEventListener('click', function () { window.print(); });
  });

  /* 260: ask the page for its numbers again. The page counts them on every
     request, so a reload is the refresh, and the "Data as of" line above the
     cards moves to the time they were counted. */
  document.querySelectorAll('[data-refresh]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      btn.disabled = true;
      window.location.reload();
    });
  });

  /* 309: the audit also says which lists are empty, so a broken page is loud */
  if (/[?&]audit=1/.test(location.search) && window.ahAudit) {
    var empties = [];
    document.querySelectorAll('ul, ol, tbody, .car-grid').forEach(function (list) {
      var items = list.querySelectorAll('li, tr, .car-card');
      if (items.length === 0 && list.offsetParent !== null) {
        empties.push((list.className || list.tagName).toString().slice(0, 30));
      }
    });
    var box = document.getElementById('ah-audit');
    if (box) {
      var line = document.createElement('p');
      line.id = 'ah-audit-empty';
      line.textContent = T.emptyList + ': ' + (empties.length ? empties.join(', ') : '0');
      box.appendChild(line);
    }
    window.ahEmptyLists = empties;
  }
})();

/* ==========================================================================
   The fifth pass: long tables on a laptop and on a phone. A header that stays
   put, a card layout under 720px, a column chooser, a density switch, and
   print rules that keep a report readable on paper.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? { columns: 'الأعمدة', density: 'كثافة الصفوف', compact: 'مضغوط', comfy: 'مريح', all: 'الكل' }
             : { columns: 'Columns', density: 'Row density', compact: 'Compact', comfy: 'Comfortable', all: 'All' };

  var tables = document.querySelectorAll('table.data');
  if (!tables.length) return;

  var css = document.createElement('style');
  css.id = 'ah-tables-css';
  css.textContent =
    /* 287: the header stays put while the rows scroll */
    'table.data thead th{position:sticky;top:0;z-index:2;background:#fff;box-shadow:inset 0 -1px 0 #d7e0ea}' +
    'html[data-theme="dark"] table.data thead th{background:#0f1b28}' +
    /* 290: two row densities */
    'body.ah-compact table.data td,body.ah-compact table.data th{padding-top:3px!important;padding-bottom:3px!important;font-size:13px}' +
    /* 289: a hidden column stays hidden after a reload */
    'table.data .ah-col-off{display:none}' +
    /* 288: on a phone every row becomes its own card */
    '@media (max-width:720px){' +
    'table.data{display:block;border:0}table.data thead{display:none}' +
    'table.data tbody{display:block}' +
    'table.data tr{display:block;border:1px solid #d7e0ea;border-radius:12px;margin:0 0 10px;padding:8px 10px;background:#fff}' +
    'table.data td{display:flex;justify-content:space-between;gap:10px;border:0!important;padding:4px 0!important}' +
    'table.data td::before{content:attr(data-label);font-weight:600;color:#5b6b7c;flex:0 0 45%}' +
    '}' +
    /* 42: a report that prints properly */
    '@media print{' +
    'table.data{width:100%;border-collapse:collapse;font-size:11px}' +
    'table.data thead{display:table-header-group}' +
    'table.data tr{page-break-inside:avoid}' +
    'table.data th,table.data td{border:1px solid #bbb!important;padding:3px 5px!important}' +
    '.card,.panel{box-shadow:none!important;border:1px solid #ccc!important}' +
    '}';
  document.head.appendChild(css);

  /* 288: give every cell the name of its column, so the phone layout can label it */
  Array.prototype.forEach.call(tables, function (table) {
    var heads = table.querySelectorAll('thead th');
    if (!heads.length) return;
    var labels = Array.prototype.map.call(heads, function (th) { return th.textContent.trim(); });
    table.querySelectorAll('tbody tr').forEach(function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, i) {
        if (!td.hasAttribute('data-label') && labels[i]) td.setAttribute('data-label', labels[i]);
      });
    });
  });

  /* 289 / 290: one small toolbar above the first table */
  var first = tables[0];
  /* A short, fixed list - the difference list of a stock count - asks for no
     density or column controls: the pill would be a control with nothing to do. */
  if (first && first.hasAttribute('data-no-tools')) first = null;
  if (first && first.parentNode && !document.getElementById('ah-table-tools')) {
    var tools = document.createElement('div');
    tools.className = 'ah-row';
    tools.id = 'ah-table-tools';

    var density = document.createElement('button');
    density.type = 'button'; density.className = 'ah-chip'; density.id = 'ah-density';
    var compact = false;
    try { compact = localStorage.getItem('ah-compact') === '1'; } catch (e) { compact = false; }
    var paintDensity = function () {
      document.body.classList.toggle('ah-compact', compact);
      density.textContent = T.density + ': ' + (compact ? T.compact : T.comfy);
      density.setAttribute('aria-pressed', compact ? 'true' : 'false');
    };
    density.addEventListener('click', function () {
      compact = !compact;
      try { localStorage.setItem('ah-compact', compact ? '1' : '0'); } catch (e) {}
      paintDensity();
    });
    paintDensity();
    tools.appendChild(density);

    var colsBtn = document.createElement('button');
    colsBtn.type = 'button'; colsBtn.className = 'ah-chip'; colsBtn.id = 'ah-cols';
    colsBtn.textContent = T.columns;
    var panel = document.createElement('div');
    panel.className = 'ah-panel';
    panel.id = 'ah-cols-panel';
    panel.style.display = 'none';
    var heads = first.querySelectorAll('thead th');
    var hidden = [];
    try { hidden = JSON.parse(localStorage.getItem('ah-cols-off') || '[]') || []; } catch (e) { hidden = []; }
    var paintCols = function () {
      Array.prototype.forEach.call(first.querySelectorAll('tr'), function (tr) {
        Array.prototype.forEach.call(tr.children, function (cell, i) {
          cell.classList.toggle('ah-col-off', hidden.indexOf(i) >= 0);
        });
      });
      try { localStorage.setItem('ah-cols-off', JSON.stringify(hidden)); } catch (e) {}
    };
    panel.innerHTML = '<h4>' + T.columns + '</h4>';
    Array.prototype.forEach.call(heads, function (th, i) {
      var label = document.createElement('label');
      label.style.display = 'block';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = hidden.indexOf(i) < 0;
      cb.addEventListener('change', function () {
        if (cb.checked) hidden = hidden.filter(function (x) { return x !== i; });
        else if (hidden.indexOf(i) < 0) hidden.push(i);
        paintCols();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(' ' + th.textContent.trim()));
      panel.appendChild(label);
    });
    var all = document.createElement('button');
    all.type = 'button'; all.className = 'ah-chip'; all.id = 'ah-cols-all'; all.textContent = T.all;
    all.addEventListener('click', function () {
      hidden = []; paintCols();
      panel.querySelectorAll('input').forEach(function (cb) { cb.checked = true; });
    });
    panel.appendChild(all);
    colsBtn.addEventListener('click', function () {
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    });
    tools.appendChild(colsBtn);
    document.body.appendChild(panel);
    first.parentNode.insertBefore(tools, first);
    paintCols();
  }
})();

/* ==========================================================================
   The fifth pass: a confirmation in the app's own clothes.

   The browser's confirm() box cannot be styled, cannot be read by a screen
   reader as part of the page, and says nothing about what is about to happen.
   Any form that carries data-confirm now asks in a dialog that belongs to this
   site: the message names the thing, and Cancel is the safe default.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR
    ? { title: 'متأكد؟', yes: 'آه، كمّل', no: 'لأ، رجّعني', close: 'اقفل' }
    : { title: 'Are you sure?', yes: 'Yes, continue', no: 'No, take me back', close: 'Close' };

  var css = document.createElement('style');
  css.id = 'ah-ui5-css';
  css.textContent =
    '.ah-modal{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(9,18,30,.55);padding:16px}' +
    '.ah-modal-card{background:var(--card,#fff);color:inherit;border-radius:16px;max-width:420px;width:100%;' +
    'padding:22px;box-shadow:0 24px 60px rgba(9,18,30,.35);font:15px system-ui,sans-serif}' +
    '.ah-modal-card h2{margin:0 0 8px;font-size:18px}' +
    '.ah-modal-card p{margin:0 0 18px;line-height:1.6}' +
    '.ah-modal-actions{display:flex;gap:10px;justify-content:flex-start;flex-wrap:wrap}' +
    '.ah-modal-actions .btn{min-height:40px}' +
    '.ah-modal-no{background:#1f5eff;color:#fff;border:0}' +
    '.ah-modal-yes{background:transparent;border:1px solid #c62828;color:#c62828}';
  document.head.appendChild(css);

  function ask(message, onYes) {
    var wrap = document.createElement('div');
    wrap.className = 'ah-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'ah-modal-title');
    wrap.innerHTML =
      '<div class="ah-modal-card">' +
      '<h2 id="ah-modal-title"></h2><p></p>' +
      '<div class="ah-modal-actions">' +
      '<button type="button" class="btn ah-modal-no"></button>' +
      '<button type="button" class="btn ah-modal-yes"></button>' +
      '</div></div>';
    wrap.querySelector('h2').textContent = T.title;
    wrap.querySelector('p').textContent = message;
    var no = wrap.querySelector('.ah-modal-no');
    var yes = wrap.querySelector('.ah-modal-yes');
    no.textContent = T.no;
    yes.textContent = T.yes;
    document.body.appendChild(wrap);
    no.focus();

    function close() {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    no.addEventListener('click', close);
    yes.addEventListener('click', function () {
      close();
      onYes();
    });
  }

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || form.nodeName !== 'FORM') return;
    var message = form.getAttribute('data-confirm');
    if (!message) return;
    if (form.dataset.ahConfirmed === 'yes') return;
    e.preventDefault();
    ask(message, function () {
      form.dataset.ahConfirmed = 'yes';
      if (form.requestSubmit) form.requestSubmit();
      else form.submit();
    });
  }, true);
})();

/* A spin through a car's frames: the slider moves the picture, and dragging the
   picture moves the slider. Nothing else on the page depends on it. */
document.querySelectorAll('[data-spin]').forEach((viewer) => {
  const frames = JSON.parse(viewer.getAttribute('data-frames') || '[]');
  const image = viewer.querySelector('[data-spin-frame]');
  const range = viewer.querySelector('[data-spin-range]');
  const counter = viewer.querySelector('[data-spin-count]');
  if (!image || !range || frames.length < 2) return;

  const show = (index) => {
    const at = Math.max(0, Math.min(frames.length - 1, Number(index) || 0));
    image.src = frames[at];
    range.value = String(at);
    if (counter) counter.textContent = `${at + 1} / ${frames.length}`;
  };

  range.addEventListener('input', () => show(range.value));

  let dragging = false;
  let startedAt = 0;
  let startedIndex = 0;
  viewer.addEventListener('pointerdown', (event) => {
    if (event.target === range) return;
    dragging = true;
    startedAt = event.clientX;
    startedIndex = Number(range.value) || 0;
    viewer.setPointerCapture(event.pointerId);
  });
  viewer.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const steps = Math.round((event.clientX - startedAt) / 24);
    show(startedIndex - steps);
  });
  const stop = () => { dragging = false; };
  viewer.addEventListener('pointerup', stop);
  viewer.addEventListener('pointercancel', stop);
});

/* ------------------------------------------------------------------ install
 * The offer to put the site on a phone home screen. The browser fires
 * beforeinstallprompt when the site can be installed; the prompt below is
 * revealed once, and either choice is remembered for good:
 *   - install: the browser's own sheet appears, and the prompt is not shown again
 *   - not now: the prompt is not shown again either, which is what "for good" means
 * A visitor in the installed app never sees it, and neither does a desktop
 * browser that cannot install.
 */
(function () {
  const panel = document.querySelector('[data-install-prompt]');
  if (!panel) return;
  const KEY = 'autohub-install';
  let remembered = null;
  try { remembered = window.localStorage.getItem(KEY); } catch (error) { remembered = null; }
  const installed = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (installed || remembered) return;

  let deferred = null;
  const store = (value) => {
    try { window.localStorage.setItem(KEY, value); } catch (error) { /* private mode */ }
  };
  const remember = (value) => {
    store(value);
    panel.hidden = true;
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event;
    panel.hidden = false;
    // Shown once: the record is written now, so a visitor who ignores the offer
    // is not asked again on the next page.
    store('shown');
  });

  panel.querySelector('[data-install-accept]').addEventListener('click', async () => {
    panel.hidden = true;
    remember('accepted');
    if (deferred && deferred.prompt) await deferred.prompt();
    deferred = null;
  });

  panel.querySelector('[data-install-dismiss]').addEventListener('click', () => {
    remember('dismissed');
  });

  window.addEventListener('appinstalled', () => {
    panel.hidden = true;
    remember('installed');
  });
})();

/* 122: the copy button beside a share link. It copies the link in the field it
   names, and says so out loud when the clipboard refuses instead of pretending
   it worked. The feedback follows the page's language. */
(function () {
  var buttons = document.querySelectorAll('[data-copy-target]');
  Array.prototype.forEach.call(buttons, function (button) {
    button.addEventListener('click', function () {
      var field = document.getElementById(button.getAttribute('data-copy-target'));
      if (!field) return;
      var said = button.textContent;
      var copied = AR ? 'اتنسخ' : 'Copied';
      var failed = AR ? 'مش قادر أنسخ' : 'Copy failed';
      var finish = function (ok) {
        button.textContent = ok ? copied : failed;
        button.setAttribute('data-copied', ok ? 'yes' : 'no');
        setTimeout(function () {
          button.textContent = said;
          button.removeAttribute('data-copied');
        }, 2400);
      };
      var legacy = function () {
        try {
          field.removeAttribute('readonly');
          field.select();
          field.setSelectionRange(0, field.value.length);
          var ok = document.execCommand('copy');
          field.setAttribute('readonly', '');
          return ok;
        } catch (err) {
          return false;
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(field.value).then(function () { finish(true); }, function () { finish(legacy()); });
      } else {
        finish(legacy());
      }
    });
  });
})();

/* 124: dragging a car's photos into the order the manager wants. The tiles are
   already draggable in the markup; this moves the one being dragged in front of
   the one it was dropped on and posts the new order. The Earlier and Later
   buttons do the same thing without any of this. */
(function () {
  var grid = document.querySelector('.photo-grid');
  var form = document.getElementById('photo-order-form');
  if (!grid || !form) return;
  var dragging = null;

  grid.addEventListener('dragstart', function (event) {
    var tile = event.target.closest('[data-photo-id]');
    if (!tile) return;
    dragging = tile;
    tile.classList.add('is-dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      // Firefox needs some data set before a drag will start.
      event.dataTransfer.setData('text/plain', tile.getAttribute('data-photo-id'));
    }
  });

  grid.addEventListener('dragend', function () {
    if (dragging) dragging.classList.remove('is-dragging');
    dragging = null;
  });

  grid.addEventListener('dragover', function (event) {
    if (!dragging) return;
    var over = event.target.closest('[data-photo-id]');
    if (!over || over === dragging) return;
    event.preventDefault();
    var box = over.getBoundingClientRect();
    var after = event.clientX > box.left + box.width / 2;
    grid.insertBefore(dragging, after ? over.nextSibling : over);
  });

  grid.addEventListener('drop', function (event) {
    if (!dragging) return;
    event.preventDefault();
    var ids = Array.prototype.map.call(grid.querySelectorAll('[data-photo-id]'), function (tile) {
      return tile.getAttribute('data-photo-id');
    });
    form.querySelector('input[name="order"]').value = ids.join(',');
    form.submit();
  });
})();

/* 166: a branch picker that acts on the choice instead of waiting for a button.
   Both the site's picker and the console's carry data-branch-pick; without this
   the select looked live and changed nothing until the reader found the button
   that only appears with JavaScript off. */
(function () {
  'use strict';
  var picks = document.querySelectorAll('[data-branch-pick]');
  Array.prototype.forEach.call(picks, function (select) {
    select.addEventListener('change', function () {
      if (select.form) select.form.submit();
    });
  });
})();

/* ==========================================================================
   346: a form that is already on its way cannot be sent twice.

   A double click on Save posts the same form twice, which is how a customer ends
   up with two of the same note and how a sale gets recorded twice. The second
   submit is refused in the browser and the button goes quiet, so the person can
   see it registered. Nothing is disabled until the browser has actually started
   sending, so a form that a dialog or a validation check stops keeps its button.
   ========================================================================== */
(function () {
  'use strict';

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || form.tagName !== 'FORM') return;
    if (form.dataset.ahSending === '1') {
      event.preventDefault();
      return;
    }
    if (event.defaultPrevented) return;
    form.dataset.ahSending = '1';
    var button = form.querySelector('button[type="submit"], button:not([type])');
    if (!button) return;
    window.setTimeout(function () {
      if (form.dataset.ahSending !== '1') return;
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      form.setAttribute('aria-busy', 'true');
    }, 0);
  });

  /* Coming back with the back button leaves the form as it was sent; give it
     its button again. */
  window.addEventListener('pageshow', function () {
    Array.prototype.forEach.call(document.querySelectorAll('form[data-ah-sending]'), function (form) {
      delete form.dataset.ahSending;
      form.removeAttribute('aria-busy');
      var button = form.querySelector('button[type="submit"], button:not([type])');
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-disabled');
      }
    });
  });
})();

/* ==========================================================================
   398, 399 and 400: a photo going up from a phone.

   A phone camera writes a 3 to 6 MB picture, which takes a long time to send
   over a weak connection and often fails halfway. The page now shrinks the
   picture before it leaves the phone, shows how far the upload has got, and
   tries once more if the connection drops. Every part of it is an addition: if
   the script never runs, the form submits exactly as it always did.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? {
    shrinking: 'بنصغّر الصورة', uploading: 'بنرفع الصورة…', retrying: 'الاتصال قطع، بنحاول تاني…',
    sent: 'تم الرفع', failed: 'الرفع ما كمّلش. جرّب تاني.', again: 'جرّب تاني'
  } : {
    shrinking: 'Shrinking the photo', uploading: 'Uploading the photo…', retrying: 'The connection dropped, trying again…',
    sent: 'Uploaded', failed: 'The upload did not finish. Try again.', again: 'Try again'
  };

  /* 398: the long edge a car photo keeps. The catalogue shows a card at 400px
     and the car page at 1200px, so 1600 leaves room to zoom on a desktop and
     turns a 5 MB camera picture into a few hundred kilobytes. */
  var MAX_EDGE = 1600;
  var QUALITY = 0.85;
  /* A file already this small gains nothing from another pass through a canvas. */
  var SMALL = 300 * 1024;
  /* 399: one more try. The first attempt is the original, so two in all. */
  var TRIES = 2;
  var ACCEPTED = /^image\/(jpeg|png|webp)$/;

  function shrink(file, done) {
    var canvas = document.createElement('canvas');
    if (!ACCEPTED.test(file.type) || file.size <= SMALL || typeof canvas.toBlob !== 'function' || !window.URL) {
      return done(file);
    }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var edge = Math.max(img.naturalWidth, img.naturalHeight);
      if (edge <= MAX_EDGE) {
        URL.revokeObjectURL(url);
        return done(file);
      }
      var scale = MAX_EDGE / edge;
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(function (blob) {
        URL.revokeObjectURL(url);
        if (!blob) return done(file);
        var name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
        done(new File([blob], name, { type: 'image/jpeg' }));
      }, 'image/jpeg', QUALITY);
    };
    /* A picture the browser cannot decode goes up as it is: the server has the
       last word on what it accepts. */
    img.onerror = function () {
      URL.revokeObjectURL(url);
      done(file);
    };
    img.src = url;
  }

  /* 400: the bar. It is built the first time a photo is sent, so a page with no
     photo form never carries it. */
  function barFor(form) {
    var box = form.querySelector('.upload-progress');
    if (!box) {
      box = document.createElement('div');
      box.className = 'upload-progress';
      box.innerHTML = '<div class="upload-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
        '<span class="upload-progress-fill"></span></div><p class="upload-note small" role="status"></p>';
      form.appendChild(box);
    }
    var track = box.querySelector('.upload-progress-track');
    var fill = box.querySelector('.upload-progress-fill');
    var note = box.querySelector('.upload-note');
    return {
      note: function (text) { note.textContent = text; },
      progress: function (part) {
        var pct = Math.max(0, Math.min(100, Math.round(part * 100)));
        fill.style.width = pct + '%';
        track.setAttribute('aria-valuenow', String(pct));
      },
      reset: function () { box.remove(); }
    };
  }

  function buttonOf(form) {
    return form.querySelector('button[type="submit"], button:not([type])');
  }

  function enable(form) {
    var button = buttonOf(form);
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-disabled');
    }
    form.removeAttribute('aria-busy');
  }

  function send(form, file, attempt, ui) {
    var data = new FormData(form);
    if (file) data.set('photo', file, file.name);
    var xhr = new XMLHttpRequest();
    xhr.open('POST', form.getAttribute('action'), true);
    xhr.timeout = 120000;
    xhr.upload.onprogress = function (event) {
      if (event.lengthComputable) ui.progress(event.loaded / event.total);
    };
    function again() {
      if (attempt < TRIES) {
        ui.note(T.retrying);
        setTimeout(function () { send(form, file, attempt + 1, ui); }, 800);
        return;
      }
      ui.note(T.failed);
      enable(form);
    }
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 400) {
        /* The form posts and the server answers with a page carrying the
           result: an error keeps the person on this page with the reason, a
           success reloads so the new photo is in the grid. */
        var doc = new DOMParser().parseFromString(xhr.responseText, 'text/html');
        var flash = doc.querySelector('.flash');
        if (flash && flash.className.indexOf('flash-error') !== -1) {
          ui.note(flash.textContent.trim());
          enable(form);
          return;
        }
        ui.progress(1);
        ui.note(T.sent);
        setTimeout(function () { window.location.reload(); }, 600);
        return;
      }
      again();
    };
    xhr.onerror = again;
    xhr.ontimeout = again;
    xhr.send(data);
  }

  var forms = document.querySelectorAll('form.photo-upload');
  Array.prototype.forEach.call(forms, function (form) {
    var input = form.querySelector('input[type="file"]');
    if (!input) return;
    form.addEventListener('submit', function (event) {
      var file = input.files && input.files[0];
      /* Nothing chosen, or a file the page cannot read: the browser and then
         the server answer exactly as before. */
      if (!file || !ACCEPTED.test(file.type)) return;
      if (!window.FormData || !window.XMLHttpRequest || !window.File) return;
      event.preventDefault();
      var ui = barFor(form);
      ui.note(T.shrinking);
      var button = buttonOf(form);
      if (button) {
        button.disabled = true;
        button.setAttribute('aria-disabled', 'true');
      }
      form.setAttribute('aria-busy', 'true');
      shrink(file, function (small) {
        ui.note(T.uploading);
        send(form, small, 1, ui);
      });
    });
  });
})();

/* ==========================================================================
   A file field drawn like the rest of the form.

   The browser's own control - a grey "Choose File" button beside "No file
   chosen" - is the one piece of the interface nobody designed, and on a page of
   bordered fields it reads as unfinished. The native input stays exactly where
   it was, laid over the row and invisible, so it keeps the focus, the keyboard
   and the phone's own picker; the row is what a person sees, and it says which
   file was chosen.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? { choose: 'اختر صورة', none: 'مفيش ملف متختار' }
             : { choose: 'Choose a photo', none: 'No file chosen' };

  Array.prototype.forEach.call(document.querySelectorAll('input[type="file"]'), function (input) {
    if (input.closest('.file-row')) return;
    var row = document.createElement('span');
    row.className = 'file-row';
    var action = document.createElement('span');
    action.className = 'file-action';
    action.textContent = T.choose;
    var name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = T.none;
    input.parentNode.insertBefore(row, input);
    row.appendChild(action);
    row.appendChild(name);
    row.appendChild(input);
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      name.textContent = file ? file.name : T.none;
      row.classList.toggle('has-file', Boolean(file));
    });
  });
})();

/* ==========================================================================
   449: the schema page, filtered as you type.

   Thirty-odd tables is a wall of cards, and the person looking usually has one
   name in mind - a table, or a column they saw in a query. Typing filters the
   cards and says how many are left. Without the script the page is simply the
   whole list, which is what it was before.
   ========================================================================== */
(function () {
  'use strict';
  var input = document.querySelector('[data-schema-search]');
  if (!input) return;
  var cards = Array.prototype.slice.call(document.querySelectorAll('[data-schema-table]'));
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-schema-jump]'));
  var count = document.querySelector('[data-schema-count]');
  var total = cards.length;
  var AR = document.documentElement.lang === 'ar';

  function apply() {
    var needle = input.value.trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (card) {
      var match = !needle || (card.getAttribute('data-search') || '').indexOf(needle) !== -1;
      card.hidden = !match;
      if (match) shown += 1;
    });
    /* The jump list follows the same filter: a chip that points at a hidden card
       is a dead end. */
    chips.forEach(function (chip) {
      chip.hidden = Boolean(needle) && (chip.getAttribute('data-schema-jump') || '').indexOf(needle) === -1;
    });
    if (count) {
      count.textContent = needle
        ? (AR ? shown + ' من ' + total + ' جدول' : shown + ' of ' + total + ' tables')
        : (AR ? total + ' جدول' : total + ' tables');
    }
  }

  input.addEventListener('input', apply);
  input.addEventListener('search', apply);
})();
