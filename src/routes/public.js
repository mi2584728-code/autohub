'use strict';
/**
 * Public routes: the showroom front end and the login/registration flow.
 */
const { Form, phoneDigits } = require('../validate');
const ui = require('../ui');
const { h, money, fmtDate, fmtDateTime, statusPill, carCard, carArt, carGallery, icon, csrfField, fmtWallDate, fmtWallDateTime} = ui;
const { hashPassword, verifyPassword, startSession, findLoginAccount, readPreference, savePreference } = require('../auth');
const { carArtSvg, carViewSvg } = require('../art');
const { logActivity } = require('../activity');
const carState = require('../cars');
const savedSearches = require('../saved-searches');
const photos = require('../photos');
const documents = require('../documents');
const { translateText } = require('../i18n');
const qr = require('../qr');
const { publicBase } = require('../public-url');
const { PUBLIC_STATUSES, ANY_STATUS, isPublicStatus } = require('../statuses');
const { checkPassword } = require('../passwords');
const loginGuard = require('../login-guard');
const instalments = require('../instalments');

const PER_PAGE = 24;

const SORTS = {
 newest: 'c.CarID DESC',
 'price-asc': 'c.Price ASC',
 'price-desc': 'c.Price DESC',
 'year-desc': 'c.Year DESC, c.Price DESC',
};

function offsetDate(days) {
 const date = new Date();
 date.setDate(date.getDate() + days);
 const pad = (n) => String(n).padStart(2, '0');
 return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The filter selects are built from the data, but the address bar can carry a
 * value that is not in the list (an old link, a hand-typed price). The results
 * are filtered either way, so the control has to say so instead of quietly
 * showing "Any" over a filtered list.
 */
function withCurrent(options, value, label) {
  if (value === undefined || value === null || value === '') return options;
  const wanted = String(value);
  if (options.some((option) => String(typeof option === 'object' ? option.value : option) === wanted)) return options;
  return [options[0], { value, label: label || wanted }, ...options.slice(1)];
}

function brandOptions(db, selected) {
 const brands = db.prepare('SELECT DISTINCT Brand FROM Car ORDER BY Brand').all();
 return [{ value: '', label: 'Any brand' }].concat(brands.map((row) => ({ value: row.Brand, label: row.Brand })));
}

function branchOptions(db, selected, includeAll = true) {
 /* 190: a closed branch is not offered in the visitor's filter. */
 const branches = db.prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').all();
 const options = branches.map((row) => ({ value: row.BranchID, label: row.Name }));
 return includeAll ? [{ value: '', label: 'Any branch' }].concat(options) : options;
}

/* ---------------------------------------------------------------------------
 * Landing page
 * ------------------------------------------------------------------------- */

function landing(ctx) {
 const db = ctx.db;
 const stats = {
 available: db.prepare("SELECT COUNT(*) AS c FROM Car WHERE Status = 'Available'").get().c,
 branches: db.prepare('SELECT COUNT(*) AS c FROM Branch').get().c,
 delivered: db.prepare('SELECT COUNT(*) AS c FROM LiveSale').get().c,
 };
 // A spread of the showroom rather than the six most expensive cars: the order
 // is a fixed shuffle so the home page shows cheap, mid and premium stock and
 // stays the same between runs.
 const featured = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, sp.BodyType FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 WHERE c.Status = 'Available' AND c.DeletedAt IS NULL ORDER BY (c.CarID * 37) % 101, c.CarID LIMIT 6`,
 )
 .all();
 photos.attachPhotos(db, featured);
 const branches = db
 .prepare(
 `SELECT b.*, (SELECT COUNT(*) FROM Car c WHERE c.BranchID = b.BranchID AND c.Status = 'Available') AS InStock
 FROM Branch b WHERE b.ClosedAt IS NULL -- 190: the home page lists the open branches
 ORDER BY b.BranchID`,
 )
 .all();
 const brands = brandOptions(db);
 const branchList = branchOptions(db);

 // Every card on this page goes somewhere. A card that needs a login sends a
 // visitor to the login form first, and a staff card that a customer opens
 // lands on a page that names the demo account they need.
 const signedIn = Boolean(ctx.user);
 const entry = (path) => (signedIn ? path : `/login?next=${encodeURIComponent(path)}`);
 const services = [
 {
 icon: 'search',
 title: 'Browse with filters',
 text: 'Filter by brand, body type, fuel, year, price and branch to find the right car fast.',
 href: '/cars',
 cta: `${stats.available.toLocaleString('en-US')} cars in stock`,
 },
 {
 icon: 'key',
 title: 'Book a test drive',
 text: 'Pick a car, choose a date and the branch confirms your slot online.',
 href: entry('/cars'),
 cta: signedIn ? 'Choose a car' : 'Log in to book',
 },
 {
 icon: 'receipt',
 title: 'Buy with contract and invoice',
 text: 'Complete the purchase and get a sales contract and a printable invoice.',
 href: entry('/cars'),
 cta: signedIn ? 'Choose a car' : 'Log in to buy',
 },
 {
 icon: 'wrench',
 title: 'Book maintenance',
 text: 'Book a service appointment and keep the full service history of your car.',
 href: entry('/account'),
 cta: signedIn ? 'Open my account' : 'Log in to book',
 },
 {
 icon: 'box',
 title: 'Inventory across branches',
 text: 'Every car is tracked per branch, with its status updated automatically.',
 href: '/staff/inventory',
 cta: 'Staff page',
 },
 {
 icon: 'chart',
 title: 'Management reports',
 text: 'Sales, inventory, employee performance and maintenance costs in one place.',
 href: '/staff/reports',
 cta: 'Staff page',
 },
 ];

 const body = `
 <section class="hero">
 <div class="hero-copy">
 <p class="eyebrow">Multi-branch car showroom</p>
 <h1>Find the car you will drive next.</h1>
 <p class="lead">Browse live stock across our branches, book a test drive, buy online and keep every service record in one place.</p>

 <form class="hero-search" method="get" action="/cars">
 <div class="hero-search-row">
 ${ui.textField({ label: 'Search', name: 'q', value: '', placeholder: 'Brand, model or body type' })}
 ${ui.selectField({ label: 'Brand', name: 'brand', value: '', options: brands })}
 ${ui.selectField({ label: 'Branch', name: 'branch', value: '', options: branchList })}
 <button class="btn btn-primary" type="submit">${icon('search')} Search cars</button>
 </div>
 </form>

 <ul class="hero-stats">
 <li><strong>${stats.available.toLocaleString('en-US')}</strong><span>cars available</span></li>
 <li><strong>${stats.branches.toLocaleString('en-US')}</strong><span>branches</span></li>
 <li><strong>${stats.delivered.toLocaleString('en-US')}</strong><span>cars delivered</span></li>
 </ul>
 </div>

 <div class="hero-art">
 ${carArt(featured[0] || { CarID: 0, Brand: 'Auto Hub', Model: 'Showroom', Year: 2026 })}
 <div class="hero-art-tag">
 <strong>${featured[0] ? `${h(featured[0].Brand)} ${h(featured[0].Model)}` : 'Browse our stock'}</strong>
 ${featured[0] ? `<span>${money(featured[0].Price)}</span>` : ''}
 </div>
 </div>
 </section>

 <section class="section">
 <div class="section-head">
 <h2>Everything in one place</h2>
 <p class="muted">From the first search to the last service visit.</p>
 </div>
 <div class="grid-2">
 ${services
 .map(
 (item) => `<a class="feature" href="${h(item.href)}">
 <span class="feature-icon">${icon(item.icon)}</span>
 <h3>${h(item.title)}</h3>
 <p>${h(item.text)}</p>
 <span class="feature-go">${h(item.cta)} ${icon('arrow')}</span>
 </a>`,
 )
 .join('')}
 </div>
 </section>

 <section class="section">
 <div class="section-head">
 <h2>Staff console</h2>
 <p class="muted">Four of the staff screens, open to try. They need a staff login: a customer who opens one is told which demo account to use.</p>
 </div>
 <div class="grid-2">
 <a class="feature" href="/staff">
 <span class="feature-icon">${icon('dashboard')}</span>
 <h3>Sales dashboard</h3>
 <p>Today's test drives, open requests and the stock that needs attention.</p>
 <span class="feature-go">Open the console ${icon('arrow')}</span>
 </a>
 <a class="feature" href="/staff/inventory">
 <span class="feature-icon">${icon('box')}</span>
 <h3>Inventory</h3>
 <p>Stock per branch, transfers between branches and a CSV export.</p>
 <span class="feature-go">Open inventory ${icon('arrow')}</span>
 </a>
 <a class="feature" href="/staff/reports">
 <span class="feature-icon">${icon('chart')}</span>
 <h3>Management reports</h3>
 <p>Sales by branch and by employee, stock value and maintenance cost.</p>
 <span class="feature-go">Open reports ${icon('arrow')}</span>
 </a>
 <a class="feature" href="/admin/users">
 <span class="feature-icon">${icon('users')}</span>
 <h3>Users and roles</h3>
 <p>Staff accounts and the customers registered on the site.</p>
 <span class="feature-go">Admin only ${icon('arrow')}</span>
 </a>
 </div>
 </section>

 <section class="section">
 <div class="section-head">
 <h2>Available now</h2>
 <a class="btn btn-ghost btn-sm" href="/cars">See all cars ${icon('arrow')}</a>
 </div>
 <div class="car-grid">${featured.map((car, index) => carCard(car, { eager: index < 1 })).join('')}</div>
 </section>

 <section class="section">
 <div class="section-head">
 <h2>Our branches</h2>
 <p class="muted">Visit any branch for a test drive or a service.</p>
 </div>
 <div class="grid-2">
 ${branches
 .map(
 (branch) => `<div class="branch-card">
 <span class="feature-icon">${icon('pin')}</span>
 <h3>${h(branch.Name)}</h3>
 <p>${h(branch.Location)}</p>
 <p class="branch-meta">
 <span>${icon('phone')} ${ui.phoneText(branch.Phone)}</span>
 <span>${branch.InStock} cars in stock</span>
 </p>
 </div>`,
 )
 .join('')}
 </div>
 </section>
 `;

 return ctx.html(ui.layout(ctx, { title: 'Car showroom', body }));
}

/* ---------------------------------------------------------------------------
 * Browse cars with filters
 * ------------------------------------------------------------------------- */

/**
 * 107: an empty result offers the way out in one tap.
 *
 * The catalogue's own reset button sits at the top of the filter form, which on
 * a phone is a scroll away from the message that says nothing matched. When the
 * search had filters on it, the empty state carries its own way back to the
 * whole showroom; when it had none, there is nothing to clear and it says so.
 */
const FILTER_KEYS = ['q', 'status', 'brand', 'model', 'body', 'fuel', 'gearbox', 'yearMin', 'yearMax', 'priceMin', 'priceMax', 'branch'];

function hasFilters(query) {
  return FILTER_KEYS.some((key) => {
    const value = query[key];
    return typeof value === 'string' && value.trim() !== '' && value !== 'Available' && value !== 'newest';
  });
}

function clearFiltersAction(ctx, query) {
  if (!hasFilters(query)) return '';
  return `<a class="btn btn-primary" href="/cars">Clear the filters</a>`;
}

/**
 * 123: when nothing matches, which one filter is standing in the way?
 *
 * Each filter is dropped on its own and the list counted again; the filter whose
 * removal brings back the most cars is the one worth naming, because it is the
 * one the visitor is most likely to loosen. Ties go to the filter later in the
 * list below, which is the more specific one (a colour before a price).
 */
const RELAX_ORDER = ['priceMax', 'mileageMax', 'yearMax', 'yearMin', 'color', 'body', 'fuel', 'gearbox', 'model', 'brand', 'q', 'branch'];

const FILTER_NAMES = {
  q: 'the search',
  brand: 'the brand',
  model: 'the model',
  body: 'the body type',
  fuel: 'the fuel',
  gearbox: 'the gearbox',
  color: 'the colour',
  branch: 'the branch',
  yearMin: 'the earliest year',
  yearMax: 'the latest year',
  mileageMax: 'the mileage limit',
  priceMax: 'the price limit',
  priceMin: 'the lowest price',
};

function nearestMatch(db, FROM, clauses, q) {
  const candidates = clauses.filter((clause) => clause.key !== 'status' && clause.key !== 'since');
  let best = null;
  for (const clause of candidates) {
    const rest = clauses.filter((other) => other !== clause);
    const whereSql = rest.length ? `WHERE ${rest.map((other) => other.sql).join(' AND ')}` : '';
    const count = db
      .prepare(`SELECT COUNT(*) AS c ${FROM} ${whereSql}`)
      .get(...rest.flatMap((other) => other.params)).c;
    if (!count) continue;
    if (!best || count > best.count) best = { key: clause.key, count };
  }
  if (!best) return null;
  // The address without that one filter, so the offer is one click.
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(q)) {
    if (key === best.key || key === 'page' || !value) continue;
    next.set(key, String(value));
  }
  return {
    key: best.key,
    name: FILTER_NAMES[best.key] || best.key,
    count: best.count,
    href: `/cars${next.toString() ? `?${next.toString()}` : ''}`,
  };
}

function browse(ctx) {
 const db = ctx.db;
 carState.releaseExpiredHolds(db);
 const q = ctx.query;
 // A visitor browses stock, not sold cars: a ?status=Sold in an old link falls
 // back to the default rather than listing what is already gone.
 const asked = typeof q.status === 'string' && q.status ? q.status : 'Available';
 const status = asked === ANY_STATUS || isPublicStatus(asked) ? asked : 'Available';
 /* 123: each filter is kept with the name that made it, so when nothing
    matches, the page can work out which one filter is standing in the way and
    offer to drop just that one. */
 const clauses = [];
 const add = (key, sql, ...values) => clauses.push({ key, sql, params: values });
 const FROM = `FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID`;

 if (status !== ANY_STATUS) {
 add('status', 'c.Status = ?', status);
 } else {
 // "All" for a customer means every status on sale, never the sold shelf.
 add('status', `c.Status IN (${PUBLIC_STATUSES.map(() => '?').join(', ')})`, ...PUBLIC_STATUSES);
 }
 if (q.brand) {
 add('brand', 'c.Brand = ?', String(q.brand));
 }
 if (q.model) {
 add('model', 'c.Model LIKE ?', `%${String(q.model).slice(0, 40)}%`);
 }
 // 28: a branch picked in the top bar stays picked on the next page. A
 // ?branch= in the address still wins, so a shared link opens the same list.
 const rememberedBranch = !q.branch && ctx.session && ctx.session.branch ? Number(ctx.session.branch) : 0;
 const branchFilter = q.branch ? Number(q.branch) : rememberedBranch;
 if (branchFilter) {
 add('branch', 'c.BranchID = ?', branchFilter);
 }
 if (q.body) {
 add('body', 'sp.BodyType = ?', String(q.body));
 }
 if (q.fuel) {
 add('fuel', 'sp.Fuel = ?', String(q.fuel));
 }
 if (q.gearbox) {
 add('gearbox', 'sp.Transmission = ?', String(q.gearbox));
 }
 // 117: colour is the filter a buyer reaches for after price. The list is the
 // colours the stock actually has, so the menu never offers an empty result.
 if (q.color) {
 add('color', 'c.Color = ?', String(q.color));
 }
 // The one search box covers what a customer actually types: a brand, a model,
 // a body type ("SUV"), a colour, a fuel, or the name of a branch.
 if (q.q) {
 const term = `%${String(q.q).slice(0, 60)}%`;
 add('q', `(c.Brand LIKE ? OR c.Model LIKE ? OR c.Color LIKE ? OR sp.BodyType LIKE ?
 OR sp.Fuel LIKE ? OR b.Name LIKE ?)`, term, term, term, term, term, term);
 }
 if (q.yearMin) {
 add('yearMin', 'c.Year >= ?', Number(q.yearMin));
 }
 if (q.yearMax) {
 add('yearMax', 'c.Year <= ?', Number(q.yearMax));
 }
 // 120: a car with no reading recorded is not a car with no kilometres, so a
 // mileage filter leaves it out instead of treating it as zero.
 if (q.mileageMax) {
 add('mileageMax', 'c.Mileage IS NOT NULL AND c.Mileage <= ?', Number(q.mileageMax));
 }
 if (q.priceMin) {
 add('priceMin', 'c.Price >= ?', Number(q.priceMin));
 }
 if (q.priceMax) {
 add('priceMax', 'c.Price <= ?', Number(q.priceMax));
 }

 /* 110: a returning visitor wants the cars that arrived since they were last
    here, not the whole showroom again. The session remembers the last time the
    catalogue was opened; the sort asks for everything newer than that. A first
    visit has nothing to compare against, so it shows the stock as it is. */
 const previousVisit = (ctx.session && ctx.session.catalogueSeenAt) || '';
 if (q.sort === 'since-visit' && previousVisit) {
 add('since', 'c.ArrivalDate > ?', previousVisit);
 }
 if (ctx.session) ctx.session.catalogueSeenAt = carState.nowString();

 const where = clauses.map((clause) => clause.sql);
 const params = clauses.flatMap((clause) => clause.params);
 const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
 let orderSql = SORTS[q.sort] || SORTS.newest;
 const orderParams = [];
 if (q.sort === 'nearest') {
 const near = Number(q.near) || null;
 if (near) {
 orderSql = 'CASE WHEN c.BranchID = ? THEN 0 ELSE 1 END, c.Price ASC';
 orderParams.push(near);
 } else {
 orderSql = SORTS['price-asc'];
 }
 }
 // 114: a featured car comes first, whichever order the visitor asked for,
 // so it heads the whole showroom and every filtered view it belongs to.
 // 115: among them, a manager's number decides; a featured car left without
 // one still comes before the rest of the stock, in the visitor's own order.
 orderSql = `c.Featured DESC, COALESCE(c.FeaturedRank, 1000000) ASC, ${orderSql}`;

 const total = db.prepare(`SELECT COUNT(*) AS c ${FROM} ${whereSql}`).get(...params).c;
 const pages = Math.max(1, Math.ceil(total / PER_PAGE));
 const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
 const cars = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.Power,
 (SELECT COUNT(*) FROM Maintenance m WHERE m.CarID = c.CarID) AS ServiceVisits,
 (SELECT b2.Name FROM CarTransfer t JOIN Branch b2 ON b2.BranchID = t.FromBranchID
 WHERE t.CarID = c.CarID ORDER BY t.At DESC, t.TransferID DESC LIMIT 1) AS CameFrom
 ${FROM} ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
 )
 .all(...params, ...orderParams, PER_PAGE, (page - 1) * PER_PAGE);
 photos.attachPhotos(db, cars);

 const years = db.prepare('SELECT MIN(Year) AS minYear, MAX(Year) AS maxYear FROM Car').get();
 const yearOptions = [{ value: '', label: 'Any year' }];
 for (let year = years.maxYear; year >= years.minYear; year -= 1) {
 yearOptions.push({ value: year, label: String(year) });
 }
 // The demo stock is mostly new cars without a reading, so the menu says what
 // each step means rather than pretending the whole showroom has one.
 const mileageOptions = [
 { value: '', label: 'Any mileage' },
 { value: 20000, label: 'Up to 20,000 km' },
 { value: 50000, label: 'Up to 50,000 km' },
 { value: 100000, label: 'Up to 100,000 km' },
 { value: 200000, label: 'Up to 200,000 km' },
 ];
 const priceOptions = [
 { value: '', label: 'Any price' },
 { value: 800000, label: 'Up to EGP 800,000' },
 { value: 1200000, label: 'Up to EGP 1,200,000' },
 { value: 2000000, label: 'Up to EGP 2,000,000' },
 { value: 3500000, label: 'Up to EGP 3,500,000' },
 { value: 7000000, label: 'Up to EGP 7,000,000' },
 { value: 12000000, label: 'Up to EGP 12,000,000' },
 ];
 const distinct = (column, table) =>
 db
 .prepare(`SELECT DISTINCT ${column} AS v FROM ${table} WHERE ${column} IS NOT NULL ORDER BY 1`)
 .all()
 .map((row) => row.v);
 const bodyOptions = [{ value: '', label: 'Any body type' }].concat(
 distinct('BodyType', 'CarSpec').map((v) => ({ value: v, label: v })),
 );
 const fuelOptions = [{ value: '', label: 'Any fuel' }].concat(
 distinct('Fuel', 'CarSpec').map((v) => ({ value: v, label: v })),
 );
 const gearboxOptions = [{ value: '', label: 'Any gearbox' }].concat(
 distinct('Transmission', 'CarSpec').map((v) => ({ value: v, label: v })),
 );
 const colourOptions = [{ value: '', label: 'Any colour' }].concat(
 distinct('Color', 'Car').map((v) => ({ value: v, label: v })),
 );

 // A chip per active filter; each chip is a link that drops that one filter.
 const branchLabels = branchOptions(db);
 const CHIPS = [
 ['q', 'Search', (v) => `"${v}"`],
 ['brand', 'Brand', (v) => v],
 ['model', 'Model', (v) => v],
 ['body', 'Body', (v) => v],
 ['fuel', 'Fuel', (v) => v],
 ['gearbox', 'Gearbox', (v) => v],
 ['color', 'Colour', (v) => v],
 ['branch', 'Branch', (v) => (branchLabels.find((o) => String(o.value) === String(v)) || {}).label || v],
 ['yearMin', 'From', (v) => v],
 ['yearMax', 'To', (v) => v],
 ['mileageMax', 'Max mileage', (v) => `${Number(v).toLocaleString('en-US')} km`],
 ['priceMax', 'Max price', (v) => money(Number(v))],
 ['status', 'Status', (v) => v],
 ];
 const chips = CHIPS.filter(
 ([key]) => q[key] && !(key === 'status' && status === 'Available'),
 ).map(([key, label, show]) => {
 const next = new URLSearchParams();
 for (const [k, v] of Object.entries(q)) {
 if (k === key || k === 'page' || !v) continue;
 next.set(k, String(v));
 }
 const href = `/cars${next.toString() ? `?${next.toString()}` : ''}`;
 return `<a class="chip" href="${h(href)}">${h(label)}: ${h(show(String(q[key])))} <span aria-hidden="true">×</span></a>`;
 });
 const chipRow = chips.length
 ? `<div class="chip-row">${chips.join('')}<a class="chip chip-clear" href="/cars">Clear all</a></div>`
 : '';

 /* 121: a customer who has built a search can keep it, under a name of their
    own. The filters travel as hidden fields, so the search that is saved is the
    one on the screen. */
 const saveSearchBlock =
 ctx.user && ctx.user.role === 'customer'
 ? `<form class="save-search" method="post" action="/saved-searches">
      ${csrfField(ctx)}
      <input type="hidden" name="brand" value="${h(q.brand || '')}">
      <input type="hidden" name="model" value="${h(q.model || '')}">
      <input type="hidden" name="body" value="${h(q.body || '')}">
      <input type="hidden" name="priceMax" value="${h(q.priceMax || '')}">
      <label class="field save-search-name"><span class="field-label">Name this search (optional)</span>
        <input class="input" type="text" name="label" maxlength="60" placeholder="A family SUV under a million">
      </label>
      <button class="btn btn-ghost" type="submit">Save this search</button>
    </form>`
 : ctx.user
   ? ''
   : `<p class="muted small save-search-hint">Signed in as a customer you can save this search and be told in your account when a matching car drops in price. <a href="/login?next=%2Fcars">Log in</a></p>`;

 /**
  * 470: the colours as swatches, not only as a list of names.
  *
  * A colour is the one filter a person picks by looking rather than reading, so
  * the panel carries the dots as well as the select. Each swatch is a plain
  * link that keeps the rest of the search and changes only the colour, which
  * means it works with no script at all and the address it lands on can be sent
  * to somebody.
  */
 function colourPickerLinks(q) {
   const current = String(q.color || '');
   const names = distinct('Color', 'Car');
   const rest = { ...q };
   delete rest.color;
   delete rest.page;
   const keep = Object.entries(rest).filter(([, value]) => value !== undefined && value !== '' && value !== null);
   const href = (colour) => {
     const params = new URLSearchParams();
     for (const [key, value] of keep) params.set(key, String(value));
     if (colour) params.set('color', colour);
     const query = params.toString();
     return `/cars${query ? `?${query}` : ''}`;
   };
   /* A dot carries its own name for a screen reader and its own tooltip; the
      words would not fit in the 268px column the panel lives in. "Any colour"
      keeps its words, because there is no dot for every colour at once. */
   const dot = (colour) =>
     `<a class="colour-dot${colour === current ? ' is-on' : ''}" href="${h(href(colour))}" title="${h(colour)}" aria-label="${h(
       colour,
     )}"${colour === current ? ' aria-current="true"' : ''}>${ui.colourSwatch(colour)}</a>`;
   const any = `<a class="colour-swatch${current ? '' : ' is-on'}" href="${h(href(''))}"${
     current ? '' : ' aria-current="true"'
   }><span>Any colour</span></a>`;
   return `${any}${names.map(dot).join('')}`;
 }

 const body = `
 <section class="browse">
 <form class="filters" method="get" action="/cars">
 <h2 class="filters-title">Filters</h2>
 <div class="form-grid">
 ${ui.textField({ label: 'Search', name: 'q', value: q.q || '', placeholder: 'Chery, Tiggo, SUV, Alexandria' })}
 ${ui.selectField({ label: 'Brand', name: 'brand', value: q.brand || '', options: withCurrent(brandOptions(db), q.brand) })}
 ${ui.textField({ label: 'Model', name: 'model', value: q.model || '', placeholder: 'e.g. Corolla' })}
 ${ui.selectField({ label: 'Body type', name: 'body', value: q.body || '', options: withCurrent(bodyOptions, q.body) })}
 ${ui.selectField({ label: 'Fuel', name: 'fuel', value: q.fuel || '', options: withCurrent(fuelOptions, q.fuel) })}
 ${ui.selectField({ label: 'Gearbox', name: 'gearbox', value: q.gearbox || '', options: withCurrent(gearboxOptions, q.gearbox) })}
 ${ui.selectField({ label: 'Colour', name: 'color', value: q.color || '', options: withCurrent(colourOptions, q.color) })}
 <div class="colour-picker" role="group" aria-label="Pick a colour">
 ${colourPickerLinks(q)}
 </div>
 ${ui.selectField({ label: 'Branch', name: 'branch', value: q.branch || (rememberedBranch ? String(rememberedBranch) : ''), options: withCurrent(branchOptions(db), q.branch) })}
 ${ui.selectField({ label: 'From year', name: 'yearMin', value: q.yearMin || '', options: withCurrent(yearOptions, q.yearMin) })}
 ${ui.selectField({ label: 'To year', name: 'yearMax', value: q.yearMax || '', options: withCurrent(yearOptions, q.yearMax) })}
 ${ui.selectField({ label: 'Maximum mileage', name: 'mileageMax', value: q.mileageMax || '', options: withCurrent(mileageOptions, q.mileageMax) })}
 ${ui.selectField({ label: 'Maximum price', name: 'priceMax', value: q.priceMax || '', options: withCurrent(priceOptions, q.priceMax, q.priceMax ? `Up to ${money(Number(q.priceMax))}` : '') })}
 ${ui.selectField({ label: 'Status', name: 'status', value: status, options: [...PUBLIC_STATUSES, ANY_STATUS] })}
 ${ui.selectField({ label: 'Sort by', name: 'sort', value: q.sort || 'newest', options: [
 { value: 'newest', label: 'Newest arrivals' },
 { value: 'since-visit', label: 'New since your last visit' },
 { value: 'price-asc', label: 'Price: low to high' },
 { value: 'price-desc', label: 'Price: high to low' },
 { value: 'year-desc', label: 'Newest model year' },
 { value: 'nearest', label: 'Nearest branch first' },
 ] })}
 </div>
 <div class="filters-actions">
 <button class="btn btn-primary" type="submit">Apply filters</button>
 <a class="btn btn-ghost" href="/cars">Reset</a>
 </div>
 </form>

 <div class="browse-results">
 <div class="section-head">
 <div>
 <h1>Cars</h1>
 <p class="muted">${total.toLocaleString('en-US')} car${total === 1 ? '' : 's'} in stock${total ? `, page ${page} of ${pages}` : ''}.</p>
 </div>
 </div>
 ${chipRow}
 ${saveSearchBlock}
 ${cars.length
 ? `<div class="car-grid" data-total="${total}">${cars.map((car, index) => carCard(car, { eager: index < 1 })).join('')}</div>`
 : q.sort === 'since-visit' && previousVisit
 ? ui.emptyState('Nothing new since your last visit', 'Nothing has arrived since you were last here. The whole showroom is one tap away.', '<a class="btn btn-primary" href="/cars">See everything in stock</a>')
 : hasFilters(q)
 ? (() => {
     const near = nearestMatch(db, FROM, clauses, q);
     if (!near) {
       return ui.emptyState('No cars match these filters', 'Try a different brand, body type or branch, or clear the filters to see the whole showroom.', clearFiltersAction(ctx, q));
     }
     return ui.emptyState(
       'No cars match these filters',
       `Nothing matches all of these filters. Without ${near.name} there ${near.count === 1 ? 'is' : 'are'} ${near.count.toLocaleString('en-US')} ${near.count === 1 ? 'car' : 'cars'}.`,
       `<a class="btn btn-primary" href="${h(near.href)}">Drop ${near.name}</a> ${clearFiltersAction(ctx, q)}`,
     );
   })()
 : ui.emptyState('Nothing in stock right now', 'No car is on sale in this branch today. Try another branch, or come back soon.')}
 ${ui.pagination(ctx, { page, pages, total })}
 </div>
 </section>
 `;

 return ctx.html(ui.layout(ctx, { title: 'Browse cars', body }));
}

/* ---------------------------------------------------------------------------
 * Car details
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * The car gallery
 *
 * The photographs staff uploaded for the car, with a main picture and
 * thumbnails; a car with none falls back to the generated plate. Plus the share
 * row: a WhatsApp
 * message pre-filled with the car and its price, the compare button, and the
 * QR code.
 * ------------------------------------------------------------------------- */

function carGalleryBlock(ctx, car, carPhotos) {
 const photos = carPhotos && carPhotos.length ? carPhotos : [];
 // Only real photographs are frames. A car with no photograph gets the one
 // brand-and-model plate from ui.carArt, not six identical plates pretending to
 // be views of a car turning.
 const frames = photos;
 const gallery = ui.carGallery(car, frames);
 const videos = (() => {
 try {
 const rows = ctx.db.prepare('SELECT Title, Url FROM CarVideo WHERE CarID = ? ORDER BY VideoID').all(car.CarID);
 if (!rows.length) return '';
 return `<section class="card">
 <div class="card-head"><h2>Video</h2></div>
 <ul class="drop-list">
 ${rows.map((row) => `<li><a href="${h(row.Url)}" target="_blank" rel="noopener">${h(row.Title)}</a></li>`).join('')}
 </ul>
 </section>`;
 } catch (err) {
 return '';
 }
 })();
 const waText = `${car.Brand} ${car.Model} ${car.Year} - ${money(car.Price)}`;
 const waPhone = String(car.BranchPhone || '').replace(/[^0-9]/g, '');
 const share = `<div class="card buy-card share-card">
 <div class="form-actions">
 <a class="btn btn-ghost btn-sm" href="https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">Ask on WhatsApp</a>
 ${ctx.session && (ctx.session.compare || []).map(Number).includes(Number(car.CarID))
 ? `<form method="post" action="/compare/remove/${car.CarID}" class="inline">${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Remove from compare</button></form>`
 : `<form method="post" action="/compare/add/${car.CarID}" class="inline">${csrfField(ctx)}<input type="hidden" name="next" value="/cars/${car.CarID}"><button class="btn btn-ghost btn-sm" type="submit">Add to compare</button></form>`}
 <a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}/qr.svg" download="autohub-${car.CarID}.svg">QR code</a>
 <a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}/spec-sheet">Printable spec sheet</a>
 <a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}/sticker">Window sticker</a>
 <input class="input input-sm car-link" id="car-link" type="text" readonly value="${h(ui.siteOrigin(ctx))}/cars/${car.CarID}" aria-label="Link to this car">
 <button class="btn btn-ghost btn-sm" type="button" data-copy-target="car-link">Copy the link</button>
 </div>
 </div>`;
 return `${gallery}${ui.carSpin(frames, `${car.Brand} ${car.Model}`)}${videos}${share}`;
}

/**
 * What a search engine reads about one car.
 *
 * The page itself is written for a person. This is the same car said in the
 * language a crawler understands: a description that names the model and its
 * price instead of the site's generic line, the page's canonical address, and a
 * schema.org Car with the price, the currency, the mileage and whether the car
 * can still be bought. The model pages already carried this; the car page - the
 * address a printed QR code opens - carried none of it.
 */
function carMeta(ctx, car) {
  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  const price = Number(car.Price).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const specs = [car.BodyType, car.Fuel, car.Transmission].filter(Boolean).join(', ');
  // The branch name already starts with the showroom's name, so the sentence
  // says it once: "at Auto Hub Auto Hub Alexandria" was what a search result
  // showed for every car.
  const english = `${car.Brand} ${car.Model} ${car.Year}${specs ? `, ${specs}` : ''} - EGP ${price} at ${car.BranchName}. Photographs, the full specification, the instalment calculator and a test drive on the car's page.`;
  // The Arabic sentence names the car and its price and nothing else: the body
  // types in this database are English words ("SUV", "Electric"), and a sentence
  // that mixes them is the half-Arabic line this project keeps having to fix.
  const arabic = `${car.Brand} ${car.Model} ${car.Year} بسعر ${price} جنيه في ${translateText(car.BranchName)}. الصور والمواصفات الكاملة وحاسبة التقسيط وحجز تجربة قيادة على صفحة العربية.`;
  const url = `${publicBase(ctx)}/cars/${car.CarID}`;
  const availability =
    car.Status === 'Available'
      ? 'https://schema.org/InStock'
      : car.Status === 'Reserved'
        ? 'https://schema.org/LimitedAvailability'
        : 'https://schema.org/SoldOut';
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${car.Brand} ${car.Model}`,
    brand: { '@type': 'Brand', name: car.Brand },
    model: car.Model,
    vehicleModelDate: String(car.Year),
    bodyType: car.BodyType || undefined,
    fuelType: car.Fuel || undefined,
    vehicleTransmission: car.Transmission || undefined,
    seatingCapacity: car.Seats || undefined,
    color: car.Color || undefined,
    vehicleIdentificationNumber: car.VIN || undefined,
    mileageFromOdometer:
      car.Mileage === null || car.Mileage === undefined
        ? undefined
        : { '@type': 'QuantitativeValue', value: Number(car.Mileage), unitCode: 'KMT' },
    sku: `AH-${String(car.CarID).padStart(4, '0')}`,
    url,
    offers: {
      '@type': 'Offer',
      price: Number(car.Price),
      priceCurrency: 'EGP',
      availability,
      url,
      seller: { '@type': 'AutoDealer', name: car.BranchName },
    },
  };
  // The page's own language goes first, because that is the one a crawler reads;
  // the other language sits beside it for anyone the page is not written for.
  const primary = lang === 'ar' ? arabic : english;
  const secondary = lang === 'ar' ? english : arabic;
  return `${ui.socialMeta(ctx, { title: `${car.Brand} ${car.Model}`, description: primary, lang })}
<meta name="description" lang="${lang === 'ar' ? 'en' : 'ar'}" content="${h(secondary)}">
<script type="application/ld+json">${JSON.stringify(structured)}</script>`;
}

function carDetail(ctx) {
 const db = ctx.db;
 carState.releaseExpiredHolds(db);
 const car = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
 COALESCE(bd.OpensAt, '09:00') AS OpensAt, COALESCE(bd.ClosesAt, '21:00') AS ClosesAt,
 COALESCE(bd.FridayOpensAt, '14:00') AS FridayOpensAt,
 sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.EngineCC, sp.Power, sp.Origin,
 sp.SafetyRating, sp.WarrantyMonths, b.DeliveryDays
 FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 LEFT JOIN BranchDetail bd ON bd.BranchID = b.BranchID
 WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 /* 466: the cars this visitor looked at before this one. The trail is kept in
 the session, most recent first, so it belongs to whoever is looking and not to
 the shop: a shared showroom computer does not hand one customer another's
 browsing, and nothing is written to the database for it. */
 const trail = Array.isArray(ctx.session && ctx.session.recentCars) ? ctx.session.recentCars.map(Number) : [];
 const before = trail.filter((id) => Number.isFinite(id) && id !== Number(car.CarID)).slice(0, 6);
 if (ctx.session) ctx.session.recentCars = [Number(car.CarID), ...before].slice(0, 8);
 const recentCars = before.length
 ? db
 .prepare(
 `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Price, c.Status, c.BranchID,
 b.Name AS BranchName, sp.BodyType
 FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 WHERE c.CarID IN (${before.map(() => '?').join(',')}) AND c.DeletedAt IS NULL
 AND c.Status IN ('Available', 'Reserved')`,
 )
 .all(...before)
 .sort((a, b) => before.indexOf(Number(a.CarID)) - before.indexOf(Number(b.CarID)))
 : [];

 /* 225: a car that has been through the workshop and is back on the floor says
   so, with the date the job finished. It reads the latest finished job rather
   than a flag, because the status itself is derived (src/cars.js): a car with no
   open job is Available again the moment the work is closed. */
 const lastService = db
 .prepare(
 `SELECT m.ServiceDate, s.UpdatedAt
 FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
 WHERE m.CarID = ? AND s.Status = 'Completed'
 ORDER BY s.UpdatedAt DESC, m.MaintenanceID DESC LIMIT 1`,
 )
 .get(car.CarID);
 const backFromService = car.Status === 'Available' && lastService ? lastService : null;

 const carPhotos = photos.photosForCar(db, car.CarID);
 const user = ctx.user;
 const isStaff = user && (user.role === 'admin' || user.role === 'employee' || user.role === 'manager');
 const owns =
 user &&
 user.role === 'customer' &&
 db
 .prepare('SELECT SaleID FROM LiveSale WHERE CarID = ? AND CustomerID = ?')
 .get(car.CarID, user.id);

 const myDrive =
 user && user.role === 'customer'
 ? db
 .prepare(
 `SELECT * FROM TestDrive WHERE CarID = ? AND CustomerID = ?
 AND Status IN ('Pending', 'Confirmed') ORDER BY DriveDate LIMIT 1`,
 )
 .get(car.CarID, user.id)
 : null;
 const myPendingSale =
 user && user.role === 'customer'
 ? db
 .prepare("SELECT * FROM PurchaseRequest WHERE CarID = ? AND CustomerID = ? AND Status = 'Pending'")
 .get(car.CarID, user.id)
 : null;

 /* 4: a price that moved is worth saying out loud on the car's own page. The
 staff screen already writes these rows; here they are read back. */
 /* 6: three cars that answer the same need as this one - the same body type or
 the same brand, nearest in price first - so the page does not end in a dead end. */
 const similar = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, sp.BodyType
 FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 WHERE c.CarID != ? AND c.DeletedAt IS NULL AND c.Status = 'Available'
 AND (c.Brand = ? OR sp.BodyType = ?)
 ORDER BY ABS(c.Price - ?), c.CarID LIMIT 3`,
 )
 .all(car.CarID, car.Brand, car.BodyType || '', Number(car.Price));
 photos.attachPhotos(db, similar);

 const priceHistory = db
 .prepare(
 `SELECT OldPrice, NewPrice, ChangedAt FROM CarPriceHistory
 WHERE CarID = ? ORDER BY ChangedAt DESC LIMIT 3`,
 )
 .all(car.CarID);

 const hold = carState.activeHold(db, car.CarID);
 const heldByMe = Boolean(hold && ctx.user && hold.customerId === Number(ctx.user.id));
 const canDrive = car.Status === 'Available';
 /* 210: a car in the workshop cannot be sold, so the page says it in a line of its
    own rather than leaving a buyer to work it out from the status pill. */
 const serviceNote =
  car.Status === 'In Maintenance'
   ? `<p class="action-note action-note-warn">In service - not for sale</p>`
   : '';
 const canBuy = car.Status === 'Available';
 const minDate = offsetDate(0);
 const maxDate = offsetDate(60);

 /* The service side of the car page is for everyone: an owner books and reads
    the record, a signed-in customer is pointed at his own cars, and a visitor
    is told how service booking works and where to sign in. */
 const serviceSection = owns
 ? `<section id="service" class="card">
 <h2>Service and maintenance</h2>
 <p>Every car we sell is serviced at our workshop, and the service record stays with the car.</p>
 <p>This car is yours. Keep the service record up to date.</p>
 <h3>Service history</h3>
 ${serviceTimeline(db, car.CarID)}
 <p><a class="btn btn-ghost" href="/cars/${car.CarID}/history">Service history</a></p>
 <h3>Book a service</h3>
 <form method="post" action="/maintenance" class="stack">
 ${csrfField(ctx)}
 <input type="hidden" name="carId" value="${car.CarID}">
 ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(1), attrs: `min="${minDate}" max="${maxDate}" data-when` })}
 ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: '10:00', attrs: 'min="08:00" max="17:30" data-when' })}
 ${ui.textField({ label: 'What needs doing?', name: 'description', placeholder: 'Periodic maintenance at 20,000 km' })}
 <button class="btn btn-primary" type="submit">Book appointment</button>
 </form>
 </section>`
 : user
 ? `<section id="service" class="card">
 <h2>Service and maintenance</h2>
 <p>Every car we sell is serviced at our workshop, and the service record stays with the car.</p>
 <p>Service booking is for a car you bought from Auto Hub. Your own cars and their service records are in your account.</p>
 <p><a class="btn btn-ghost" href="/account">Your account</a></p>
 </section>`
 : `<section id="service" class="card">
 <h2>Service and maintenance</h2>
 <p>Every car we sell is serviced at our workshop, and the service record stays with the car.</p>
 <p>Service booking is for a car you bought from Auto Hub. Log in to book a service for your car.</p>
 <p><a class="btn btn-ghost" href="/login?next=%2Faccount">Log in</a></p>
 </section>`;

 let actions = '';
 if (!user) {
 // Idea 97: a car that is no longer on sale must not invite a visitor to log in
 // and buy it. The page still opens - an invoice or an old message keeps working
 // - but it says where the car stands and points at the stock instead.
 if (car.Status === 'Sold') {
 actions = `<div class="card buy-card">
 <p class="action-note">This car has been sold.</p>
 <p class="form-actions"><a class="btn btn-primary" href="/cars">Browse cars</a></p>
 </div>`;
 } else if (car.Status !== 'Available') {
 // 210: a visitor deserves the reason, not just the verdict. A car in the
 // workshop is not on sale because the workshop has it.
 const why = car.Status === 'In Maintenance' ? 'In service - not for sale' : 'This car is not on sale right now.';
 actions = `<div class="card buy-card">
 <p class="action-note action-note-warn">${why}</p>
 <p class="form-actions"><a class="btn btn-primary" href="/cars">Browse cars</a></p>
 </div>`;
 } else {
 actions = `<div class="card buy-card">
 <p class="action-note">Log in to book a test drive or to buy this car.</p>
 <p class="form-actions">
 <a class="btn btn-primary" href="/login?next=%2Fcars%2F${car.CarID}">Log in to continue</a>
 <a class="btn btn-ghost" href="/register">Create an account</a>
 </p>
 </div>`;
 }
 } else if (isStaff) {
 actions = `<div class="card buy-card">
 <p class="action-note">You are signed in as staff.</p>
 <p class="form-actions">
 <a class="btn btn-primary" href="/staff/cars/${car.CarID}/edit">Edit this car</a>
 ${car.Status === 'Available' ? `<a class="btn btn-ghost" href="/staff/sales/new?carId=${car.CarID}">Record a sale</a>` : ''}
 </p>
 </div>`;
 } else {
 const blocks = [];
 if (owns) { /* the service block now lives in serviceSection */ }
 if (canDrive) {
 if (myDrive) {
 blocks.push(`<div class="card buy-card">
 <p class="action-note">You have a ${h(myDrive.Status.toLowerCase())} test drive on ${h(fmtWallDateTime(myDrive.DriveDate))}.</p>
 </div>`);
 } else {
 blocks.push(`<form method="post" action="/test-drives" class="card buy-card stack">
 ${csrfField(ctx)}
 <input type="hidden" name="carId" value="${car.CarID}">
 <h3 class="form-title">Book a test drive</h3>
 ${(() => {
 // 16: a booking form that does not say when the branch is open invites a
 // time nobody can keep. The hours come from the branch row, and the time
 // field refuses a slot outside them before the form is sent.
 const opens = car.OpensAt || '09:00';
 const closes = car.ClosesAt || '21:00';
 // A drive takes an hour, so the last one that fits starts an hour before the
 // branch closes; the field refuses a later time before the form is even sent.
 const lastStart = (() => {
   const [h, m] = String(closes).split(':').map(Number);
   const at = h * 60 + m - 60;
   return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
 })();
 const fridayOpens = car.FridayOpensAt || opens;
 const fridayNote = String(fridayOpens) === String(opens)
   ? ''
   : `<span class="muted small">On Friday it opens at ${h(fridayOpens)}.</span>`;
 return `<p class="hours-note"><span class="hours-label">Open</span> <strong>${h(opens)}–${h(closes)}</strong>
 <span class="muted small">Pick a time inside the branch hours. A drive takes an hour, so the last one starts at ${h(lastStart)}.</span>
 ${fridayNote}</p>
 ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(2), attrs: `min="${minDate}" max="${maxDate}" data-when` })}
 ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: opens, attrs: `min="${h(opens)}" max="${h(lastStart)}" data-when` })}`;
 })()}
 <button class="btn btn-primary" type="submit">Request test drive</button>
 <p class="muted small">The branch confirms your slot. We will show it in your account.</p>
 </form>`);
 }
 }
 if (serviceNote) blocks.push(serviceNote);
 if (canBuy) {
 if (myPendingSale) {
 blocks.push(`<div class="card buy-card">
 <p class="action-note">Your purchase request is waiting for the branch to confirm it.</p>
 </div>`);
 } else {
 blocks.push(`<form method="post" action="/purchases" class="card buy-card stack">
 ${csrfField(ctx)}
 <input type="hidden" name="carId" value="${car.CarID}">
 <h3 class="form-title">Buy this car</h3>
 ${ui.selectField({ label: 'Payment method', name: 'paymentMethod', value: 'Bank Transfer', options: ['Cash', 'Card', 'Bank Transfer', 'Installments'] })}
 <button class="btn btn-primary" type="submit">Request to buy</button>
 <p class="muted small">The branch confirms the sale and you get a contract and an invoice.</p>
 </form>`);
 }
 }
 if (ctx.user && ctx.user.role === 'customer') {
 // 24: keep the car for a day while the customer decides.
 // 99: a hold the customer can see running out. The countdown is worked out
 // from the same clock releaseExpiredHolds() uses, so the page and the release
 // never disagree about when the car goes back on sale.
 const left = hold ? carState.holdLeftText(carState.holdRemaining(hold.until)) : '';
 if (heldByMe) {
 blocks.push(`<form method="post" action="/cars/${car.CarID}/hold/release" class="card buy-card stack">
 ${csrfField(ctx)}
 <p class="hold-note"><span>Held for you until</span> <strong>${h(fmtDateTime(hold.until))}</strong> · <span>${h(left)}</span></p>
 <button class="btn btn-ghost" type="submit">Release my hold</button>
 </form>`);
 } else if (hold) {
 blocks.push(`<div class="card buy-card"><p class="hold-note muted"><span>Held until</span> <strong>${h(fmtDateTime(hold.until))}</strong> · <span>${h(left)}</span></p></div>`);
 } else if (car.Status === 'Available') {
 blocks.push(`<form method="post" action="/cars/${car.CarID}/hold" class="card buy-card stack">
 ${csrfField(ctx)}
 <p class="muted small">Hold this car for ${carState.HOLD_HOURS} hours in your name, and it stays yours until you book a test drive or buy it.</p>
 <button class="btn btn-ghost" type="submit">Hold it for ${carState.HOLD_HOURS} hours</button>
 </form>`);
 }
 }
 if (!blocks.length) {
 blocks.push(`<div class="card buy-card">
 <p class="action-note">This car is ${h(car.Status.toLowerCase())} and cannot be booked right now.</p>
 </div>`);
 }
 actions = blocks.join('');
 }

 const saved =
 ctx.user && ctx.user.role === 'customer'
 ? db.prepare('SELECT 1 AS yes FROM Favourite WHERE CustomerID = ? AND CarID = ?').get(ctx.user.id, car.CarID)
 : null;
 const favouriteButton =
 ctx.user && ctx.user.role === 'customer'
 ? `<form class="card buy-card fav-card" method="post" action="/account/favourites/${h(String(car.CarID))}" data-favourite>
 ${csrfField(ctx)}
 <input type="hidden" name="next" value="/cars/${h(String(car.CarID))}">
 <button class="btn btn-ghost btn-sm" type="submit">${saved ? 'Saved to your cars' : 'Save this car'}</button>
 </form>`
 : '';

 const body = `
 <nav class="breadcrumb" aria-label="Breadcrumb">
 <a href="/cars">Cars</a> <span aria-hidden="true">/</span> <span>${h(car.Brand)} ${h(car.Model)}</span>
 </nav>

 <div class="detail">
 <div class="detail-main">
 <header class="detail-head">
 <p class="eyebrow">${h(car.BodyType || 'Car')} · ${h(car.BranchName)} · stock AH-${String(car.CarID).padStart(4, '0')}</p>
 <h1>${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</h1>
 <p>${car.Featured ? '<span class="pill pill-featured">Featured</span> ' : ''}${statusPill(car.Status)}</p>
 ${backFromService ? `<p class="muted small" data-back-from-service>Back in stock after a service on ${h(fmtDate(backFromService.UpdatedAt || backFromService.ServiceDate))}.</p>` : ''}
 </header>

 ${carGalleryBlock(ctx, car, carPhotos)}

 <section class="card">
 <div class="card-head"><h2>Specifications</h2></div>
 <dl class="spec-grid">
 <div><dt>Brand</dt><dd>${h(car.Brand)}</dd></div>
 <div><dt>Model</dt><dd>${h(car.Model)}</dd></div>
 <div><dt>Body type</dt><dd>${h(car.BodyType || '-')}</dd></div>
 <div><dt>Year</dt><dd>${h(car.Year)}</dd></div>
 <div><dt>Colour</dt><dd>${ui.colourSwatch(car.Color)}${h(car.Color || '-')}</dd></div>
 ${car.Mileage === null || car.Mileage === undefined ? '' : `<div><dt>Mileage</dt><dd dir="ltr">${h(Number(car.Mileage).toLocaleString('en-US'))} km</dd></div>`}
 <div><dt>Fuel</dt><dd>${h(car.Fuel || '-')}</dd></div>
 <div><dt>Gearbox</dt><dd>${h(car.Transmission || '-')}</dd></div>
 <div><dt>Engine</dt><dd>${car.EngineCC ? `${h(String(car.EngineCC))} cc` : 'Electric'}</dd></div>
 <div><dt>Power</dt><dd>${car.Power ? `${h(String(car.Power))} hp` : '-'}</dd></div>
 <div><dt>Seats</dt><dd>${h(String(car.Seats || 5))}</dd></div>
 ${car.VIN ? `<div><dt>VIN</dt><dd dir="ltr">${h(car.VIN)}</dd></div>` : ''}
 <div><dt>Origin</dt><dd>${h(car.Origin || '-')}</dd></div>
 <div><dt>Price</dt><dd>${money(car.Price)}</dd></div>
 <div><dt>Status</dt><dd>${statusPill(car.Status)}</dd></div>
 <div><dt>Branch</dt><dd>${h(car.BranchName)}</dd></div>
 <div><dt>Stock number</dt><dd>AH-${String(car.CarID).padStart(4, '0')}</dd></div>
 </dl>
 </section>

 <section class="card">
 <div class="card-head"><h2>Safety and warranty</h2></div>
 <dl class="spec-grid">
 <div><dt>Safety rating</dt><dd>${car.SafetyRating ? `<span dir="ltr">${h(String(car.SafetyRating))} / 5</span>` : 'Not recorded'}</dd></div>
 <div><dt>Warranty</dt><dd>${car.WarrantyMonths ? `${h(String(car.WarrantyMonths))} months` : 'Not recorded'}</dd></div>
 <div><dt>Delivery from this branch</dt><dd>${car.DeliveryDays ? `About ${h(String(car.DeliveryDays))} days` : 'Ask the branch'}</dd></div>
 </dl>
 </section>

 <section class="card">
 <div class="card-head"><h2>Where to find it</h2></div>
 <p>${h(car.BranchLocation)}</p>
 <p>${icon('phone')} ${ui.phoneText(car.BranchPhone)} · <span>${h(car.BranchName)}</span></p>
 </section>

 ${serviceSection}
 </div>

 <aside class="detail-side">
 <div class="card buy-card price-card">
 <p class="big-price">${money(car.Price)}</p>
 ${
   priceHistory.length
     ? `<p class="price-history small">${priceHistory
         .map(
           (row) =>
             `<span class="price-was">${money(row.OldPrice)}</span> <span aria-hidden="true">&rarr;</span> <span class="price-now">${money(row.NewPrice)}</span> <span class="muted">${h(fmtDate(row.ChangedAt))}</span>`,
         )
         .join('<br>')}</p>
       <p class="muted small">Price history</p>`
     : ''
 }
 <p class="muted">${h(car.BranchName)}</p>
 <p class="muted small">${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</p>
 </div>

 <div class="card buy-card calc-card" data-instalment data-price="${Number(car.Price)}">
 <h3 class="form-title">Instalment calculator</h3>
 <label class="calc-range" for="calc-down">Down payment <output id="calc-down-out" data-down-out>20%</output>
 <input id="calc-down" type="range" min="0" max="60" step="5" value="20" data-down>
 </label>
 <label class="calc-range" for="calc-years">Years <output id="calc-years-out" data-years-out>5</output>
 <input id="calc-years" type="range" min="1" max="7" step="1" value="5" data-years>
 </label>
 <p class="calc-result">Estimated monthly payment <strong data-monthly>--</strong></p>
 <p class="calc-result">Total paid over the term <strong data-total>--</strong></p>
 <p class="calc-extra muted small">Of which <strong data-extra>--</strong> is the cost of the instalments, over the cash price.</p>
 <p class="muted small">21.5% annual rate, estimate only</p>
 <p><a class="btn btn-ghost btn-sm" href="/cars/${h(String(car.CarID))}/instalments">Show the month-by-month plan</a></p>
 </div>

 ${actions}
 ${favouriteButton}

 <div class="card buy-card qr-card">
 <h3 class="form-title">Scan on your phone</h3>
 <p class="muted small">Opens this car's page. Useful on the showroom floor.</p>
 <p><img src="/cars/${car.CarID}/qr.svg" alt="QR code for ${h(car.Brand)} ${h(car.Model)}" width="132" height="132" loading="lazy"></p>
 <p><a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}/qr.svg" download="autohub-${car.CarID}.svg">Download the QR code</a></p>
 </div>
 </aside>
 </div>

 ${
   recentCars.length
     ? `<section class="section" id="recently-viewed">
 <div class="section-head">
 <h2>Recently viewed</h2>
 </div>
 <div class="car-grid">${recentCars.map(carCard).join('')}</div>
 </section>`
     : ''
 }

 ${
   similar.length
     ? `<section class="section" id="similar">
 <div class="section-head">
 <h2>Similar cars</h2>
 <a class="btn btn-ghost btn-sm" href="/cars?brand=${encodeURIComponent(car.Brand)}">More ${h(car.Brand)}</a>
 </div>
 <div class="car-grid">${similar.map(carCard).join('')}</div>
 </section>`
     : ''
 }
 `;

 return ctx.html(ui.layout(ctx, { title: `${car.Brand} ${car.Model}`, body, meta: carMeta(ctx, car) }));
}

/**
 * 201: the last few visits, as a timeline on the car page.
 *
 * The record was one link away, which is the right place for the whole file but
 * the wrong place for the question a person actually asks - when was this car
 * last in, and what was done. The timeline answers that without leaving the page.
 */
function serviceTimeline(db, carId) {
  const visits = db
    .prepare(
      `SELECT m.MaintenanceID, m.ServiceDate, m.Description, m.Cost, COALESCE(st.Status, 'Scheduled') AS ServiceStatus
       FROM Maintenance m LEFT JOIN ServiceStatus st ON st.MaintenanceID = m.MaintenanceID
       WHERE m.CarID = ? ORDER BY m.ServiceDate DESC LIMIT 5`,
    )
    .all(carId);
  if (!visits.length) return '<p class="muted small">No service visits yet.</p>';
  const items = visits
    .map((visit) => {
      const open = visit.ServiceStatus !== 'Completed';
      return `<li class="timeline-item${open ? ' is-open' : ''}">
        <span class="timeline-dot"></span>
        <span class="timeline-when">${h(fmtWallDate(visit.ServiceDate))}</span>
        <span class="timeline-what">${h(visit.Description)}</span>
        <span class="timeline-meta">${statusPill(visit.ServiceStatus)} <span class="timeline-cost">${money(visit.Cost)}</span></span>
        ${visitPhotos(db, visit.MaintenanceID)}
      </li>`;
    })
    .join('');
  return `<ol class="timeline">${items}</ol>`;
}

/**
 * 212: the photographs the workshop took of the fault on this visit. A customer
 * reading their own service history is the person those pictures were taken for.
 */
function visitPhotos(db, maintenanceId) {
  const photos = db
    .prepare('SELECT Url, Caption FROM JobPhoto WHERE MaintenanceID = ? ORDER BY JobPhotoID LIMIT 4')
    .all(maintenanceId);
  if (!photos.length) return '';
  return `<span class="timeline-photos">${photos
    .map(
      (photo) =>
        `<a href="${h(photo.Url)}" target="_blank" rel="noopener"><img src="${h(photo.Url)}" alt="${h(photo.Caption || 'Photo of the fault')}" loading="lazy"></a>`,
    )
    .join('')}</span>`;
}

/* ---------------------------------------------------------------------------
 * Service history of one car
 * ------------------------------------------------------------------------- */

function carHistory(ctx) {
 const db = ctx.db;
 const car = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const user = ctx.user;
 const isStaff = user && (user.role === 'admin' || user.role === 'employee' || user.role === 'manager');
 const sale = db
 .prepare('SELECT * FROM LiveSale WHERE CarID = ?')
 .get(car.CarID);
 const isOwner = user && user.role === 'customer' && sale && sale.CustomerID === user.id;
 if (!isStaff && !isOwner) {
 ctx.flash('error', 'You can only see the service history of a car you own.');
 return ctx.redirect('/account');
 }

 const records = db
 .prepare(
 `SELECT m.*, COALESCE(st.Status, 'Scheduled') AS ServiceStatus, cu.Name AS CustomerName
 FROM Maintenance m
 LEFT JOIN ServiceStatus st ON st.MaintenanceID = m.MaintenanceID
 JOIN Customer cu ON cu.CustomerID = m.CustomerID
 WHERE m.CarID = ? ORDER BY m.ServiceDate DESC`,
 )
 .all(car.CarID);
 const totalCost = records
 .filter((row) => row.ServiceStatus === 'Completed')
 .reduce((sum, row) => sum + Number(row.Cost), 0);

 const rows = records.length
 ? records
 .map(
 (row) => `
 
 ${h(fmtWallDateTime(row.ServiceDate))} 
 ${h(row.Description)} 
 ${statusPill(row.ServiceStatus)} 
 ${money(row.Cost)} 
 `,
 )
 .join('')
 : ` No service records yet. `;

 const myRatings = new Map();
 if (isOwner) {
 for (const row of db.prepare('SELECT MaintenanceID, Stars, Comment FROM ServiceRating WHERE CustomerID = ?').all(user.id)) {
 myRatings.set(row.MaintenanceID, row);
 }
 }
 const rateable = isOwner ? records.filter((record) => record.ServiceStatus === 'Completed') : [];
 const ratingCard = rateable.length
 ? ` 
 Rate the service 
 How did the workshop do? Your rating stays with the service record. 
 
 ${rateable
 .map((record) => {
 const mine = myRatings.get(record.MaintenanceID);
 if (mine) {
 return ` ${'\u2605'.repeat(mine.Stars)}${'\u2606'.repeat(5 - mine.Stars)} ${h(record.Description)} - ${fmtWallDate(record.ServiceDate)} `;
 }
 return ` 
 ${csrfField(ctx)}
 
 ${h(record.Description)} (${fmtWallDate(record.ServiceDate)}) 
 
 5 stars 4 stars 3 stars 2 stars 1 star 
 
 
 
 Comment (optional) 
 
 
 Send rating 
 `;
 })
 .join('')}
 
 `
 : '';

 const body = `
 Cars / ${h(car.Brand)} ${h(car.Model)} / Service history 
 
 
 Service history 
 ${h(car.Brand)} ${h(car.Model)} ${h(car.Year)} · stock AH-${String(car.CarID).padStart(4, '0')} · ${h(car.BranchName)} 
 
 
 <a class="btn btn-ghost" href="/cars/${car.CarID}"><span>Back to the car</span></a>
 <a class="btn btn-ghost" href="/cars/${car.CarID}/history.pdf"><span>Download PDF</span></a> 
 
 
 
 <span class="stat"><span class="stat-label">Visits</span> <strong>${records.length}</strong></span>
 <span class="stat"><span class="stat-label">Total spent</span> <strong>${money(totalCost)}</strong></span>
 <span class="stat"><span class="stat-label">Open jobs</span> <strong>${records.filter((r) => ['Scheduled', 'In Progress'].includes(r.Status)).length}</strong></span>
 
 
 
 
 <th>Date</th><th>Work done</th><th>Status</th><th>Cost</th>
 ${rows} 
 
 
 
 ${ratingCard}`;

 const shell = isStaff
 ? ui.staffLayout(ctx, { title: 'Service history', subtitle: `${car.Brand} ${car.Model} ${car.Year}`, body, active: '/staff/maintenance' })
 : ui.layout(ctx, { title: 'Service history', body });
 return ctx.html(shell);
}

/* ---------------------------------------------------------------------------
 * Authentication
 * ------------------------------------------------------------------------- */

/* The one-click role buttons on the login page. Each button is its own small
 * form, so pressing it really posts and really opens a session; the password
 * never appears in the page at all. */
function demoRoles(ctx) {
 const roles = [
 { role: 'admin', label: 'Admin', can: 'Everything: all branches, staff, reports and the activity log.' },
 { role: 'sales', label: 'Sales employee', can: 'Cars, test drives, sales and invoices for one branch.' },
 { role: 'customer', label: 'Customer', can: 'Browse, book a test drive, buy, and see only their own documents.' },
 { role: 'viewer', label: 'Read-only tour', can: 'The whole staff console, every page open, nothing changeable.' },
 ];
 return roles.map((r) => `
 <form method="post" action="/demo-login/${r.role}" style="display:flex;flex-direction:column;gap:2px;margin:8px 0">
 ${csrfField(ctx)}
 <button type="submit" class="btn" style="text-align:start">Log in as ${r.label}</button>
 <small style="opacity:.75">${r.can}</small>
 </form>`).join('');
}

function loginPage(ctx) {
 const next = typeof ctx.query.next === 'string' ? ctx.query.next : '';
 const body = `
 <section class="auth">
 <div class="form-card">
 <h1 class="form-title">Welcome back</h1>
 <p class="muted">Log in to book a test drive, buy a car or open the staff dashboard.</p>

 <div class="card">
 <div class="card-head"><h2>Log in with one click</h2></div>
 <p class="muted small">Press a role and the demo signs in for you. Every one of these is a demo account on demo data.</p>
 ${demoRoles(ctx)}
 <form method="post" action="/guest/enter" style="display:flex;flex-direction:column;gap:2px;margin:12px 0 0">
 ${csrfField(ctx)}
 <button type="submit" class="btn btn-ghost" style="text-align:start">Enter as a guest</button>
 <small style="opacity:.75">Look around without an account: a read-only dashboard, nothing to change.</small>
 </form>
 </div>

 <form class="auth-form stack" method="post" action="/login">
 ${csrfField(ctx)}
 <input type="hidden" name="next" value="${h(next)}">
 ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: ctx.body.email || '', error: ctx.formErrors && ctx.formErrors.email })}
 ${ui.textField({ label: 'Password', name: 'password', type: 'password', error: ctx.formErrors && ctx.formErrors.password })}
 <button class="btn btn-primary btn-block" type="submit">Log in</button>
 </form>
 <p class="muted small">${loginGuard.MAX_FAILS} wrong passwords on one address lock it for ${loginGuard.LOCK_MINUTES} minutes. A right password clears the count.</p>

 <p class="muted small">New here? <a href="/register">Create a customer account</a></p>
 </div>
 </section>
 `;

 return ctx.html(ui.layout(ctx, { title: 'Log in', body }));
}

/** A signed-in person gets their saved theme back, in any browser. */
function applySavedPreference(ctx) {
  const saved = readPreference(ctx.db, ctx.user);
  if (saved && saved.Theme) ctx.session.theme = saved.Theme;
  return saved;
}

function loginSubmit(ctx) {
 const db = ctx.db;
 const form = new Form(ctx.body);
 const email = form.email('email', 'Email');
 const password = form.raw('password');

 /* 179: five wrong passwords shut the door on this email for a while. The check
    comes before the password is looked at, so a locked account cannot be guessed
    through, and the page says how long is left. */
 const lock = email ? loginGuard.lockState(db, email) : { locked: false, minutes: 0 };
 if (lock.locked) {
 ctx.formErrors = { password: loginGuard.lockedMessage(lock.minutes) };
 ctx.body.email = email;
 return loginPage(ctx);
 }

 const account = email ? findLoginAccount(db, email) : null;
 const correct = account && verifyPassword(password, account.password);

 /* 181: a switched-off staff account cannot sign in even with the right
    password, and the page says why. The check comes after the password, so it
    tells a stranger nothing about which emails exist. */
 if (correct && account.deactivated) {
 ctx.formErrors = { password: 'This staff account has been switched off. Ask an administrator to switch it back on.' };
 ctx.body.email = email;
 return loginPage(ctx);
 }

 if (!form.valid() || !correct) {
 ctx.formErrors = { ...form.errors };
 if (!form.errors.password && !correct) {
 const after = email ? loginGuard.recordFailure(db, email) : { locked: false, minutes: 0 };
 ctx.formErrors.password = after.locked
 ? loginGuard.lockedMessage(after.minutes)
 : 'Email or password is not correct.';
 }
 ctx.body.email = email;
 return loginPage(ctx);
 }

 // The password was right: whatever was counted against this email goes away.
 if (email) loginGuard.clear(db, email);

 startSession(ctx.session, { id: account.id, role: account.role });
  ctx.user = { id: account.id, role: account.role };
  applySavedPreference(ctx);
 logActivity(db, {
 actorType: account.role,
 actorId: account.id,
 actorName: account.name,
 action: 'Logged in',
 details: `Signed in as ${account.role}`,
 });
 ctx.flash('success', `Welcome back, ${account.name}.`);

 const next = typeof ctx.body.next === 'string' ? ctx.body.next : '';
 const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '';
 if (safeNext) return ctx.redirect(safeNext);
 return ctx.redirect(account.role === 'customer' ? '/account' : '/staff');
}

/* POST /demo-login/:role - the login page's role buttons land here. The demo
 * accounts are looked up in the database by role, so no password is ever
 * written into the page and the buttons cannot be used to reach anything the
 * role could not already reach. */
function demoLogin(ctx) {
 const byRole = {
 admin: 'admin@autohub.eg',
 sales: 'karim@autohub.eg',
 customer: 'customer@autohub.eg',
 viewer: 'demo@autohub.eg', // 186: the read-only console account
 };
 const email = byRole[String((ctx.params && ctx.params.role) || '')];
 const account = email ? findLoginAccount(ctx.db, email) : null;
 if (!account) {
 ctx.flash('error', 'That demo account is not available.');
 return ctx.redirect('/login');
 }
 startSession(ctx.session, { id: account.id, role: account.role });
  ctx.user = { id: account.id, role: account.role };
  applySavedPreference(ctx);
 logActivity(ctx.db, {
 actorType: account.role,
 actorId: account.id,
 actorName: account.name,
 action: 'Logged in',
 details: 'Demo role button',
 });
 ctx.flash('success', `Welcome back, ${account.name}.`);
 return ctx.redirect(account.role === 'customer' ? '/account' : '/staff');
}

/**
 * Idea 64: a guest door.
 *
 * A visitor who does not want an account should still be able to see what the
 * showroom looks like from the inside. One press on the sign-in page puts them
 * in guest mode and lands them on a dashboard built from read-only queries:
 * no form on the page writes anything, and every route that could change data
 * still needs a real account, so there is nothing to lock down here.
 */
function guestDashboard(ctx) {
  const db = ctx.db;
  const stats = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM Car WHERE Status = 'Available') AS Cars,
              (SELECT COUNT(*) FROM Branch) AS Branches,
              (SELECT COUNT(*) FROM Car WHERE Status = 'Available' AND ArrivalDate >= date('now', '-30 days')) AS Fresh,
              (SELECT CAST(AVG(Price) AS INTEGER) FROM Car WHERE Status = 'Available') AS Average`,
    )
    .get();
  const newest = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName FROM Car c LEFT JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.Status = 'Available' ORDER BY c.ArrivalDate DESC, c.CarID DESC LIMIT 6`,
    )
    .all();
  const branches = db
    .prepare(
      `SELECT b.Name AS Name, COUNT(c.CarID) AS Units
       FROM Branch b LEFT JOIN Car c ON c.BranchID = b.BranchID AND c.Status = 'Available'
       GROUP BY b.BranchID ORDER BY b.Name`,
    )
    .all();

  const banner = ctx.session && ctx.session.guest
    ? `<div class="guest-note" role="status">
        <p><strong>Guest mode</strong> <span>Everything on this page is read-only. Nothing you press here can change the showroom.</span></p>
        <form method="post" action="/guest/leave" class="inline">${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Leave guest mode</button></form>
      </div>`
    : `<div class="guest-note" role="status">
        <p><strong>Read-only view</strong> <span>This is the showroom at a glance. To buy a car, book a test drive or open the staff console, sign in.</span></p>
        <a class="btn btn-primary btn-sm" href="/login">Sign in</a>
      </div>`;

  const body = `
  <section class="guest">
    <h1>The showroom at a glance</h1>
    <p class="muted">Live numbers from the demo showroom, refreshed on every visit.</p>
    ${banner}
    <div class="stat-row">
      <div class="stat"><p class="stat-label">Cars on sale</p><p class="stat-value">${h(stats.Cars.toLocaleString('en-US'))}</p></div>
      <div class="stat"><p class="stat-label">Branches</p><p class="stat-value">${h(String(stats.Branches))}</p></div>
      <div class="stat"><p class="stat-label">Arrived this month</p><p class="stat-value">${h(stats.Fresh.toLocaleString('en-US'))}</p></div>
      <div class="stat"><p class="stat-label">Average price</p><p class="stat-value">${money(stats.Average)}</p></div>
    </div>
    <h2 class="guest-h2">Newest arrivals</h2>
    <div class="car-grid">${newest.map((car) => carCard(car)).join('')}</div>
    <h2 class="guest-h2">Where the cars are</h2>
    <div class="table-wrap"><table class="table data">
      <thead><tr><th>Branch</th><th class="num">Cars on sale</th></tr></thead>
      <tbody>${branches.map((row) => `<tr><td>${h(row.Name)}</td><td class="num">${h(row.Units.toLocaleString('en-US'))}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="muted small">Nothing on this page is a form that writes: the numbers come from the same tables the console reads.</p>
  </section>`;

  return ctx.html(ui.layout(ctx, { title: 'The showroom at a glance', body, active: '/guest' }));
}

function enterGuest(ctx) {
  // Guest mode is a flag on the session, not an account: no role, no id, so
  // every guarded route still turns a guest away by itself.
  ctx.session.guest = true;
  ctx.session.userId = null;
  ctx.session.role = null;
  ctx.flash('success', 'You are browsing as a guest. Nothing here can be changed.');
  return ctx.redirect('/guest');
}

function leaveGuest(ctx) {
  ctx.session.guest = false;
  ctx.flash('success', 'Guest mode is off.');
  return ctx.redirect('/');
}

function registerPage(ctx) {
 const body = `
 <section class="auth">
 <div class="form-card">
 <h1 class="form-title">Create your account</h1>
 <p class="muted">One account to book test drives, buy a car and follow every service visit.</p>

 <ul class="checklist">
 <li>${icon('check')} Book a test drive in a few clicks</li>
 <li>${icon('check')} Buy online and download your contract and invoice</li>
 <li>${icon('check')} Keep the service history of your car in one place</li>
 </ul>

 <form class="auth-form stack" method="post" action="/register">
 ${csrfField(ctx)}
 ${ui.textField({ label: 'Full name', name: 'name', value: (ctx.formValues && ctx.formValues.name) || '', error: ctx.formErrors && ctx.formErrors.name })}
 ${ui.textField({ label: 'Phone', name: 'phone', value: (ctx.formValues && ctx.formValues.phone) || '', placeholder: '+20 1XX XXX XXXX', error: ctx.formErrors && ctx.formErrors.phone })}
 ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: (ctx.formValues && ctx.formValues.email) || '', error: ctx.formErrors && ctx.formErrors.email })}
 ${ui.textField({ label: 'Password', name: 'password', type: 'password', hint: 'At least 8 characters.', error: ctx.formErrors && ctx.formErrors.password })}
 ${ui.textField({ label: 'Confirm password', name: 'confirm', type: 'password', error: ctx.formErrors && ctx.formErrors.confirm })}
 <button class="btn btn-primary btn-block" type="submit">Create account</button>
 </form>

 <p class="muted small">Already registered? <a href="/login">Log in</a></p>
 </div>
 </section>
 `;

 return ctx.html(ui.layout(ctx, { title: 'Create account', body }));
}

function registerSubmit(ctx) {
 const db = ctx.db;
 const form = new Form(ctx.body);
 const name = form.text('name', 'Full name', { max: 100 });
 const phone = form.phone('phone', 'Phone');
 const email = form.email('email', 'Email');
 const password = form.password('password', 'Password');
 const confirm = form.raw('confirm');

 if (password && confirm !== password) {
 form.fail('confirm', 'The two passwords do not match.');
 }
 // 176: the same strength rule as the change screen, so a weak password cannot
 // slip in at the front door either.
 if (password && confirm === password) {
 const verdict = checkPassword(password, { name, email });
 if (!verdict.ok) form.fail('password', verdict.message);
 }
 if (email) {
 const exists =
 db.prepare('SELECT 1 FROM Customer WHERE lower(Email) = ?').get(email) ||
 db.prepare('SELECT 1 FROM StaffAccount WHERE lower(Email) = ?').get(email);
 if (exists) form.fail('email', 'An account with this email already exists. Try logging in.');
 }
 // 152: one customer per phone number. The same person registering twice with a
 // second email would split their sales, their services and their notes across
 // two files, and the salesperson on the phone would be looking at half of it.
 if (phone) {
 const wanted = phoneDigits(phone);
 const taken = db
 .prepare('SELECT Name, Phone FROM Customer')
 .all()
 .some((row) => wanted && phoneDigits(row.Phone) === wanted);
 if (taken) form.fail('phone', 'A customer with this phone number already exists. Try logging in.');
 }

 if (!form.valid()) {
 ctx.formErrors = form.errors;
 ctx.formValues = form.values;
 return registerPage(ctx);
 }

 const result = db
 .prepare('INSERT INTO Customer (Name, Phone, Email, Password) VALUES (?, ?, ?, ?)')
 .run(name, phone, email, hashPassword(password));
 const customerId = Number(result.lastInsertRowid);
 startSession(ctx.session, { id: customerId, role: 'customer' });
 logActivity(db, {
 actorType: 'customer',
 actorId: customerId,
 actorName: name,
 action: 'Customer registered',
 details: `New account for ${email}`,
 });
 ctx.flash('success', `Welcome to Auto Hub, ${name}. Your account is ready.`);
 return ctx.redirect('/account');
}

function logout(ctx) {
 const user = ctx.user;
 ctx.sessionsDestroy = true;
 ctx.flash('info', 'You have been logged out.');
 const flash = ctx.session.flash;
 ctx.session.userId = null;
 ctx.session.role = null;
 ctx.session.flash = flash;
 return ctx.redirect('/');
}

/** Only allow a redirect back into this site. */
function safeNext(value) {
 return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

/** 24: hold a car for the signed-in customer for a day. */
function holdCar(ctx) {
 const db = ctx.db;
 if (!ctx.user || ctx.user.role !== 'customer') return ctx.forbidden();
 const car = db.prepare('SELECT * FROM Car WHERE CarID = ? AND DeletedAt IS NULL').get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const hold = carState.activeHold(db, car.CarID);
 if (hold && hold.customerId !== Number(ctx.user.id)) {
 ctx.flash('error', 'This car is held by someone else right now. Try again in a little while.');
 return ctx.redirect(`/cars/${car.CarID}`);
 }
 if (!hold && car.Status !== 'Available') {
 ctx.flash('error', 'This car is not available to hold right now.');
 return ctx.redirect(`/cars/${car.CarID}`);
 }

 const until = carState.holdUntilFromNow();
 db.prepare('UPDATE Car SET HoldUntil = ?, HoldCustomerID = ?, Status = ? WHERE CarID = ?').run(
 until,
 ctx.user.id,
 'Reserved',
 car.CarID,
 );
 logActivity(db, {
 actorType: 'customer',
 actorId: ctx.user.id,
 actorName: ctx.user.name,
 action: 'Car held',
 details: `Car #${car.CarID} ${car.Brand} ${car.Model} held until ${until}`,
 });
 ctx.flash('success', `The car is held for you until ${fmtDateTime(until)}.`);
 return ctx.redirect(`/cars/${car.CarID}`);
}

function releaseHold(ctx) {
 const db = ctx.db;
 if (!ctx.user || ctx.user.role !== 'customer') return ctx.forbidden();
 const car = db.prepare('SELECT * FROM Car WHERE CarID = ?').get(Number(ctx.params.id));
 if (!car) return ctx.notFound();
 const hold = carState.activeHold(db, car.CarID);
 if (!hold || hold.customerId !== Number(ctx.user.id)) {
 ctx.flash('error', 'You have no hold on this car.');
 return ctx.redirect(`/cars/${car.CarID}`);
 }
 db.prepare('UPDATE Car SET HoldUntil = NULL, HoldCustomerID = NULL WHERE CarID = ?').run(car.CarID);
 carState.refreshCarStatus(db, car.CarID);
 logActivity(db, {
 actorType: 'customer',
 actorId: ctx.user.id,
 actorName: ctx.user.name,
 action: 'Car hold released',
 details: `Car #${car.CarID} ${car.Brand} ${car.Model}`,
 });
 ctx.flash('success', 'Your hold is cancelled.');
 return ctx.redirect(`/cars/${car.CarID}`);
}

/** The branch the visitor chose in the top bar (idea 28). */
function branchSwitch(ctx) {
 const value = Number(ctx.query.branch);
 ctx.session.branch = Number.isFinite(value) && value > 0 ? value : null;
 return ctx.redirect(safeNext(ctx.query.next));
}

/* ---------------------------------------------------------------------------
 * Where this account is signed in (idea 36)
 * ------------------------------------------------------------------------- */

/** A readable name for the browser and device behind a session. */
function deviceLabel(ua) {
 const text = String(ua || '');
 const browser = /Edg\//.test(text)
 ? 'Edge'
 : /OPR\//.test(text)
 ? 'Opera'
 : /Chrome\//.test(text)
 ? 'Chrome'
 : /Firefox\//.test(text)
 ? 'Firefox'
 : /Safari\//.test(text)
 ? 'Safari'
 : 'Browser';
 const device = /iPhone/.test(text)
 ? 'iPhone'
 : /iPad/.test(text)
 ? 'iPad'
 : /Android/.test(text)
 ? 'Android'
 : /Windows/.test(text)
 ? 'Windows PC'
 : /Macintosh/.test(text)
 ? 'Mac'
 : /Linux/.test(text)
 ? 'Linux'
 : 'Unknown device';
 return `${device} · ${browser}`;
}

/** "12 min ago", so a session list reads at a glance. */
function timeAgo(then) {
 const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
 if (minutes < 1) return 'just now';
 if (minutes < 60) return `${minutes} min ago`;
 const hours = Math.round(minutes / 60);
 if (hours < 24) return `${hours} h ago`;
 return `${Math.round(hours / 24)} d ago`;
}

function sessionList(ctx) {
 if (!ctx.user) return ctx.redirect(`/login?next=${encodeURIComponent('/sessions')}`);
 const rows = ctx.sessions ? ctx.sessions.list(ctx.user.id) : [];
 const otherCount = rows.filter((row) => row.sid !== ctx.sid).length;
 const body = `
 <h1>Where you are signed in</h1>
 <p class="lede">كل متصفح لسه داخل بحساب ${h(ctx.user.name)}. الجلسة بتقفل لوحدها بعد ١٢ ساعة من غير نشاط، أو على طول لما تسجل خروجها من هنا.</p>

 <section class="card">
 <div class="table-wrap">
 <table class="data">
 <thead><tr><th>Device</th><th>Address</th><th>Signed in</th><th>Last active</th><th></th></tr></thead>
 <tbody>
 ${rows
 .map(
 (row) => `<tr>
 <td><strong>${h(deviceLabel(row.ua))}</strong>${row.sid === ctx.sid ? ' <span class="pill pill-ok">This device</span>' : ''}</td>
 <td class="muted small">${h(row.ip || 'not recorded')}</td>
 <td>${h(timeAgo(row.startedAt))}</td>
 <td>${h(timeAgo(row.lastSeen))}</td>
 <td class="num">${
 row.sid === ctx.sid
 ? '<span class="muted small">current</span>'
 : `<form method="post" action="/sessions/revoke" class="inline">${csrfField({ csrf: ctx.csrf })}
 <input type="hidden" name="ref" value="${h(row.ref)}">
 <button class="btn btn-ghost btn-sm" type="submit">Sign out</button></form>`
 }</td>
 </tr>`,
 )
 .join('')}
 </tbody>
 </table>
 </div>
 ${
 otherCount
 ? `<form method="post" action="/sessions/revoke-others" class="inline">${csrfField({ csrf: ctx.csrf })}
 <button class="btn btn-primary" type="submit">Sign out the other ${otherCount} device${otherCount === 1 ? '' : 's'}</button></form>`
 : '<p class="muted small">ده الجهاز الوحيد اللي داخل بحسابك.</p>'
 }
 </section>

 <p class="muted small">لو فيه جهاز هنا مش بتاعك، سجّل خروجه وغيّر كلمة السر.</p>
 `;
 const arabic = ctx.session && ctx.session.lang === 'ar';
 return ctx.html(ui.layout(ctx, { title: arabic ? 'الأجهزة المسجلة' : 'Signed-in devices', body }));
}

function sessionRevoke(ctx) {
 if (!ctx.user) return ctx.redirect(`/login?next=${encodeURIComponent('/sessions')}`);
 const ref = String(ctx.body.ref || '');
 const ended = ctx.sessions ? ctx.sessions.revoke(ctx.user.id, ref) : false;
 ctx.flash(ended ? 'success' : 'info', ended ? 'That device is signed out.' : 'That session had already ended.');
 return ctx.redirect('/sessions');
}

function sessionRevokeOthers(ctx) {
 if (!ctx.user) return ctx.redirect(`/login?next=${encodeURIComponent('/sessions')}`);
 const ended = ctx.sessions ? ctx.sessions.revokeOthers(ctx.user.id, ctx.sid) : 0;
 ctx.flash(
 ended ? 'success' : 'info',
 ended ? `${ended} other session${ended === 1 ? '' : 's'} signed out.` : 'No other device was signed in.',
 );
 return ctx.redirect('/sessions');
}

/** Arabic / English switch. */
function languageSwitch(ctx) {
 ctx.session.lang = ctx.query.lang === 'ar' ? 'ar' : 'en';
 return ctx.redirect(safeNext(ctx.query.next));
}

/** Light / dark switch, remembered on the server when someone is signed in. */
function themeSwitch(ctx) {
 /* 441: three themes now, and the address bar is not the place to invent a
    fourth: anything that is not one of them falls back to light. */
 ctx.session.theme = ui.THEMES.includes(ctx.query.theme) ? ctx.query.theme : 'light';
 if (ctx.user) savePreference(ctx.db, ctx.user, ctx.session.theme);
 return ctx.redirect(safeNext(ctx.query.next));
}

/* ---------------------------------------------------------------------------
 * 442: the customer app, which is the website's data read by a browser client.
 *
 * The catalogue pages are drawn on the server. This one is not: the page is a
 * shell, and the cars arrive from the public REST API in the browser, exactly as
 * they would in a phone app. It exists to prove the API is enough on its own -
 * if the API could not carry a catalogue, this page could not exist.
 * ------------------------------------------------------------------------- */
function customerApp(ctx) {
  return ctx.html(
    ui.layout(ctx, {
      title: 'Auto Hub app',
      subtitle: 'The same cars, read from the API',
      body: `<div class="page-head"><div><h1>Auto Hub app</h1>
        <p class="muted">This page is a client. It draws nothing on the server: the cars arrive from the public API in your browser.</p></div>
        <div class="main-actions"><a class="btn btn-ghost" href="/api">The API</a></div></div>
      <section class="card">
        <form class="toolbar" id="app-filters">
          <input class="input" type="search" id="app-q" aria-label="Brand, model or plate" placeholder="Brand, model or plate" autocomplete="off">
          <select class="input" id="app-branch" aria-label="Branch"><option value="">All branches</option></select>
          <button class="btn btn-ghost" type="submit">Search</button>
        </form>
        <p class="muted small" id="app-status">Loading cars from the API.</p>
        <div class="garage" id="app-cars"></div>
        <p class="muted small" id="app-more-line" hidden><button class="btn btn-ghost btn-sm" type="button" id="app-more">Show more cars</button></p>
        <p class="muted small">Everything above came from GET /api/cars and GET /api/branches, the same two endpoints the documentation at /api describes. The page is a shell with a script; the server sent no car in it. A phone app would do exactly this.</p>
      </section>
      <script>
        (function () {
          var PAGE = 12;
          var shown = 0;
          var cars = document.getElementById('app-cars');
          var status = document.getElementById('app-status');
          var moreLine = document.getElementById('app-more-line');
          var more = document.getElementById('app-more');
          var money = function (value) {
            return 'EGP ' + Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
          };
          function card(car) {
            var art = car.photo
              ? '<img class="garage-art" src="' + car.photo + '" alt="" loading="lazy">'
              : '';
            return '<div class="garage-item">' + art +
              '<div class="garage-body"><p class="garage-title">' + car.brand + ' ' + car.model + ' ' + car.year + '</p>' +
              '<p class="muted small">' + car.colour + ' &middot; ' + car.branch + '</p>' +
              '<p><strong>' + money(car.price) + '</strong></p></div>' +
              '<div class="garage-actions"><a class="btn btn-ghost btn-sm" href="/cars/' + car.id + '">Open the car</a></div>' +
              '</div>';
          }
          function query(offset) {
            var params = new URLSearchParams();
            params.set('status', 'Available');
            params.set('limit', String(PAGE));
            params.set('offset', String(offset));
            var q = document.getElementById('app-q').value.trim();
            var branch = document.getElementById('app-branch').value;
            if (q) params.set('q', q);
            if (branch) params.set('branch', branch);
            return '/api/cars?' + params.toString();
          }
          function load(reset) {
            status.textContent = 'Loading cars from the API.';
            if (reset) { shown = 0; cars.innerHTML = ''; }
            fetch(query(shown))
              .then(function (response) { return response.json(); })
              .then(function (data) {
                var found = data.cars || [];
                cars.insertAdjacentHTML('beforeend', found.map(card).join(''));
                shown += found.length;
                status.textContent = shown === 0
                  ? 'No car matches that search.'
                  : 'Showing ' + shown + ' of ' + data.total + ' cars, read from the API just now.';
                moreLine.hidden = shown >= data.total;
              })
              .catch(function () {
                status.textContent = 'The API did not answer. Reload the page to try again.';
              });
          }
          fetch('/api/branches')
            .then(function (response) { return response.json(); })
            .then(function (data) {
              var select = document.getElementById('app-branch');
              (data.branches || []).forEach(function (branch) {
                var option = document.createElement('option');
                /* The API filters by branch id, not by name, so the option
                   carries the id and shows the name. */
                option.value = branch.id;
                option.textContent = branch.name;
                select.appendChild(option);
              });
            })
            .catch(function () {});
          document.getElementById('app-filters').addEventListener('submit', function (event) {
            event.preventDefault();
            load(true);
          });
          document.getElementById('app-branch').addEventListener('change', function () { load(true); });
          more.addEventListener('click', function () { load(false); });
          load(true);
        })();
      </script>`,
    }),
  );
}

module.exports = function registerPublic(app) {
 app.get('/', landing);
 /* 122: a share link opens the same search for whoever has it. It carries the
    filters and nothing about the customer who saved them. */
 app.get('/s/:token', (ctx) => {
 const search = savedSearches.findByToken(ctx.db, ctx.params.token);
 if (!search) return ctx.notFound();
 const next = new URLSearchParams();
 if (search.Brand) next.set('brand', search.Brand);
 if (search.Model) next.set('model', search.Model);
 if (search.BodyType) next.set('body', search.BodyType);
 if (search.MaxPrice) next.set('priceMax', String(search.MaxPrice));
 ctx.flash('info', `A search someone shared: ${search.Label}.`);
 return ctx.redirect(`/cars${next.toString() ? `?${next.toString()}` : ''}`);
 });

 app.get('/cars', browse);
 app.get('/cars/:id', carDetail);
 app.get('/cars/:id/instalments', instalmentPlan);
 app.get('/cars/:id/spec-sheet', specSheet);
 app.get('/cars/:id/sticker', windowSticker);
 app.get('/cars/:id/history', carHistory);
 app.get('/cars/:id/history.pdf', documents.historyPdf);

/**
 * The window sticker: the card a branch sticks on the car itself.
 *
 * The spec sheet is A4 and goes in a folder; this is the thing on the
 * windscreen, where a customer walks past it before anyone speaks to them. It
 * prints at 100 x 62 mm on ordinary A4 and is cut along its dashed edge, so a
 * branch can print a stack before a busy weekend. The code opens the car's page,
 * which is where the specs and the instalment calculator live.
 */
function windowSticker(ctx) {
 const db = ctx.db;
 const car = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, b.Phone AS BranchPhone
 FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
 WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
 const stock = `AH-${String(car.CarID).padStart(4, '0')}`;
 const body = `
 <div class="sticker">
 <div class="sticker-head">
 <span class="sticker-brand">Auto Hub</span>
 <span class="sticker-stock"><span>Stock</span> <strong dir="ltr">${h(stock)}</strong></span>
 </div>
 <div class="sticker-body">
 <div class="sticker-facts">
 <p class="sticker-car">${h(car.Brand)} ${h(car.Model)} ${h(String(car.Year))}</p>
 <p class="sticker-price">${money(car.Price)}</p>
 <p class="sticker-branch">${h(car.BranchName)}</p>
 <p class="sticker-phone" dir="ltr">${h(car.BranchPhone)}</p>
 </div>
 <div class="sticker-qr">
 <img src="/cars/${car.CarID}/qr.svg" alt="QR code for ${h(car.Brand)} ${h(car.Model)}" width="150" height="150">
 <p>Scan for the specs and price</p>
 </div>
 </div>
 </div>
 <p class="sheet-actions"><button class="btn btn-primary" type="button" data-print>Print this sticker</button></p>`;

 return ctx.html(`<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${h(car.Brand)} ${h(car.Model)} &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css?v=${ui.assetVersion}">
</head>
<body class="sheet-page">${body}
<script src="/assets/app.js?v=${ui.assetVersion}" defer></script>
</body>
</html>`);
}

 // QR code for one car (approved extra): an SVG pointing at the car's page.
/**
 * 104: a printable spec sheet for one car.
 *
 * The car page is a page: photographs, a buy box, similar cars. What a customer
 * carries to the desk, or a branch pins to the windscreen, is one sheet of A4
 * with the car's own facts on it. This is that sheet, and it is the only page on
 * the site with no navigation and no footer, because everything on it has to
 * survive being printed.
 */
/**
 * 141: the instalment plan, written out month by month.
 *
 * The calculator on the car page gives one monthly figure; this page answers the
 * next question, which is what the customer is signing up to: every month, what
 * of it is the price of borrowing, and what is left after each one. It is the
 * same arithmetic (src/instalments.js), so the two cannot disagree, and it
 * prints as it stands.
 */
function instalmentPlan(ctx) {
  const db = ctx.db;
  const car = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
    )
    .get(Number(ctx.params.id));
  if (!car) return ctx.notFound();

  const down = typeof ctx.query.down === 'string' && /^\d{1,2}$/.test(ctx.query.down) ? Number(ctx.query.down) : 20;
  const years = typeof ctx.query.years === 'string' && /^\d$/.test(ctx.query.years) ? Number(ctx.query.years) : 5;
  const plan = instalments.plan({ price: car.Price, downPercent: down, years });

  const options = (from, to, step, chosen) => {
    const out = [];
    for (let value = from; value <= to; value += step) {
      out.push(`<option value="${value}"${value === chosen ? ' selected' : ''}>${value}</option>`);
    }
    return out.join('');
  };

  const rows = plan.rows
    .map(
      (row) => `<tr>
        <td>${row.n}</td>
        <td>${h(fmtDate(row.due))}</td>
        <td class="num">${money(row.amount)}</td>
        <td class="num">${money(row.interest)}</td>
        <td class="num">${money(row.remaining)}</td>
      </tr>`,
    )
    .join('');

  const body = `
  <div class="main-head">
    <div>
      <h1>${h(car.Brand)} ${h(car.Model)} ${h(String(car.Year))}</h1>
      <p class="muted">${money(plan.price)} &middot; ${h(car.BranchName)}</p>
    </div>
    <div class="main-actions"><a class="btn btn-ghost" href="/cars/${h(String(car.CarID))}">Back to the car</a></div>
  </div>
  <form class="toolbar" method="get" action="/cars/${h(String(car.CarID))}/instalments">
    <label for="down">Down payment</label>
    <select class="input" id="down" name="down">${options(0, 60, 5, plan.downPercent)}</select>
    <label for="years">Years</label>
    <select class="input" id="years" name="years">${options(1, 7, 1, plan.years)}</select>
    <button class="btn btn-ghost" type="submit">Show the plan</button>
    <span class="muted small">21.5% annual rate, estimate only</span>
  </form>
  <div class="stat-row">
    <div class="stat"><span class="stat-label">Down payment</span><strong>${money(plan.deposit)}</strong></div>
    <div class="stat"><span class="stat-label">Financed amount</span><strong>${money(plan.financed)}</strong></div>
    <div class="stat"><span class="stat-label">Every month</span><strong>${money(plan.monthly)}</strong></div>
    <div class="stat"><span class="stat-label">Total paid over the term</span><strong>${money(plan.total)}</strong><span class="muted small">${money(plan.extra)}</span> <span class="muted small">over the cash price</span></div>
  </div>
  <section class="card">
    <div class="card-head"><h2>The plan, month by month</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Month</th><th>Due</th><th class="num">Instalment</th><th class="num">Of which interest</th><th class="num">Left after it</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="muted small"><span>${plan.months} instalments.</span> <span>The deposit is paid on the day, the first instalment a month later.</span> <span>An estimate: the finance desk confirms the rate and the term in writing.</span></p>
  </section>`;

  return ctx.html(ui.layout(ctx, { title: 'Instalment plan', body }));
}

/**
 * A small count as a word, for the printed sheet only.
 *
 * ٥ prints as a closed ring that reads as a Latin zero at the size a sheet is
 * read at - the owner of this project misread his own sheet that way - and the
 * seats row is the one number on it that counts something you can point at. A
 * count nobody can misread is worth more than a digit that matches the others;
 * the price, the power and the year stay numeric because they are quantities,
 * not counts.
 */
const SEAT_WORDS = {
 en: { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' },
 ar: { 1: 'واحد', 2: 'اثنين', 3: 'ثلاثة', 4: 'أربعة', 5: 'خمسة', 6: 'ستة', 7: 'سبعة', 8: 'ثمانية' },
};

function seatWord(count, lang) {
 const words = SEAT_WORDS[lang === 'ar' ? 'ar' : 'en'];
 return words[Number(count)] || String(count);
}

function specSheet(ctx) {
 const db = ctx.db;
 const car = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
 sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.EngineCC, sp.Power, sp.Origin
 FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
 const photo = photos.photosForCar(db, car.CarID)[0];
 // A row with no value is left out rather than printed as a dash. Three dashes
 // down a printed sheet read as a broken page, and a customer cannot tell a
 // missing odometer from a missing chassis number.
 const rows = [
 ['Brand', h(car.Brand)],
 ['Model', h(car.Model)],
 ['Body type', car.BodyType ? h(car.BodyType) : null],
 ['Year', h(String(car.Year))],
 ['Colour', car.Color ? `${ui.colourSwatch(car.Color)}${h(car.Color)}` : null],
 ['Mileage', car.Mileage === null || car.Mileage === undefined ? null : `${h(Number(car.Mileage).toLocaleString('en-US'))} km`],
 ['Fuel', car.Fuel ? h(car.Fuel) : null],
 ['Gearbox', car.Transmission ? h(car.Transmission) : null],
 ['Engine', car.EngineCC ? `${h(String(car.EngineCC))} cc` : 'Electric'],
 ['Power', car.Power ? `${h(String(car.Power))} hp` : null],
 ['Seats', car.Seats ? h(seatWord(car.Seats, lang)) : null],
 ['Origin', car.Origin ? h(car.Origin) : null],
 ['VIN', car.VIN ? `<span dir="ltr">${h(car.VIN)}</span>` : null],
 ['Status', statusPill(car.Status)],
 ['Branch', h(car.BranchName)],
 ['Stock number', `AH-${String(car.CarID).padStart(4, '0')}`],
 ]
 .filter(([, value]) => value !== null && value !== undefined && value !== '')
 .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
 .join('');

 const body = `
 <div class="sheet">
 <header class="sheet-head">
 <div>
 <p class="sheet-brand">Auto Hub</p>
 <p class="muted small"><span>${h(car.BranchName)}</span> &middot; <span dir="ltr">${h(car.BranchPhone)}</span></p>
 </div>
 <div class="sheet-stock"><span>Stock</span> <strong dir="ltr">AH-${String(car.CarID).padStart(4, '0')}</strong></div>
 </header>
 <h1 class="sheet-title">${h(car.Brand)} ${h(car.Model)}</h1>
 <div class="sheet-top">
 <p class="sheet-price">${money(car.Price)}</p>
 <div class="sheet-qr">
 <img src="/cars/${car.CarID}/qr.svg" alt="QR code for ${h(car.Brand)} ${h(car.Model)}" width="132" height="132">
 <p>Scan for this car online</p>
 </div>
 </div>
 <div class="sheet-body">
 ${photo ? `<img class="sheet-photo" src="${h(ui.asset(photo.Url))}" alt="${h(car.Brand)} ${h(car.Model)}" width="640" height="400">` : `<div class="sheet-photo sheet-photo-art">${carArt(car)}</div>`}
 <dl class="sheet-grid">${rows}</dl>
 </div>
 <footer class="sheet-foot">
 <p>${h(car.BranchLocation)}</p>
 <p class="muted small"><span>Printed on</span> <span class="sheet-date">${h(fmtDate(new Date()))}</span> &middot; <span>Sample data: this sheet is a demo.</span></p>
 </footer>
 <p class="sheet-actions"><button class="btn btn-primary" type="button" data-print>Print this sheet</button></p>
 </div>`;

 return ctx.html(`<!doctype html>
<html lang="${ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en'}" dir="${ctx.session && ctx.session.lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(car.Brand)} ${h(car.Model)} &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css?v=${ui.assetVersion}">
</head>
<body class="sheet-page">${body}
<script src="/assets/app.js?v=${ui.assetVersion}" defer></script>
</body>
</html>`);
}

 app.get('/cars/:id/qr.svg', (ctx) => {
 const car = ctx.db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ?').get(Number(ctx.params.id));
 if (!car) return ctx.notFound();
 const url = `${publicBase(ctx)}/cars/${car.CarID}`;
 const svg = qr.qrSvg(url, { px: 320 });
 return { kind: 'binary', body: Buffer.from(svg, 'utf8'), contentType: 'image/svg+xml' };
 });
 app.get('/language', languageSwitch);
 app.get('/app', customerApp);
 app.get('/theme', themeSwitch);
 app.post('/cars/:id/hold', holdCar);
 app.post('/cars/:id/hold/release', releaseHold);
 app.get('/branch', branchSwitch);
 app.get('/sessions', sessionList);
 app.post('/sessions/revoke', sessionRevoke);
 app.post('/sessions/revoke-others', sessionRevokeOthers);
 app.get('/car-art/:file', (ctx) => {
 const car = ctx.db
 .prepare(
 `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Color, sp.BodyType
 FROM Car c LEFT JOIN CarSpec sp ON sp.CarID = c.CarID WHERE c.CarID = ?`,
 )
 .get(Number(String(ctx.params.file).replace(/\.svg$/, '')));
 if (!car) return ctx.notFound();
 // The drawing is generated per request from the car's own fields, so it stays
 // the same until the car changes: an hour of caching saves a query and a draw
 // on every card, and a colour change is still visible within the hour.
 return {
 kind: 'text',
 status: 200,
 body: carArtSvg(car),
 headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' },
 };
 });
 // One of the six rendered views: /car-art/12/front.svg
 app.get('/car-art/:id/:view', (ctx) => {
 const car = ctx.db
 .prepare(
 `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Color, sp.BodyType
 FROM Car c LEFT JOIN CarSpec sp ON sp.CarID = c.CarID WHERE c.CarID = ?`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();
 const view = String(ctx.params.view || 'side').replace(/\.svg$/, '');
 return {
 kind: 'text',
 status: 200,
 body: carViewSvg(car, view),
 headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' },
 };
 });

 // The offline page the service worker shows when the phone has no network.
 // It is a whole document with its own styles on purpose: the phone is offline,
 // so a second request for the stylesheet may not be answered, and the page that
 // says so cannot be the one that arrives unstyled. Every word here is in the
 // dictionary, so the Arabic copy of the same page reads in Arabic.
 app.get('/offline', (ctx) => {
 const arabic = Boolean(ctx.session && ctx.session.lang === 'ar');
 return ctx.html(`<!doctype html><html lang="${arabic ? 'ar' : 'en'}" dir="${arabic ? 'rtl' : 'ltr'}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline \u00b7 Auto Hub</title>
<body style="margin:0;font:16px/1.7 system-ui,-apple-system,'Segoe UI',sans-serif;background:#0b0f16;color:#e8eef8;display:flex;min-height:100vh;align-items:center;justify-content:center">
<div style="max-width:520px;padding:32px;text-align:center">
<p style="margin:0 0 8px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#7d8ba1">Offline</p>
<h1 style="font-size:24px;margin:0 0 12px">No connection</h1>
<p style="margin:0 0 20px;color:#a9b8cc">Auto Hub could not reach the showroom. The cars you already opened are still here; check your connection and try again.</p>
<a href="/" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#2f6fed;color:#fff;text-decoration:none">Try again</a>
</div></body></html>`);
 });
 /**
 * Idea 58: one page that answers "what do I click?" in five minutes.
 *
 * A visitor who lands on a demo does not read a README: they need five clicks,
 * in order, with what each one shows. Every step links to a page that really
 * exists, and the whole sheet prints on one side of A4.
 */
 app.get('/tour', (ctx) => {
 const newest = ctx.db.prepare("SELECT CarID FROM Car WHERE Status = 'Available' ORDER BY CarID DESC LIMIT 1").get();
 const carHref = newest ? `/cars/${newest.CarID}` : '/cars';
 const steps = [
 {
 n: '1',
 title: 'Browse the catalogue',
 what: 'Filter by brand, body type and price. The count and the order change as you go.',
 href: '/cars',
 link: 'Open the catalogue',
 },
 {
 n: '2',
 title: 'Open one car',
 what: 'Photos, the full specification, a monthly instalment and a test-drive form on one page.',
 href: carHref,
 link: 'Open a car',
 },
 {
 n: '3',
 title: 'Save it and compare',
 what: 'Signed in as the demo customer, the heart keeps a car and three saved cars compare side by side.',
 href: '/login',
 link: 'Sign in as the customer',
 },
 {
 n: '4',
 title: 'Buy it and take the papers',
 what: 'A purchase produces a contract and an invoice, in Arabic when the page is in Arabic.',
 href: '/account',
 link: 'Open my account',
 },
 {
 n: '5',
 title: 'Look from the staff side',
 what: 'Stock ageing, sales, payments and the audit log, all behind one sign-in.',
 href: '/login',
 link: 'Sign in as a sales employee',
 },
 ];
 const list = steps
 .map(
 (step) => `<li>
 <p class="tour-n">${h(step.n)}</p>
 <div>
 <h2>${h(step.title)}</h2>
 <p class="muted">${h(step.what)}</p>
 <a class="tour-go" href="${h(step.href)}">${h(step.link)}</a>
 </div>
 </li>`,
 )
 .join('');
 const body = `
 <section class="tour">
 <p class="tour-kicker">Five minutes, five clicks</p>
 <h1>Five minutes in Auto Hub</h1>
 <p class="tour-lead">Nothing to install and nothing to sign up for. These five clicks show what the demo does, in the order a buyer would meet it.</p>
 <ol class="tour-steps">${list}</ol>
 <p class="tour-print"><button class="btn btn-ghost" type="button" data-print>Print this page</button></p>
 <div class="tour-note">
 <h2>What this demo does, and what it does not</h2>
 <div class="doc-two">
 <div>
 <h3>What this demo does</h3>
 <ul>
 <li>Browse, filter and compare the whole stock, and book a test drive that lands on the branch's desk.</li>
 <li>Buy a car from the customer area: a purchase request, deposit instructions, and a contract and invoice you can print or download as PDF.</li>
 <li>Work the console: cars, test drives, sales, workshop jobs, the count sheet and the stock of every branch.</li>
 <li>Read every report and take it out as Excel, CSV or a print view you can save as PDF.</li>
 <li>Sign in as five roles, each with its own limits, and the server refuses what a role may not do.</li>
 </ul>
 </div>
 <div>
 <h3>What it does not do</h3>
 <ul>
 <li>Take a real payment. A deposit is a request with instructions; nothing is charged anywhere.</li>
 <li>Send email or SMS. What the app writes stays in the app.</li>
 <li>Show a second currency. Every price is in Egyptian pounds.</li>
 <li>Work without a connection. There is a read-only copy that opens offline and takes nothing from the server.</li>
 <li>Clean the data by itself. Putting the demo data back is a button on the admin page, and it is manual on purpose.</li>
 </ul>
 </div>
 </div>
 </div>
 <div class="tour-note">
 <h2>Sample data, published passwords</h2>
 <p class="muted">Every car, price and name on this site is sample data. The demo accounts are printed here on purpose:</p>
 <ul class="tour-accounts">
 <li><strong>Customer</strong> customer@autohub.eg &middot; Customer@123</li>
 <li><strong>Sales employee</strong> karim@autohub.eg &middot; Sales@123</li>
 <li><strong>Administrator</strong> admin@autohub.eg &middot; Admin@123</li>
 </ul>
 </div>
 </section>`;
 return ctx.html(ui.layout(ctx, { title: 'Five minutes in Auto Hub', body, active: '/tour' }));
 });

 app.get('/login', loginPage);
 app.post('/login', loginSubmit);
 app.get('/guest', guestDashboard);
 app.post('/guest/enter', enterGuest);
 app.post('/guest/leave', leaveGuest);
 app.post('/demo-login/:role', demoLogin);
 app.get('/register', registerPage);
 app.post('/register', registerSubmit);
 app.post('/logout', logout);
};
