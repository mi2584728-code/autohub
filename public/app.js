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
