'use strict';
const { config } = require('./config');
const time = require('./time');
const { translateText } = require('./i18n');
/**
 * Presentation layer helpers.
 *
 * All HTML lives here (and in src/routes/*). Every value that comes from the
 * database or from a form goes through h() before it is printed, which is what
 * stops stored XSS.
 */

const carPhotos = require('./car-photos');
const { publicBase } = require('./public-url');

/**
 * A version tag for the stylesheet.
 *
 * The stylesheet is served with `max-age=3600`, so a browser that had visited
 * before a deploy kept the old rules for up to an hour: a change shipped and
 * live still looked like it had never happened. The file's modification time
 * changes on every deploy, so the address changes with it and the browser has
 * to fetch the new sheet.
 */
const ASSET_VERSION = (() => {
  try {
    const stat = require('node:fs').statSync(require('node:path').join(__dirname, '..', 'public', 'styles.css'));
    return Math.floor(stat.mtimeMs).toString(36);
  } catch {
    return '1';
  }
})();

/**
 * A photograph is served with a month of immutable caching, which is right for a
 * file that never changes - but the catalogue was re-cut for phones, so the
 * address has to change with the build or every returning visitor keeps the old
 * heavy picture. Anything under /assets/photos/ carries the build version.
 */
function versioned(url) {
  if (!url || !String(url).startsWith('/assets/photos/')) return url;
  return `${url}${String(url).includes('?') ? '&' : '?'}v=${ASSET_VERSION}`;
}

/* ---------------------------------------------------------------------------
 * Formatting
 * ------------------------------------------------------------------------- */

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function h(value) {
  return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

/**
 * The stock number, as one piece.
 *
 * "AH-0012" has a hyphen in it, and a hyphen is a legal place to break a line:
 * in the phone layout of a console table every row becomes a card, the column is
 * narrow, and the number came out as "AH-" with "0012" under it. A bdi keeps it
 * in one piece (the sheet class sets white-space: nowrap) and isolates it from the
 * Arabic around it, so the code reads the same way in both languages.
 */
function stockNo(id) {
  return `<bdi class="stock">AH-${String(id).padStart(4, '0')}</bdi>`;
}

function money(value) {
  const number = Number(value || 0);
  return `EGP ${number.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}

function fmtDateTime(value) {
  return time.formatDateTime(value);
}

function fmtDate(value) {
  return time.formatDate(value);
}

function fmtMonth(value) {
  return time.formatMonth(value);
}

/* A wall-clock value (a booked appointment, a due date) is printed as written. */
function fmtWallDateTime(value) {
  return time.formatWallDateTime(value);
}

function fmtWallDate(value) {
  return time.formatWallDate(value);
}

function todayInput() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}


/* ---------------------------------------------------------------------------
 * Icons (inline SVG, no external requests)
 * ------------------------------------------------------------------------- */

const ICONS = {
  car: '<path d="M4 14l1.8-4.6A2 2 0 0 1 7.7 8h8.6a2 2 0 0 1 1.9 1.4L20 14v4h-2.5v-1.6h-11V18H4z"/><circle cx="7.5" cy="15.5" r="1.2"/><circle cx="16.5" cy="15.5" r="1.2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l2 2M14.5 8.5l2 2"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  wrench: '<path d="M14.5 6.5a3.5 3.5 0 1 0 4.4 4.4L21 13l-8 8-2-2 8-8z"/><path d="M6.5 6.5L3 10l2 2 3.5-3.5"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  chart: '<path d="M4 20V6M4 20h16"/><path d="M8 17v-5M12 17V8M16 17v-7"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 5.6M17 20a5.6 5.6 0 0 0-2-4.3"/>',
  pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.6" cy="6" r="1"/><circle cx="3.6" cy="12" r="1"/><circle cx="3.6" cy="18" r="1"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  shield: '<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  phone: '<path d="M6 3h4l2 5-2.5 1.5a12 12 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4M6 12h9"/>',
};

function icon(name, className = '') {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------------------------------------------------------------------------
 * Small components
 * ------------------------------------------------------------------------- */

function statusPill(status) {
  const key = String(status || '').toLowerCase().replace(/\s+/g, '-');
  return `<span class="pill pill-${h(key)}">${h(status)}</span>`;
}

/**
 * A car's picture. In order: the showroom's own photo, a photograph of the same
 * model (or the same body type and colour) from the shared photo map, and the
 * generated artwork as the last resort, so no card is ever empty and a dead
 * photo link falls back to the drawing instead of a broken image.
 */
function carArt(car, className = '', { loading = 'lazy' } = {}) {
  const alt = `${car.Brand || ''} ${car.Model || ''}`.trim() || 'Car';
  const drawn = Number.isFinite(Number(car.CarID)) ? `/car-art/${h(car.CarID)}.svg` : null;
  const photo = car.PhotoUrl || carPhotos.photoFor(car);
  const src = versioned(photo) || drawn;
  if (!src) return '';
  const extra = photo ? ' car-photo' : '';
  const fallback = photo && drawn ? ` onerror="this.onerror=null;this.src='${drawn}'"` : '';
  return `<img class="car-art${extra} ${className}" src="${h(src)}" alt="${h(alt)}" width="800" height="600" loading="${loading}" decoding="async"${fallback}>`;
}

/** Photo gallery for the car page: a main picture and clickable thumbnails. */
function carGallery(car, photos) {
  const alt = `${car.Brand} ${car.Model}`;
  if (!photos || !photos.length) return `<div class="detail-art">${carArt(car)}</div>`;
  const main = photos[0];
  const thumbs =
    photos.length > 1
      ? `<div class="gallery-thumbs">${photos
          .map(
            (photo, index) => `<button type="button" class="gallery-thumb${index === 0 ? ' is-active' : ''}" data-gallery-src="${h(versioned(photo.Url))}" data-gallery-alt="${h(photo.Caption || alt)}" aria-label="Show photo ${index + 1}">
              <img src="${h(versioned(photo.Url))}" alt="" width="800" height="600" loading="lazy" decoding="async">
            </button>`,
          )
          .join('')}</div>`
      : '';
  return `<div class="gallery" data-gallery>
    <div class="detail-art">
      <img class="car-art car-photo gallery-main" src="${h(main.Url)}" alt="${h(main.Caption || alt)}" width="1200" height="750" data-gallery-main>
    </div>
    ${thumbs}
  </div>`;
}

/**
 * A spin through a car's frames: drag the slider (or the picture) and the next
 * frame shows, so a sequence of photographs reads as the car turning. Built
 * from whatever frames the page has - uploaded photographs at angles when they
 * exist, the rendered views otherwise - and only when there are enough of them
 * to be worth a control.
 */
function carSpin(frames, alt) {
  const urls = frames.map((frame) => frame.Url).filter(Boolean);
  if (urls.length < 4) return '';
  return `<div class="car-spin" data-spin data-frames="${h(JSON.stringify(urls))}">
    <img class="car-art car-photo" src="${h(urls[0])}" alt="${h(alt || '')}" width="1200" height="750" data-spin-frame>
    <div class="car-spin-control">
      <span class="car-spin-label">Spin the car</span>
      <input type="range" min="0" max="${urls.length - 1}" value="0" step="1" data-spin-range aria-label="Spin the car">
      <span class="car-spin-count" dir="ltr" data-spin-count>1 / ${urls.length}</span>
    </div>
  </div>`;
}

/**
 * How long a car has been on the floor, in whole days, or null when the record
 * has no arrival date. Stock that sits is money that sits, so the card says so
 * once a car passes sixty days.
 */
function daysInStock(car) {
  const arrival = time.isoDate(car.ArrivalDate);
  if (!arrival) return null;
  const arrived = Date.parse(`${arrival}T00:00:00`);
  if (Number.isNaN(arrived)) return null;
  // Calendar days, not elapsed milliseconds. Counting hours made the age depend
  // on the time of day and on the clocks: a car that arrived sixty days ago read
  // as sixty-one at eleven at night, because the hour the clocks went back was
  // counted and then rounded up. Rounding the midnight-to-midnight gap is right
  // in both directions.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(arrived);
  start.setHours(0, 0, 0, 0);
  return Math.round((today.getTime() - start.getTime()) / 86400000);
}

/**
 * The one line under a card's name, in parts that cannot break in half.
 *
 * At 390 the paint names and the branch names are long enough that the line was
 * breaking inside them: "أسود / أوبسيديان" reads as two colours, and "أوتو / هب
 * الإسكندرية" as two branches. Each part is now unbreakable and the line breaks
 * only between parts.
 */
function specParts(car) {
  return [
    car.BodyType ? h(car.BodyType) : '',
    h(car.Year),
    car.Color ? `${colourSwatch(car.Color)}${h(car.Color)}` : '',
    car.BranchName ? h(car.BranchName) : '',
  ].filter(Boolean);
}

/**
 * The spec line itself.
 *
 * The separator leads the part that follows it rather than trailing the one
 * before, because the line breaks between parts: with a trailing dot every line
 * ended on a lone «·» in a right-to-left column, which is what it looked like on
 * every card at 390.
 */
function specLine(car) {
  return specParts(car)
    // The dot sits in its own element: a name glued to a separator is a text node
    // the dictionary never matches, which is how "Auto Hub Cairo ·" stayed English
    // on the printed sheet.
    .map((part, index) => `<span class="nowrap">${index === 0 ? '' : '<span class="sep">&middot;</span> '}${part}</span>`)
    .join(' ');
}

function carCard(car, { eager = false } = {}) {
  // The first cards of a page are the ones a visitor waits for, so they load
  // straight away; the rest can wait until they are scrolled to.
  const notes = [];
  // 129: a car that has been through the workshop is a different proposition from
  // one that has not, and the card is where a buyer decides whether to open it.
  if (Number(car.ServiceVisits) > 0) notes.push('<span class="car-card-note">Service history</span>');
  // 130: a car that came from another branch is worth saying, because it explains
  // its mileage and its price against the branch it is sitting in now.
  // 210: a car in the workshop cannot be sold, and the card is where a buyer
  // decides whether to open it. The pill says where it is; this says what it means.
  if (car.Status === 'In Maintenance') {
    notes.push('<span class="car-card-note car-card-note-warn">In service - not for sale</span>');
  }
  if (car.CameFrom) {
    notes.push(`<span class="car-card-note"><span>From</span> <span>${h(car.CameFrom)}</span></span>`);
  }
  return `
    <article class="car-card">
      <a class="car-card-media" href="/cars/${h(car.CarID)}">
        ${carArt(car, '', { loading: eager ? 'eager' : 'lazy' })}
        <span class="car-card-status">${statusPill(car.Status)}</span>
        ${slowMover(car)}
      </a>
      <div class="car-card-body">
        <h3><a href="/cars/${h(car.CarID)}">${h(car.Brand)} ${h(car.Model)}</a></h3>
        ${notes.length ? `<p class="car-card-notes">${notes.join('')}</p>` : ''}
        <p class="muted car-card-spec">${specLine(car)}</p>
        <div class="car-card-foot">
          <strong>${money(car.Price)}</strong>
          <a class="btn btn-ghost btn-sm" href="/cars/${h(car.CarID)}">View details</a>
        </div>
      </div>
    </article>`;
}

/**
 * 116: a car's colour as a dot beside its name.
 *
 * The colours in the stock are mostly plain words with a few maker names mixed
 * in ("Rosso Corsa", "Nero Noctis", "Deep Ocean"), so the dot is matched on the
 * word it contains and anything unrecognised gets a neutral dot rather than a
 * wrong colour. The colour is written out beside it, so the dot never carries
 * the meaning alone.
 */
const COLOUR_SWATCHES = [
  [/white/i, '#f2f2ef'],
  [/silver/i, '#c8ccd1'],
  [/gr[ae]y/i, '#8b9199'],
  [/black|noctis|obsidian/i, '#1c1f24'],
  [/blue|ocean|navarra/i, '#1f5fa8'],
  [/red|rosso/i, '#b3261e'],
  [/green/i, '#2e6b3e'],
  [/beige|champagne|sand/i, '#d8c9a8'],
  [/bronze|brown/i, '#9a6a3a'],
  [/yellow|gold/i, '#e0b23c'],
  [/orange/i, '#d97706'],
  [/purple|violet/i, '#6b3fa0'],
];

function colourSwatch(colour) {
  const name = String(colour || '').trim();
  if (!name) return '';
  const found = COLOUR_SWATCHES.find(([pattern]) => pattern.test(name));
  return `<span class="swatch" style="--swatch: ${found ? found[1] : '#c9ced6'}" title="${h(name)}" aria-hidden="true"></span>`;
}

/** The badge a car earns after sixty days in stock, and nothing before that. */
function slowMover(car) {
  const days = daysInStock(car);
  if (days === null || days <= 60) return '';
  if (String(car.Status) !== 'Available') return '';
  return `<span class="car-card-age" title="${h(`${days} days in stock`)}">60+ days in stock</span>`;
}

function flashBlock(flash) {
  if (!flash) return '';
  const type = flash.type === 'error' ? 'error' : flash.type === 'info' ? 'info' : 'success';
  // One optional action, for the cases where the change can be taken back: a
  // deleted car can be restored, so the message says so and links to it.
  // A restore is a POST, so the action is a tiny form that looks like a link.
  const action = flash.action && flash.action.href
    ? ` <form method="post" action="${h(flash.action.href)}" class="inline">
        <input type="hidden" name="_csrf" value="${h(flash.action.csrf || '')}">
        <button class="flash-action" type="submit">${h(flash.action.label)}</button>
      </form>`
    : '';
  return `<div class="flash flash-${type}" role="status">${h(flash.message)}${action}</div>`;
}

/* 299: a page whose body is a list or a document can be printed as it stands.
   The print stylesheet takes the console off the page, so the button only has to
   call the browser's own print. */
/* 306: the console is server-rendered, so the data on the page is exactly as
   old as the page. Saying so takes the guesswork out of "is this figure from
   now or from this morning?".
   307: the same line carries the branch and the role, so a sales employee who
   works in two showrooms never has to guess which one they are looking at, and
   an admin sees "All branches" until they pick one. */
function pageRefreshed(ctx) {
  const user = ctx && ctx.user;
  let branch = '';
  if (user && ctx.db) {
    const chosen = ctx.session && ctx.session.staffBranch ? Number(ctx.session.staffBranch) : null;
    const wanted = user.role === 'admin' ? chosen : user.branchId;
    if (wanted) {
      const row = ctx.db.prepare('SELECT Name FROM Branch WHERE BranchID = ?').get(wanted);
      if (row) branch = row.Name;
    }
    if (!branch) branch = user.role === 'admin' ? 'All branches' : '';
  }
  const role = user ? (user.role === 'admin' ? 'Administrator' : user.role === 'manager' ? 'Manager' : 'Sales employee') : '';
  const where = [branch, role].filter(Boolean).join(' &middot; ');
  return `<p class="page-refreshed muted small">${where ? `<span class="status-where">${h(branch)} &middot; ${h(role)}</span> &middot; ` : ''}<span>Data as of</span> <strong>${h(time.formatDateTime(new Date()))}</strong></p>`;
}

function printButton() {
  return '<button class="btn btn-ghost" type="button" data-print>Print this page</button>';
}

/**
 * 260: a refresh that says when it last ran. The reports are worked out on every
 * request, so there is nothing to clear: the button asks the page again, and the
 * "Data as of" line under the header carries the time the numbers were counted.
 */
function refreshButton() {
  return '<button class="btn btn-ghost" type="button" data-refresh>Refresh</button>';
}

function emptyState(title, text = '', action = '') {
  return `<div class="empty"><p class="empty-title">${h(title)}</p>${text ? `<p class="muted">${h(text)}</p>` : ''}${action ? `<p class="empty-action">${action}</p>` : ''}</div>`;
}

function csrfField(ctx) {
  return `<input type="hidden" name="_csrf" value="${h(ctx.csrf)}">`;
}

/**
 * `unit` names what is being counted, because a page of cars should say cars
 * rather than results. The number is written the way the rest of the app writes
 * figures, with its thousands separated.
 */
function pagination(ctx, { page, pages, total, unit = 'result' }) {
  const counted = `${total.toLocaleString('en-US')} ${unit}${total === 1 ? '' : 's'}`;
  if (pages <= 1) {
    return `<p class="muted small">${counted}</p>`;
  }
  const link = (target, label, disabled) => {
    const query = { ...ctx.query, page: target };
    const search = new URLSearchParams(
      Object.entries(query).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
    ).toString();
    return `<a class="page-btn${disabled ? ' is-disabled' : ''}" href="${h(ctx.path)}?${h(search)}">${h(label)}</a>`;
  };
  return `
    <div class="pagination">
      ${link(Math.max(1, page - 1), 'Previous', page <= 1)}
      <span class="page-info">Page ${page} of ${pages} &middot; ${counted}</span>
      ${link(Math.min(pages, page + 1), 'Next', page >= pages)}
    </div>`;
}

/* ---------------------------------------------------------------------------
 * Form controls
 * ------------------------------------------------------------------------- */

function field({ label, control, error, hint }) {
  return `<label class="field${error ? ' has-error' : ''}">
      <span class="field-label">${h(label)}</span>
      ${control}
      ${hint ? `<span class="field-hint">${h(hint)}</span>` : ''}
      ${error ? `<span class="field-error">${h(error)}</span>` : ''}
    </label>`;
}

function textField({ label, name, value = '', type = 'text', error, hint, placeholder = '', attrs = '' }) {
  /* A number is written the way the page writes every other figure. A native
     number input formats itself from the browser - an Arabic page showed 12 in
     Latin digits inside an Arabic form - so the field is a text input with a
     numeric keyboard, and src/validate.js reads Arabic-Indic digits back. */
  const numeric = type === 'number';
  const control = numeric
    ? `<input class="input" type="text" inputmode="numeric" data-number name="${h(name)}" value="${h(value)}" placeholder="${h(placeholder)}" ${attrs}>`
    : `<input class="input" type="${h(type)}" name="${h(name)}" value="${h(value)}" placeholder="${h(placeholder)}" ${attrs}>`;
  return field({ label, error, hint, control });
}

function selectField({ label, name, value = '', options, error, hint }) {
  const items = options
    .map((option) => {
      const isObject = typeof option === 'object';
      const optionValue = isObject ? option.value : option;
      const optionLabel = isObject ? option.label : option;
      const selected = String(optionValue) === String(value) ? ' selected' : '';
      return `<option value="${h(optionValue)}"${selected}>${h(optionLabel)}</option>`;
    })
    .join('');
  return field({
    label,
    error,
    hint,
    control: `<select class="input" name="${h(name)}">${items}</select>`,
  });
}

function textArea({ label, name, value = '', rows = 3, error, hint, placeholder = '' }) {
  return field({
    label,
    error,
    hint,
    control: `<textarea class="input" name="${h(name)}" rows="${rows}" placeholder="${h(placeholder)}">${h(value)}</textarea>`,
  });
}

/* ---------------------------------------------------------------------------
 * Page shells
 * ------------------------------------------------------------------------- */

function navFor(user, path, csrf) {
  const is = (href) => (path === href ? ' class="active"' : '');
  const customerLinks =
    user && user.role === 'customer'
      ? `<a href="/compare-cars"${is('/compare-cars')}>Compare</a>
         <a href="/account/favourites"${is('/account/favourites')}>Saved cars</a>
         <a href="/sessions"${is('/sessions')}>Devices</a>`
      : '';
  const links = [
    `<a href="/tour"${is('/tour')}>Five-minute tour</a>`,
    `<a href="/cars"${is('/cars')}>Browse cars</a>`,
    /* The showroom tools page is a plain file in public/, so nothing here linked
       it and it could only be reached by typing the address. */
    `<a href="/tools.html"${is('/tools.html')}>Showroom tools</a>`,
    `<a href="/#services">Services</a>`,
    `<a href="/#branches">Branches</a>`,
    customerLinks,
  ].join('');
  let actions = '';
  if (!user) {
    actions = `<a class="btn btn-ghost" href="/login">Log in</a>
      <a class="btn btn-primary" href="/register">Create account</a>`;
  } else if (user.role === 'customer') {
    actions = `<a class="btn btn-ghost" href="/account">My account</a>
      <span class="avatar" title="${h(user.name)}">${h(initials(user.name))}</span>
      <form method="post" action="/logout" class="inline">${csrfField({ csrf })}<button class="btn btn-link" type="submit">Log out</button></form>`;
  } else {
    actions = `<a class="btn btn-primary" href="/staff">Staff dashboard</a>
      <span class="avatar" title="${h(user.name)}">${h(initials(user.name))}</span>
      <form method="post" action="/logout" class="inline">${csrfField({ csrf })}<button class="btn btn-link" type="submit">Log out</button></form>`;
  }
  return { links, actions };
}

/**
 * The branch the visitor picked, kept in the session so it survives the next
 * page. "All branches" is the empty value, and the select applies itself as
 * soon as it changes.
 */
// On a phone the header only has room for the logo, the menu button and the
// account buttons. The branch picker is a catalogue filter rather than a
// destination, so it moves inside the menu there and keeps the bar to two rows.
function navBranch(ctx) {
  const pill = branchPill(ctx);
  if (!pill) return '';
  return `<div class="nav-branch">${pill}</div>`;
}

function branchPill(ctx) {
  const db = ctx && ctx.db;
  if (!db) return '';
  let branches = [];
  try {
    branches = db.prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').all();
  } catch (err) {
    return '';
  }
  if (!branches.length) return '';
  const chosen = ctx.session && ctx.session.branch ? Number(ctx.session.branch) : 0;
  const next = encodeURIComponent((ctx && ctx.path) || '/');
  const options = ['<option value="">All branches</option>']
    .concat(
      branches.map(
        (branch) =>
          `<option value="${branch.BranchID}"${Number(branch.BranchID) === chosen ? ' selected' : ''}>${h(branch.Name)}</option>`,
      ),
    )
    .join('');
  /* The page pass translates text nodes, and an attribute is not one: this
     aria-label stayed English on every Arabic page until it was translated
     where it is written. */
  const branchLabel = ctx && ctx.session && ctx.session.lang === 'ar' ? translateText('Your branch') : 'Your branch';
  return `<form class="branch-pick" method="get" action="/branch">
      <input type="hidden" name="next" value="${h((ctx && ctx.path) || '/')}">
      <select name="branch" aria-label="${h(branchLabel)}" data-branch-pick>${options}</select>
      <noscript><button class="pref-btn" type="submit">Go</button></noscript>
    </form>`;
}

/** 166: the console's own branch switcher. Only an admin sees it, and the choice
 * is kept in the session so it survives the next page. */
function staffBranchPick(ctx) {
  const db = ctx.db;
  let branches = [];
  try {
    /* 190: the console keeps closed branches in the picker, marked, so their
       cars and sales can still be read after the doors shut. */
    branches = db.prepare('SELECT BranchID, Name, ClosedAt FROM Branch ORDER BY Name').all();
  } catch (err) {
    return '';
  }
  if (!branches.length) return '';
  const arabic = ctx.session && ctx.session.lang === 'ar';
  const stored = ctx.session && ctx.session.staffBranch ? Number(ctx.session.staffBranch) : 0;
  // A branch that no longer exists is not a filter: the pages show everything,
  // so the picker has to say "All branches" rather than leave nothing selected.
  const chosen = branches.some((branch) => Number(branch.BranchID) === stored) ? stored : 0;
  const options = [`<option value=""${chosen ? '' : ' selected'}>All branches</option>`]
    .concat(
      branches.map(
        (branch) =>
          /* A composed option is one text node, so the page pass cannot translate
             the branch name inside it: it is translated here or it stays English. */
          `<option value="${branch.BranchID}"${Number(branch.BranchID) === chosen ? ' selected' : ''}>${h(arabic ? translateText(branch.Name) : branch.Name)}${branch.ClosedAt ? ` ${h(arabic ? translateText('(closed)') : '(closed)')}` : ''}</option>`,
      ),
    )
    .join('');
  return `<form class="branch-pick staff-branch-pick" method="get" action="/staff/branch">
      <input type="hidden" name="next" value="${h((ctx && ctx.path) || '/staff')}">
      <select name="branch" aria-label="${h(arabic ? translateText('Branch to work in') : 'Branch to work in')}" data-branch-pick>${options}</select>
      <noscript><button class="pref-btn" type="submit">Show</button></noscript>
    </form>`;
}

/* 441: the themes the app offers. "partner" is a second showroom look - the
   partner's accent on the same layout - so it is a theme like the other two
   rather than a separate build. The order is the order the switch cycles in. */
const THEMES = ['light', 'dark', 'partner'];
const THEME_LABELS = { light: 'Light', dark: 'Dark', partner: 'Partner' };

/** The theme this page should wear: one of THEMES, never anything else. */
function resolveTheme(ctx) {
  const asked = ctx && ctx.session && ctx.session.theme;
  return THEMES.includes(asked) ? asked : 'light';
}

/** Language and theme switches. Kept in the session, so they survive navigation. */
function prefsLinks(ctx) {
  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  const theme = resolveTheme(ctx);
  const nextTheme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  const next = encodeURIComponent(ctx.path || '/');
  return `<div class="prefs">
    <a class="pref-btn" href="/language?lang=${lang === 'ar' ? 'en' : 'ar'}&next=${next}" title="Switch language">${lang === 'ar' ? 'English' : 'العربية'}</a>
    <a class="pref-btn" href="/theme?theme=${nextTheme}&next=${next}" title="Switch theme">${THEME_LABELS[nextTheme]}</a>
  </div>`;
}

/**
 * The public address of this install, taken from the request itself, so the
 * social preview and the canonical URL are right on a laptop, on Render or on
 * any other host without a setting to keep in step.
 */
function siteOrigin(ctx) {
  // One source of truth: the same address the sitemap, robots.txt and a printed
  // QR code use. The canonical link on a car page said https while the code
  // printed for that car still said http, because the two were worked out here
  // and there separately.
  return publicBase(ctx);
}

/**
 * What WhatsApp, Slack and the search engines show when a link is pasted:
 * title, description, the 1200x630 picture in public/og-image.png, and the
 * canonical address of this page.
 */
function socialMeta(ctx, { title, description, lang = 'en' }) {
  const origin = siteOrigin(ctx);
  const url = `${origin}${(ctx && ctx.path) || '/'}`;
  const fullTitle = `${title} \u00b7 Auto Hub`;
  return `<meta name="description" content="${h(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Auto Hub">
<meta property="og:title" content="${h(fullTitle)}">
<meta property="og:description" content="${h(description)}">
<meta property="og:url" content="${h(url)}">
<meta property="og:image" content="${h(origin)}/og-image.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Auto Hub - car showroom">
<meta property="og:locale" content="${lang === 'ar' ? 'ar_EG' : 'en_US'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${h(fullTitle)}">
<meta name="twitter:description" content="${h(description)}">
<meta name="twitter:image" content="${h(origin)}/og-image.png">
<link rel="canonical" href="${h(url)}">`;
}

const DEFAULT_DESCRIPTION =
  'Auto Hub - buy, test drive and service cars across our branches.';

/**
 * Idea 84: the offer to install the site on a phone, shown once.
 *
 * Hidden in the markup and revealed by the script only when the browser says
 * the site can be installed, so a desktop visitor never sees it and a visitor
 * who dismissed it before never sees it again. The two buttons are real
 * buttons: without the script nothing appears, and with it either choice is one
 * press.
 */
function installPrompt() {
  return `<div class="install-prompt" data-install-prompt hidden>
  <div class="install-prompt-copy">
    <strong>Install Auto Hub</strong>
    <span class="muted">Keep the showroom on your home screen, one press away.</span>
  </div>
  <div class="install-prompt-actions">
    <button type="button" class="btn btn-primary btn-sm" data-install-accept>Install</button>
    <button type="button" class="btn btn-ghost btn-sm" data-install-dismiss>Not now</button>
  </div>
</div>`;
}

/**
 * 100: the compare tray. Three cars at most, kept in the session, shown on every
 * page as a bar so the choice survives a walk through the catalogue. It is drawn
 * from the database, not from the session, so a car that was deleted or sold
 * simply drops out instead of leaving a dead name in the bar.
 */
const COMPARE_LIMIT = 3;

function compareTray(ctx) {
  const ids = ((ctx.session && ctx.session.compare) || []).slice(0, COMPARE_LIMIT);
  if (!ids.length || !ctx.db) return '';
  const rows = ctx.db
    .prepare(`SELECT CarID, Brand, Model FROM Car WHERE CarID IN (${ids.map(() => '?').join(',')}) AND DeletedAt IS NULL`)
    .all(...ids);
  if (!rows.length) return '';
  const byId = new Map(rows.map((row) => [Number(row.CarID), row]));
  const items = ids
    .map((id) => byId.get(Number(id)))
    .filter(Boolean)
    .map(
      (row) => `<li class="compare-tray-item"><a href="/cars/${row.CarID}">${h(row.Brand)} ${h(row.Model)}</a>
        <form method="post" action="/compare/remove/${row.CarID}" class="inline">${csrfField(ctx)}<button class="compare-tray-x" type="submit" aria-label="Remove from the compare tray">&times;</button></form></li>`,
    )
    .join('');
  return `<div class="compare-tray" role="region" aria-label="Compare tray">
    <div class="wrap compare-tray-inner">
      <span class="compare-tray-label">Comparing ${rows.length} of ${COMPARE_LIMIT}</span>
      <ul class="compare-tray-list">${items}</ul>
      <span class="compare-tray-actions">
        ${rows.length >= 2 ? '<a class="btn btn-primary btn-sm" href="/compare-cars">Compare them</a>' : '<span class="muted small">Add one more to compare</span>'}
        <form method="post" action="/compare/clear" class="inline">${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Clear</button></form>
      </span>
    </div>
  </div>`;
}

/* 390: the four pages a phone visitor moves between, within a thumb's reach.
   384: the bar sits above the phone's own gesture area rather than under it, so
   the home indicator never covers the last label. Hidden above 720px, where the
   header's own menu does the job. */
function tabBar(ctx) {
  const user = ctx.user;
  const path = (ctx && ctx.path) || '/';
  const item = (href, label, iconName) => {
    const active = path === href || (href !== '/' && !href.includes('#') && path.startsWith(href)) ? ' active' : '';
    return `<a class="tab${active}" href="${href}"><span class="tab-icon">${icon(iconName, 20)}</span><span class="tab-label">${h(label)}</span></a>`;
  };
  const account =
    user && user.role === 'customer'
      ? item('/account', 'Account', 'users')
      : user
        ? item('/staff', 'Console', 'dashboard')
        : item('/login', 'Log in', 'key');
  // 390: one short word per tab. "Branches" and "Services" are cut with an
  // ellipsis on a 360-wide phone, and a label that ends in "..." is not a label.
  return `<nav class="tabbar" aria-label="Main pages">
    ${item('/cars', 'Cars', 'car')}
    ${item('/branches', 'Branch', 'pin')}
    ${item('/#services', 'Service', 'wrench')}
    ${account}
  </nav>`;
}

/**
 * 446: the console on a wall screen.
 *
 * A screen on the workshop wall, read from three metres away: the day's counts
 * in large type on a dark ground, the branch name, and the time the page was
 * drawn. It refreshes itself every minute with a meta refresh, so it works on a
 * device with no script running and nothing to install - the browser does the
 * work. No money on it: a figure that changes while somebody is looking at it
 * should be a count, not a total.
 */
function wallLayout(ctx, { title, body }) {
  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${robotsMeta()}
<meta http-equiv="refresh" content="60">
<title>${h(title)} &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css?v=${ASSET_VERSION}">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#0d1b2a">
</head>
<body class="wall">
${body}
</body>
</html>`;
}

function layout(ctx, { title, body, active = '', meta = '', section = '' }) {
  const user = ctx.user;
  const { links, actions } = navFor(user, ctx.path, ctx.csrf);
  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  const theme = resolveTheme(ctx);
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${robotsMeta()}
<title>${h(title)}${section ? ` &middot; ${h(section)}` : ''} &middot; Auto Hub</title>
${meta || socialMeta(ctx, { title, description: DEFAULT_DESCRIPTION, lang })}
<link rel="stylesheet" href="/assets/styles.css?v=${ASSET_VERSION}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#0d1b2a">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Auto Hub">
</head>
<body class="site">
<a class="skip-link" href="#main">Skip to content</a>
${demoBanner()}
${ctx.coldStart ? '<div class="cold-start" role="status"><span>The server just woke up, so this page may have taken a moment. Everything is quick from here.</span></div>' : ''}
<header class="topbar">
  <div class="wrap topbar-inner">
    <a class="logo" href="/">
      <span class="logo-mark">AH</span>
      <span class="logo-text"><span class="logo-name">Auto<span>Hub</span></span><small>Drive your next journey</small></span>
    </a>
    <button class="menu-btn" type="button" data-menu-toggle aria-label="Menu" aria-expanded="false" aria-controls="site-nav">Menu</button>
    <nav class="nav" data-menu id="site-nav" aria-label="Main">${links}${navBranch(ctx)}</nav>
    <div class="nav-actions">${branchPill(ctx)}${actions}${prefsLinks(ctx)}</div>
  </div>
</header>
<main class="wrap page" id="main" tabindex="-1">
  ${flashBlock(ctx.takeFlash())}
  ${compareTray(ctx)}
  ${body}
</main>
<footer class="footer">
  <div class="wrap footer-inner">
    <div>
      <p class="footer-brand">Auto Hub</p>
      <p class="muted small">Car showroom management system &middot; Assignment 2 &middot; team Automatrix</p>
    </div>
    <div class="footer-cols">
      <div>
        <p class="footer-title">Customers</p>
        <a href="/cars">Browse cars</a>
        <a href="/register">Create account</a>
        <a href="/account">My account</a>
      </div>
      <div>
        <p class="footer-title">Branches</p>
        <a href="/branches">All branches</a>
        ${footerBranchLinks(ctx)}
      </div>
      <div>
        <p class="footer-title">Talk to us</p>
        <a href="/chat">Chat with the showroom</a>
        <a href="/notify-me">Notify me when available</a>
        <a href="/trade-in">Value my car</a>
        <a href="/import-request">Request an import</a>
      </div>
    </div>
  </div>
</footer>
${tabBar(ctx)}
${installPrompt()}
<script src="/assets/app.js?v=${ASSET_VERSION}" defer></script>
</body>
</html>`;
}

const STAFF_NAV = [
  { href: '/staff', label: 'Dashboard', icon: 'dashboard' },
  { href: '/staff/activity', label: 'Activity', icon: 'list' },
  { href: '/staff/stock-ageing', label: 'Stock ageing', icon: 'chart' },
  { href: '/staff/data-health', label: 'Data health', icon: 'chart' },
  { href: '/staff/roles', label: 'Roles', icon: 'users' },
  { href: '/staff/guide', label: 'Training notes', icon: 'list' },
  { href: '/password', label: 'Password', icon: 'shield' },
  { href: '/staff/cars', label: 'Cars', icon: 'car' },
  { href: '/staff/cars/deleted', label: 'Deleted cars', icon: 'box' },
  { href: '/staff/test-drives', label: 'Test drives', icon: 'key' },
  { href: '/staff/sales', label: 'Sales', icon: 'receipt' },
  { href: '/staff/maintenance', label: 'Maintenance', icon: 'wrench' },
  // Both pages existed and nothing linked to them: a page nobody can
  // reach is a page that does not exist. Reminders sits beside the work it
  // is about, the wall screen beside the schedule it shows.
  { href: '/staff/reminders', label: 'Service reminders', icon: 'wrench' },
  { href: '/staff/inventory', label: 'Inventory', icon: 'box' },
  { href: '/staff/suppliers', label: 'Suppliers', icon: 'users' },
  { href: '/staff/purchase-orders', label: 'Purchase orders', icon: 'receipt' },
  { href: '/staff/compliance', label: 'Insurance', icon: 'shield' },
  { href: '/staff/cancellations', label: 'Cancellations', icon: 'list' },
  { href: '/staff/customers', label: 'Customers', icon: 'users' },
  { href: '/staff/calendar', label: 'Schedule', icon: 'dashboard' },
  { href: '/staff/wall', label: 'Wall screen', icon: 'dashboard' },
  { href: '/staff/templates', label: 'Message templates', icon: 'receipt' },
  { href: '/staff/reports', label: 'Reports', icon: 'chart' },
  { href: '/staff/analytics', label: 'Analytics', icon: 'chart' },
  { href: '/staff/requests', label: 'Customer requests', icon: 'list' },
  { href: '/staff/chat', label: 'Chat inbox', icon: 'message' },
  { href: '/staff/payments', label: 'Deposit transfers', icon: 'receipt' },
  { href: '/staff/messages', label: 'Message outbox', icon: 'mail' },
  { href: '/staff/owner', label: 'Owner dashboard', icon: 'chart' },
  { href: '/staff/integrations', label: 'Connections', icon: 'plug' },
  { href: '/sessions', label: 'Signed-in devices', icon: 'shield' },
];

/**
 * Two pages that exist for the assignment report, not for running the shop.
 * They sit in their own group at the bottom of the sidebar, under a heading
 * that says what they are, so nobody mistakes them for a daily task.
 */
const REPORT_NAV = [
  { href: '/staff/schema', label: 'Database design', icon: 'box' },
  { href: '/staff/api', label: 'Developer API', icon: 'list' },
  { href: '/staff/changelog', label: 'Changelog', icon: 'list' },
  { href: '/staff/handover', label: 'Handover', icon: 'box' },
];

const ADMIN_NAV = [
  { href: '/admin/users', label: 'Users', icon: 'users' },
  { href: '/admin/branches', label: 'Branches', icon: 'pin' },
  { href: '/admin/activity', label: 'Activity log', icon: 'list' },
  { href: '/admin/exports', label: 'Exports', icon: 'list' },
  { href: '/admin/backups', label: 'Backups', icon: 'box' },
  { href: '/admin/demo', label: 'Demo data', icon: 'list' },
  { href: '/admin/settings', label: 'Settings', icon: 'cog' },
  { href: '/admin/security', label: 'Security', icon: 'shield' },
  { href: '/admin/status', label: 'Status', icon: 'cog' },
];

/* The demo banner is a claim about the data on the page, so it is never on by
   default: a deployment that sets nothing is the honest shop site, and only one
   explicitly marked as a demo says "every price here is fake". */
function demoBanner() {
  if (!config.demo) return '';
  return '<div class="demo-banner" role="note"><span>Demo build: every car, price and name here is sample data.</span> <a href="/tour">See what to click</a></div>';
}

function staffLayout(ctx, { title, subtitle = '', body, active = '', actions = '', section = 'Staff console' }) {
  const user = ctx.user;
  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  const theme = resolveTheme(ctx);
  const link = (item) => `<a class="side-link${active === item.href ? ' active' : ''}" href="${item.href}">
      <span class="side-dot"></span>${h(item.label)}</a>`;
  const adminSection =
    user && user.role === 'admin'
      ? `<p class="side-title">Administration</p>${ADMIN_NAV.map(link).join('')}`
      : '';
  const reportSection = `<p class="side-title">For the assignment report</p>${REPORT_NAV.map(link).join('')}`;
  /* 166: an admin works in one branch for a while and the choice should not
     evaporate on the next page. It lives in the session, next to the language
     and the theme, and the console reads it through scopeBranch. */
  const branchPick = user && user.role === 'admin' ? staffBranchPick(ctx) : '';
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${robotsMeta()}
<title>${h(title)}${section ? ` &middot; ${h(section)}` : ''} &middot; Auto Hub</title>
${socialMeta(ctx, { title, description: subtitle || DEFAULT_DESCRIPTION, lang })}
<link rel="stylesheet" href="/assets/styles.css?v=${ASSET_VERSION}">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#0d1b2a">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Auto Hub">
</head>
<body class="app">
<a class="skip-link" href="#main">Skip to content</a>
${demoBanner()}
${ctx.coldStart ? '<div class="cold-start" role="status"><span>The server just woke up, so this page may have taken a moment. Everything is quick from here.</span></div>' : ''}
<div class="shell">
  <aside class="sidebar">
    <a class="logo logo-light" href="/">
      <span class="logo-mark">AH</span>
      <span class="logo-text"><span class="logo-name">Auto<span>Hub</span></span><small>Staff console</small></span>
    </a>
    <form class="side-search" method="get" action="/staff/search" role="search">
      <input class="input input-sm" type="search" name="q" value="${h((ctx.query && ctx.query.q) || '')}" placeholder="Plate, model or phone" aria-label="Search cars, customers and parts">
      <button class="btn btn-sm" type="submit">Search</button>
    </form>
    <button class="side-toggle" type="button" data-side-toggle aria-expanded="false" aria-controls="side-nav">Menu</button>
    <div class="side-nav" id="side-nav">
      <p class="side-title">Workspace</p>
      ${STAFF_NAV.map(link).join('')}
      ${adminSection}
      ${reportSection}
    </div>
    <a class="side-user" href="/staff/profile" title="My profile">
      <span class="avatar avatar-dark">${h(initials(user ? user.name : '?'))}</span>
      <div>
        <p class="side-user-name">${h(user ? user.name : '')}</p>
        <p class="side-user-role">${h(user ? (user.role === 'admin' ? 'Administrator' : user.role === 'manager' ? 'Manager' : 'Sales employee') : '')}</p>
      </div>
    </a>
    <form method="post" action="/logout" class="side-logout">${csrfField(ctx)}<button class="btn btn-link btn-link-light" type="submit">Log out</button></form>
    ${prefsLinks(ctx)}
  </aside>
  <main class="main" id="main" tabindex="-1">
    <header class="main-head">
      <div>
        <h1>${h(title)}</h1>
        ${subtitle ? `<p class="muted">${h(subtitle)}</p>` : ''}
      </div>
      <div class="main-actions">${branchPick}${actions}</div>
    </header>
    ${flashBlock(ctx.takeFlash())}
    ${
      user && user.readOnly
        ? `<div class="read-only-note" role="status"><strong>Read-only tour</strong> <span>Every page is open and nothing can be changed: the forms are refused by the server, so the demo stays as the next visitor finds it.</span></div>`
        : user && user.role === 'manager'
          ? `<div class="read-only-note" role="status"><strong>Read-only</strong> <span>You can read every page, and edit the cars and their photos in your branch. Everything else is refused by the server, and the buttons for it are disabled.</span></div>`
          : ''
    }
    ${body}
    ${pageRefreshed(ctx)}
  </main>
</div>
${installPrompt()}
<script src="/assets/app.js?v=${ASSET_VERSION}" defer></script>
</body>
</html>`;
}

/**
 * The page a visitor lands on when something goes wrong.
 *
 * It is built on the same shell as every other page - the logo, the menu, the
 * language switch, the reader's own theme - because an error page is still a
 * page: a visitor who hits a dead link should be able to search the showroom or
 * step back into the site, not stare at a box on an empty screen.
 */
/* 190: the footer links the branches that are open. A closed branch keeps its
   page (its cars and history are still there) but is not advertised here. */
/**
 * A phone number as it should read on a page.
 *
 * On a right-to-left page a bare "+20 3 425 7788" is reordered by the bidi
 * algorithm and the plus lands at the end of the run, which reads as a broken
 * number. Isolating the number left to right keeps every digit and the plus in
 * the order a person would dial. It is inline, so nothing about the layout moves.
 */
function phoneText(value) {
  return `<bdi dir="ltr">${h(String(value == null ? '' : value))}</bdi>`;
}

function footerBranchLinks(ctx) {
  const db = ctx && ctx.db;
  if (!db) return '';
  let rows = [];
  try {
    rows = db
      .prepare(
        `SELECT b.BranchID, b.Name, d.Slug FROM Branch b
           LEFT JOIN BranchDetail d ON d.BranchID = b.BranchID
          WHERE b.ClosedAt IS NULL AND d.Slug IS NOT NULL
          ORDER BY b.BranchID LIMIT 5`,
      )
      .all();
  } catch (err) {
    return '';
  }
  return rows.map((row) => `<a href="/b/${h(row.Slug)}">${h(row.Name)}</a>`).join('');
}

/**
 * 489: the demo can be kept out of search engines from the environment, so a
 * showcase build is not competing with the real site in a search result. Off by
 * default, because the public pages and the sitemap are there to be found.
 */
function robotsMeta() {
  return config.noindex ? '<meta name="robots" content="noindex">' : '';
}

/**
 * 497: a page that crashed should still leave a person a way to reach someone.
 * The number is the first open branch's own phone, read from the database; when
 * the database is what broke, the line is absent rather than invented.
 */
function contactLine(ctx) {
  const db = ctx && ctx.db;
  if (!db) return '';
  let row = null;
  try {
    row = db.prepare('SELECT Name, Phone FROM Branch WHERE ClosedAt IS NULL ORDER BY BranchID LIMIT 1').get();
  } catch (err) {
    return '';
  }
  if (!row || !row.Phone) return '';
  const dial = String(row.Phone).replace(/[^0-9+]/g, '');
  return `<p class="muted small">If it keeps happening, call the showroom: <a href="tel:${h(dial)}">${h(row.Name)} - ${phoneText(row.Phone)}</a></p>`;
}

function errorPage(ctx, status, title, message, options = {}) {
  const page = ctx || { user: null, path: '', csrf: '', session: {}, takeFlash: () => null };
  const path = page.path || '';
  const method = (page.req && page.req.method) || 'GET';
  const asked = path && path !== '/'
    ? `<p class="muted small"><span>You asked for</span> <code>${h(path)}</code></p>`
    : '';
  const again = method === 'GET' && path
    ? `<a class="btn btn-ghost" href="${h(path)}">Try this page again</a>`
    : '';
  const body = `
  <section class="error-page">
    <div class="error-box">
      <p class="error-code">${h(status)}</p>
      <h1>${h(title)}</h1>
      <p class="muted">${h(message)}</p>
      <form class="error-search" method="get" action="/cars" role="search">
        <label class="sr-only" for="error-q">Search the showroom</label>
        <input id="error-q" type="search" name="q" aria-label="Brand, model or body type" placeholder="Brand, model or body type">
        <button class="btn btn-primary" type="submit">Search cars</button>
      </form>
      ${status === 500 ? contactLine(page) : ''}
      <div class="error-links">
        <a class="btn btn-ghost" href="/cars">Browse cars</a>
        <a class="btn btn-ghost" href="/">Back to Auto Hub</a>
        ${again}
        ${options.actions || ''}
      </div>
      ${asked}
    </div>
  </section>`;
  return layout(page, { title, body, active: '' });
}

function notFoundPage(ctx) {
  return errorPage(ctx, 404, 'Page not found', 'That page does not exist. It may have been moved or removed.');
}

/**
 * A crash is not the visitor's fault, so the page owns it: say the page did not
 * finish, say the error was written down, and offer the same page again. The
 * stack trace stays in the terminal where it belongs.
 */
function serverErrorPage(ctx) {
  return errorPage(ctx, 500, 'Something went wrong', 'The page did not finish loading. The error was written to the server log, so nothing you did is lost.');
}

/**
 * A page a signed-in visitor is not allowed to open.
 *
 * Silence is the worst answer here: the visitor clicked something and nothing
 * happened. This page says which kind of account the page needs, shows the
 * demo credentials, and signs them in with one click.
 */
function forbiddenPage(ctx) {
  const path = (ctx && ctx.path) || '';
  const needsAdmin = path.startsWith('/admin');
  const demo = needsAdmin
    ? { who: 'the administrator', email: 'admin@autohub.eg', password: 'Admin@123' }
    : { who: 'a sales employee', email: 'karim@autohub.eg', password: 'Sales@123' };
  /*
   * Every line here is a whole sentence with no value inside it, so the Arabic
   * dictionary can hold it: a sentence built around a path or a name is a
   * sentence the dictionary never sees whole. The path, the name and the demo
   * credentials sit in their own elements.
   */
  const heading = needsAdmin ? 'This page is for the administrator' : 'This page is for staff';
  const reason = needsAdmin
    ? 'This part of the console needs the administrator account.'
    : 'This part of the console needs a sales employee account.';
  const signedInAs =
    ctx && ctx.user
      ? `<p class="muted small"><span>You are signed in as</span> <strong>${h(ctx.user.name)}</strong></p>`
      : '';
  // A customer who followed a staff link is not lost: they are told where their
  // own things are.
  const customerNote =
    ctx && ctx.user && ctx.user.role === 'customer'
      ? `<p class="muted">This is a staff page, and your account is a customer account.</p>
      <p><a class="btn btn-ghost" href="/account">Go to your account page</a></p>`
      : '';
  const csrf = ctx ? csrfField(ctx) : '';
  const body = `
  <div class="auth">
    <div class="auth-copy">
      <p class="error-code">403</p>
      <h1>${h(heading)}</h1>
      <p class="muted"><code>${h(path)}</code></p>
      <p class="muted"><span>${h(reason)}</span> <span>Nothing is broken: the page is doing its job.</span></p>
      ${signedInAs}
      ${customerNote}
      <div class="demo-card">
        <p class="demo-title">Demo account for this page</p>
        <p><strong>${h(needsAdmin ? 'Admin' : 'Sales employee')}</strong> <bdi>${h(demo.email)}</bdi> &middot; <bdi>${h(demo.password)}</bdi></p>
      </div>
      <p class="muted small">The whole console is a demo, so the passwords above are published on purpose.</p>
    </div>
    <div class="card auth-form">
      <h2>${h(needsAdmin ? 'Continue as the administrator' : 'Continue as staff')}</h2>
      <p class="muted small">${h(needsAdmin ? 'Signs you in with the demo administrator account and opens the page you asked for.' : 'Signs you in with the demo sales employee account and opens the page you asked for.')}</p>
      <form method="post" action="/login">
        ${csrf}
        <input type="hidden" name="email" value="${h(demo.email)}">
        <input type="hidden" name="password" value="${h(demo.password)}">
        <input type="hidden" name="next" value="${h(path)}">
        <button class="btn btn-primary btn-block" type="submit">${h(needsAdmin ? 'Sign in as the administrator and continue' : 'Sign in as staff and continue')}</button>
      </form>
      <p class="muted small"><span>Or</span> <a href="/login?next=${encodeURIComponent(path)}">use the login form</a> <span>with your own account.</span></p>
      <p class="muted small"><a href="/cars">Back to the showroom</a></p>
    </div>
  </div>`;
  return layout(ctx || { session: { lang: 'en', theme: 'light' }, csrf: '', path, query: {}, user: null, takeFlash: () => null }, {
    title: 'Staff page',
    body,
  });
}

module.exports = {
  wallLayout,
  stockNo,
  colourSwatch, compareTray, COMPARE_LIMIT, carSpin, asset: versioned, assetVersion: ASSET_VERSION,
  h,
  siteOrigin,
  socialMeta,
  icon,
  money,
  fmtDate,
  fmtDateTime,
  fmtWallDate,
  fmtWallDateTime,
  fmtMonth,
  todayInput,
  initials,
  statusPill,
  carArt,
  carCard,
  carGallery,
  prefsLinks,
  THEMES,
  resolveTheme,
  staffBranchPick,
  flashBlock,
  emptyState,
  printButton,
  refreshButton,
  csrfField,
  pagination,
  field,
  textField,
  selectField,
  textArea,
  layout,
  staffLayout,
  errorPage,
  notFoundPage,
  serverErrorPage,
  forbiddenPage,
  phoneText,
};
