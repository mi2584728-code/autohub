/* Small progressive enhancements. The site works without JavaScript. */
var AR = document.documentElement.lang === 'ar';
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
  box.querySelector('[data-down-out]').textContent = down + '%';
  box.querySelector('[data-years-out]').textContent = String(years);
  var amount = Math.round(monthly).toLocaleString('en-US');
  box.querySelector('[data-monthly]').textContent = AR ? amount + ' ج.م في الشهر' : 'EGP ' + amount + ' / month';
}

document.addEventListener('input', function (event) {
  var range = event.target.closest('[data-down], [data-years]');
  if (range) updateInstalment(range.closest('[data-instalment]'));
});

document.querySelectorAll('[data-instalment]').forEach(updateInstalment);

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
   Small additions to the browser side. Everything here is optional: the site
   still works with JavaScript off, and every block checks that the element it
   needs is on the page before it touches it.
   ========================================================================== */
(function () {
  'use strict';
  var AR = document.documentElement.lang === 'ar';
  var T = AR ? {
    filters: 'آخر بحث ليك', apply: 'طبّقه', clear: 'امسح الفلاتر', share: 'انسخ لينك نضيف',
    copied: 'اتنسخ', count: 'عربية مطابقة', list: 'قائمة', grid: 'شبكة',
    compare: 'قارن', tray: 'المقارنة', remove: 'شيل', print: 'اطبع الورقة',
    newest: 'الافتراضي ليك: الأحدث', empty: 'مفيش عربيات بالفلاتر دي.'
  } : {
    filters: 'Your last search', apply: 'Apply', clear: 'Clear filters', share: 'Copy a clean link',
    copied: 'Copied', count: 'cars match', list: 'List', grid: 'Grid',
    compare: 'Compare', tray: 'Compare', remove: 'Remove', print: 'Print sheet',
    newest: 'Your default: newest first', empty: 'No cars match these filters.'
  };

  /* one stylesheet for everything this block adds */
  var css = document.createElement('style');
  css.id = 'ah-extras-css';
  css.textContent =
    '.ah-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #cfd8e3;background:#fff;color:#12202e;' +
    'border-radius:999px;padding:5px 12px;font:13px system-ui,sans-serif;cursor:pointer;margin:4px 6px 4px 0}' +
    '.ah-chip:hover{background:#f2f6fb}' +
    '.ah-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0}' +
    '.ah-sticky{position:sticky;top:8px;z-index:20;background:rgba(255,255,255,.96);backdrop-filter:blur(6px);' +
    'border-radius:12px;padding:6px 8px;box-shadow:0 2px 10px rgba(10,20,35,.08)}' +
    '@media (min-width:900px){.ah-sticky{position:sticky;top:10px}}' +
    'body.ah-list .car-grid{display:block!important}' +
    'body.ah-list .car-card{display:grid;grid-template-columns:180px 1fr;gap:12px;margin-bottom:10px}' +
    'body.ah-list .car-card-media img{height:110px;object-fit:cover}' +
    '.ah-compare-box{display:flex;gap:4px;align-items:center;font:12px system-ui;color:#33475b}' +
    '#ah-tray{position:fixed;left:0;right:0;bottom:0;z-index:60;background:#0f1b28;color:#eaf2fb;' +
    'padding:10px 14px;display:none;box-shadow:0 -4px 18px rgba(0,0,0,.25)}' +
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
    '@media print{header,footer,nav,.ah-row,#ah-tray,#ah-lightbox{display:none!important}' +
    'body{background:#fff;color:#000}}';
  document.head.appendChild(css);

  function chip(text, id) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ah-chip'; b.textContent = text;
    if (id) b.id = id;
    return b;
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------------------------------------------------------------------
     2 / 5 - the last filter set, and a default sort for a returning visitor
     --------------------------------------------------------------------- */
  var form = document.querySelector('form[action="/cars"], form[action^="/cars"]');
  if (!form) {
    var cand = document.querySelectorAll('form');
    for (var fi = 0; fi < cand.length; fi++) {
      if (cand[fi].querySelector('[name="brand"]') || cand[fi].querySelector('[name="q"]')) { form = cand[fi]; break; }
    }
  }
  if (form && form.querySelector('[name="q"]')) {
    var names = ['q', 'brand', 'branch', 'fuel', 'gearbox', 'status', 'sort'];
    var hasQuery = location.search.replace('?', '').length > 0;
    var saved = null;
    try { saved = JSON.parse(store('ah-filters') || 'null'); } catch (e) { saved = null; }

    form.addEventListener('submit', function () {
      var o = {};
      names.forEach(function (n) {
        var el = form.querySelector('[name="' + n + '"]');
        if (el) o[n] = el.value;
      });
      store('ah-filters', JSON.stringify(o));
      store('ah-seen', '1');
    });

    if (saved && !hasQuery) {
      names.forEach(function (n) {
        var el = form.querySelector('[name="' + n + '"]');
        if (el && saved[n] !== undefined && saved[n] !== '') el.value = saved[n];
      });
      var row = document.createElement('div');
      row.className = 'ah-row';
      var apply = chip(T.filters + ' · ' + T.apply, 'ah-apply-filters');
      apply.addEventListener('click', function () {
        if (form.requestSubmit) form.requestSubmit(); else form.submit();
      });
      row.appendChild(apply);
      form.parentNode.insertBefore(row, form);
    }

    /* 5: a returning visitor gets newest first, once per session */
    var seen = store('ah-seen');
    if (seen && !hasQuery && !sessionStorage.getItem('ah-newest')) {
      var sortEl = form.querySelector('[name="sort"]');
      if (sortEl) {
        sessionStorage.setItem('ah-newest', '1');
        sortEl.value = sortEl.querySelector('option[value="newest"]') ? 'newest' : sortEl.value;
        if (sortEl.value === 'newest') {
          if (form.requestSubmit) form.requestSubmit(); else form.submit();
        }
      }
    }
  }

  /* ---------------------------------------------------------------------
     10 - a clean link, with no filter state in it
     --------------------------------------------------------------------- */
  if (/^\/cars/.test(location.pathname)) {
    var shareRow = document.createElement('div');
    shareRow.className = 'ah-row';
    var share = chip(T.share, 'ah-share');
    share.addEventListener('click', function () {
      var clean = location.origin + location.pathname;
      if (navigator.clipboard) navigator.clipboard.writeText(clean);
      share.textContent = T.copied + ' · ' + clean.replace(location.origin, '');
      setTimeout(function () { share.textContent = T.share; }, 2600);
    });
    shareRow.appendChild(share);
    var grid0 = document.querySelector('.car-grid');
    if (grid0 && grid0.parentNode) grid0.parentNode.insertBefore(shareRow, grid0);
  }

  /* ---------------------------------------------------------------------
     13 - how many cars match, next to the filters
     --------------------------------------------------------------------- */
  var grid = document.querySelector('.car-grid');
  if (grid) {
    var countChip = document.createElement('span');
    countChip.className = 'ah-chip';
    countChip.id = 'ah-count';
    countChip.style.cursor = 'default';
    function paintCount() {
      var n = grid.querySelectorAll('.car-card').length;
      countChip.textContent = n + ' ' + T.count;
    }
    paintCount();
    var anchor = document.querySelector('.ah-row') || grid;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(countChip, anchor);
    if (window.MutationObserver) {
      new MutationObserver(paintCount).observe(grid, { childList: true });
    }

    /* -------------------------------------------------------------------
       12 - an empty state that clears the filters in one tap
       ------------------------------------------------------------------- */
    if (grid.querySelectorAll('.car-card').length === 0) {
      var empty = document.createElement('div');
      empty.className = 'ah-row';
      empty.id = 'ah-empty';
      var p = document.createElement('p');
      p.textContent = T.empty;
      var clr = chip(T.clear, 'ah-clear');
      clr.addEventListener('click', function () { location.href = '/cars'; });
      empty.appendChild(p); empty.appendChild(clr);
      grid.parentNode.insertBefore(empty, grid);
    }

    /* -------------------------------------------------------------------
       15 - a grid / list switch that survives a reload
       ------------------------------------------------------------------- */
    var switchRow = document.createElement('div');
    switchRow.className = 'ah-row';
    var listBtn = chip(T.list, 'ah-list');
    var gridBtn = chip(T.grid, 'ah-grid');
    function applyMode(mode) {
      document.body.classList.toggle('ah-list', mode === 'list');
      store('ah-mode', mode);
      listBtn.setAttribute('aria-pressed', mode === 'list' ? 'true' : 'false');
      gridBtn.setAttribute('aria-pressed', mode === 'grid' ? 'true' : 'false');
    }
    listBtn.addEventListener('click', function () { applyMode('list'); });
    gridBtn.addEventListener('click', function () { applyMode('grid'); });
    switchRow.appendChild(listBtn); switchRow.appendChild(gridBtn);
    if (countChip.parentNode) countChip.parentNode.insertBefore(switchRow, countChip.nextSibling);
    applyMode(store('ah-mode') === 'list' ? 'list' : 'grid');

    /* -------------------------------------------------------------------
       3 - a compare tray that holds three cars side by side
       ------------------------------------------------------------------- */
    var picked = [];
    try { picked = JSON.parse(store('ah-compare') || '[]') || []; } catch (e) { picked = []; }
    var tray = document.createElement('div');
    tray.id = 'ah-tray';
    tray.innerHTML = '<div class="ah-row" style="margin:0"><strong>' + T.tray + '</strong>' +
      '<span id="ah-tray-count"></span><button type="button" class="ah-chip" id="ah-tray-clear">' + T.remove + '</button></div>' +
      '<div id="ah-tray-table"></div>';
    document.body.appendChild(tray);

    function cardData(card) {
      var link = card.querySelector('h3 a') || card.querySelector('a');
      var price = card.querySelector('strong');
      var meta = card.querySelector('p.muted');
      return {
        id: link ? link.getAttribute('href') : '',
        title: link ? link.textContent.trim() : '',
        price: price ? price.textContent.trim() : '',
        meta: meta ? meta.textContent.trim() : ''
      };
    }
    function paintTray() {
      tray.classList.toggle('on', picked.length > 0);
      document.getElementById('ah-tray-count').textContent = ' (' + picked.length + '/3)';
      var rows = ['<table><tr><th></th>' + picked.map(function (p) { return '<th>' + p.title + '</th>'; }).join('') + '</tr>'];
      rows.push('<tr><th></th>' + picked.map(function (p) { return '<td><a href="' + p.id + '">' + (AR ? 'افتح' : 'Open') + '</a></td>'; }).join('') + '</tr>');
      rows.push('<tr><th>💵</th>' + picked.map(function (p) { return '<td>' + p.price + '</td>'; }).join('') + '</tr>');
      rows.push('<tr><th>📋</th>' + picked.map(function (p) { return '<td>' + p.meta + '</td>'; }).join('') + '</tr>');
      rows.push('</table>');
      document.getElementById('ah-tray-table').innerHTML = rows.join('');
      store('ah-compare', JSON.stringify(picked));
    }
    document.getElementById('ah-tray-clear').addEventListener('click', function () {
      picked = []; paintTray();
      document.querySelectorAll('.ah-compare-box input').forEach(function (i) { i.checked = false; });
    });
    function addCompare(card) {
      var d = cardData(card);
      if (picked.length >= 3) return false;
      if (picked.some(function (p) { return p.id === d.id; })) return false;
      picked.push(d); paintTray(); return true;
    }
    grid.querySelectorAll('.car-card').forEach(function (card) {
      var body = card.querySelector('.car-card-body') || card;
      var box = document.createElement('label');
      box.className = 'ah-compare-box';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      var d = cardData(card);
      cb.checked = picked.some(function (p) { return p.id === d.id; });
      cb.addEventListener('change', function () {
        if (cb.checked) { if (!addCompare(card)) cb.checked = false; }
        else { picked = picked.filter(function (p) { return p.id !== d.id; }); paintTray(); }
      });
      box.appendChild(cb);
      box.appendChild(document.createTextNode(' ' + T.compare));
      body.appendChild(box);
    });
    paintTray();
  }

  /* ---------------------------------------------------------------------
     14 - sticky filters on a wide screen
     --------------------------------------------------------------------- */
  if (form && window.matchMedia && window.matchMedia('(min-width:900px)').matches) {
    form.classList.add('ah-sticky');
  }

  /* ---------------------------------------------------------------------
     7 - the gallery, full screen, with a swipe
     --------------------------------------------------------------------- */
  var gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    var main = gallery.querySelector('[data-gallery-main]');
    var srcs = [];
    gallery.querySelectorAll('[data-gallery-src]').forEach(function (t) {
      srcs.push({ src: t.getAttribute('data-gallery-src'), alt: t.getAttribute('data-gallery-alt') || '' });
    });
    if (main && srcs.length) {
      var lb = document.createElement('div');
      lb.id = 'ah-lightbox';
      lb.innerHTML = '<img id="ah-lb-img" alt="">' +
        '<button type="button" id="ah-lb-prev">‹</button>' +
        '<button type="button" id="ah-lb-next">›</button>' +
        '<button type="button" id="ah-lb-close">×</button>';
      document.body.appendChild(lb);
      var at = 0;
      function show(i) {
        at = (i + srcs.length) % srcs.length;
        var img = document.getElementById('ah-lb-img');
        img.src = srcs[at].src; img.alt = srcs[at].alt;
      }
      main.addEventListener('click', function (e) {
        e.preventDefault();
        var cur = 0;
        srcs.forEach(function (s, i) { if (main.getAttribute('src') === s.src) cur = i; });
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
    }
  }

  /* ---------------------------------------------------------------------
     11 - a printable spec sheet for one car
     --------------------------------------------------------------------- */
  if (document.querySelector('[data-gallery]')) {
    var printRow = document.createElement('div');
    printRow.className = 'ah-row';
    var printBtn = chip(T.print, 'ah-print');
    printBtn.addEventListener('click', function () { window.print(); });
    printRow.appendChild(printBtn);
    var g = document.querySelector('[data-gallery]');
    if (g && g.parentNode) g.parentNode.insertBefore(printRow, g.nextSibling);
  }
})();
