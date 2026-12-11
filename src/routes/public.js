'use strict';
/**
 * Public routes: the showroom front end and the login/registration flow.
 */
const { Form } = require('../validate');
const ui = require('../ui');
const { h, money, fmtDate, fmtDateTime, statusPill, carCard, carArt, carGallery, icon, csrfField } = ui;
const { hashPassword, verifyPassword, startSession, findLoginAccount, requireCustomer } = require('../auth');
const { carArtSvg, carViewSvg } = require('../art');
const { logActivity } = require('../activity');
const photos = require('../photos');
const documents = require('../documents');
const qr = require('../qr');
const analytics = require('../analytics');
const savedSearches = require('../saved-searches');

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
 * The slot the service form starts on: the next full hour inside the workshop's
 * 8:00-18:00 day, or tomorrow at 10:00 once today is over. A form that opens on
 * a time that has already passed fails its own validation, which is what made
 * "Book a service" look broken to anyone who opened it in the afternoon.
 */
function nextServiceSlot() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const hour = Math.max(9, now.getHours() + 1);
  if (hour >= 18) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return { date: `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`, time: '10:00' };
  }
  return { date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, time: `${pad(hour)}:00` };
}

function brandOptions(db, selected) {
  const brands = db.prepare('SELECT DISTINCT Brand FROM Car ORDER BY Brand').all();
  return [{ value: '', label: 'Any brand' }].concat(brands.map((row) => ({ value: row.Brand, label: row.Brand })));
}

function branchOptions(db, selected, includeAll = true) {
  const branches = db.prepare('SELECT BranchID, Name FROM Branch ORDER BY Name').all();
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
    models: db.prepare("SELECT COUNT(DISTINCT Brand || ' ' || Model) AS c FROM Car").get().c,
    brands: db.prepare('SELECT COUNT(DISTINCT Brand) AS c FROM Car').get().c,
  };
  // A spread of the showroom rather than the six most expensive cars: the order
  // is a fixed shuffle so the home page shows cheap, mid and premium stock and
  // stays the same between runs.
  const featured = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, sp.BodyType FROM Car c
       JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.Status = 'Available' ORDER BY (c.CarID * 37) % 101, c.CarID LIMIT 6`,
    )
    .all();
  photos.attachPhotos(db, featured);
  const branches = db
    .prepare(
      `SELECT b.*, (SELECT COUNT(*) FROM Car c WHERE c.BranchID = b.BranchID AND c.Status = 'Available') AS InStock
       FROM Branch b ORDER BY b.BranchID`,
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
  <section class="hero hero-has-video">
    <div class="hero-copy">
      <p class="eyebrow">Multi-branch car showroom</p>
      <h1>Find the car you will drive next.</h1>
      <p class="lead">Browse live stock across our branches, book a test drive, buy online and keep every service record in one place.</p>
      <form class="hero-search" method="get" action="/cars">
        <div class="hero-search-row">
          ${ui.textField({ label: 'Search', name: 'q', value: '', placeholder: 'Brand, model or body type' })}
          ${ui.selectField({ label: 'Brand', name: 'brand', value: '', options: brands })}
          ${ui.selectField({ label: 'Branch', name: 'branch', value: '', options: branchList })}
          <button class="btn btn-primary btn-lg" type="submit">${icon('search')} Search cars</button>
        </div>
      </form>
      <ul class="hero-stats">
        <li><strong>${stats.available.toLocaleString('en-US')}</strong><span>cars available</span></li>
        <li><strong>${stats.models.toLocaleString('en-US')}</strong><span>models</span></li>
        <li><strong>${stats.brands}</strong><span>brands</span></li>
        <li><strong>${stats.branches}</strong><span>branches</span></li>
      </ul>
    </div>
    <div class="hero-media" aria-hidden="true">
      <video class="hero-video" muted loop autoplay playsinline preload="metadata" poster="/assets/video/hero-poster.jpg">
        <source src="/assets/video/hero-phone.mp4" type="video/mp4" media="(max-width: 720px)">
        <source src="/assets/video/hero.mp4" type="video/mp4">
      </video>
      <div class="hero-scrim"></div>
    </div>
    <button class="hero-sound" type="button" aria-pressed="false">
      <span class="snd-off">Unmute sound</span><span class="snd-on">Mute sound</span>
    </button>
  </section>
  <p class="hero-credit">Footage: reference commercial, not Auto Hub inventory.</p>

  <section class="section" id="services">
    <div class="section-head">
      <h2>Everything in one place</h2>
      <p class="muted">From the first search to the last service visit.</p>
    </div>
    <div class="grid-3">
      ${services
        .map(
          (item) => `
        <a class="feature feature-link" href="${h(item.href)}">
          <span class="feature-icon">${icon(item.icon)}</span>
          <h3>${h(item.title)}</h3>
          <p class="muted">${h(item.text)}</p>
          <span class="feature-go">${h(item.cta)} ${icon('arrow')}</span>
        </a>`,
        )
        .join('')}
    </div>
  </section>

  <section class="section" id="staff">
    <div class="section-head">
      <h2>Staff console</h2>
      <p class="muted">Four of the staff screens, open to try. They need a staff login: a customer who opens one is told which demo account to use.</p>
    </div>
    <div class="grid-3">
      <a class="feature feature-link" href="/staff">
        <span class="feature-icon">${icon('dashboard')}</span>
        <h3>Sales dashboard</h3>
        <p class="muted">Today's test drives, open requests and the stock that needs attention.</p>
        <span class="feature-go">Open the console ${icon('arrow')}</span>
      </a>
      <a class="feature feature-link" href="/staff/inventory">
        <span class="feature-icon">${icon('box')}</span>
        <h3>Inventory</h3>
        <p class="muted">Stock per branch, transfers between branches and a CSV export.</p>
        <span class="feature-go">Open inventory ${icon('arrow')}</span>
      </a>
      <a class="feature feature-link" href="/staff/reports">
        <span class="feature-icon">${icon('chart')}</span>
        <h3>Management reports</h3>
        <p class="muted">Sales by branch and by employee, stock value and maintenance cost.</p>
        <span class="feature-go">Open reports ${icon('arrow')}</span>
      </a>
      <a class="feature feature-link" href="/admin/users">
        <span class="feature-icon">${icon('users')}</span>
        <h3>Users and roles</h3>
        <p class="muted">Staff accounts and the customers registered on the site.</p>
        <span class="feature-go">Admin only ${icon('arrow')}</span>
      </a>
    </div>
  </section>

  <section class="section">
    <div class="section-head">
      <h2>Available now</h2>
      <a class="link" href="/cars">See all cars ${icon('arrow')}</a>
    </div>
    <div class="car-grid">
      ${featured.map(carCard).join('')}
    </div>
  </section>

  <section class="section" id="branches">
    <div class="section-head">
      <h2>Our branches</h2>
      <p class="muted">Visit any branch for a test drive or a service.</p>
    </div>
    <div class="grid-3">
      ${branches
        .map(
          (branch) => `
        <article class="branch-card">
          <span class="feature-icon">${icon('pin')}</span>
          <h3>${h(branch.Name)}</h3>
          <p class="muted">${h(branch.Location)}</p>
          <p class="branch-meta"><span>${icon('phone')} ${h(branch.Phone)}</span><span>${branch.InStock} cars in stock</span></p>
        </article>`,
        )
        .join('')}
    </div>
  </section>`;

  return ctx.html(ui.layout(ctx, { title: 'Car showroom', body }));
}

/* ---------------------------------------------------------------------------
 * Browse cars with filters
 * ------------------------------------------------------------------------- */

/**
 * "Save this search" beside the filters. A signed-in customer keeps the filters
 * and is told in their account when a matching car drops in price; everyone
 * else is pointed at the account page that makes it possible.
 */
function saveSearchCard(ctx, q) {
  const filters = {
    brand: q.brand || '',
    model: q.model || '',
    body: q.body || '',
    priceMax: q.priceMax || '',
  };
  const hidden = Object.entries(filters)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${h(value)}">`)
    .join('');
  if (ctx.user && ctx.user.role === 'customer') {
    return `<form class="card save-search" method="post" action="/saved-searches">
      ${csrfField(ctx)}
      <h2 class="filters-title">Save this search</h2>
      <p class="muted small">We keep these filters and show a price drop in your account.</p>
      ${hidden}
      ${ui.textField({ label: 'Name it (optional)', name: 'label', placeholder: 'SUV under 900,000' })}
      <button class="btn btn-ghost btn-block" type="submit">Save this search</button>
    </form>`;
  }
  return `<div class="card save-search">
    <h2 class="filters-title">Save this search</h2>
    <p class="muted small">Create an account and we will show you, in your account, when a matching car drops in price.</p>
    <a class="btn btn-ghost btn-block" href="/login?next=${encodeURIComponent('/cars')}">Log in to save it</a>
  </div>`;
}

function browse(ctx) {
  const db = ctx.db;
  const q = ctx.query;
  const status = typeof q.status === 'string' && q.status ? q.status : 'Available';
  const where = [];
  const params = [];
  // The first car of each model, so the page can lead with one example per model
  // instead of filling up with five identical listings.
  const FROM = `FROM Car c
      JOIN Branch b ON b.BranchID = c.BranchID
      LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
      LEFT JOIN (SELECT (Brand || ' ' || Model) AS ModelKey, MIN(CarID) AS FirstCar
                 FROM Car GROUP BY Brand || ' ' || Model) fc
        ON fc.ModelKey = (c.Brand || ' ' || c.Model)`;

  if (status !== 'All') {
    where.push('c.Status = ?');
    params.push(status);
  }
  if (q.brand) {
    where.push('c.Brand = ?');
    params.push(String(q.brand));
  }
  if (q.model) {
    where.push('c.Model LIKE ?');
    params.push(`%${String(q.model).slice(0, 40)}%`);
  }
  if (q.branch) {
    where.push('c.BranchID = ?');
    params.push(Number(q.branch));
  }
  if (q.body) {
    where.push('sp.BodyType = ?');
    params.push(String(q.body));
  }
  if (q.fuel) {
    where.push('sp.Fuel = ?');
    params.push(String(q.fuel));
  }
  if (q.gearbox) {
    where.push('sp.Transmission = ?');
    params.push(String(q.gearbox));
  }
  // The one search box covers what a customer actually types: a brand, a model,
  // a body type ("SUV"), a colour, a fuel, or the name of a branch.
  if (q.q) {
    const term = `%${String(q.q).slice(0, 60)}%`;
    where.push(`(c.Brand LIKE ? OR c.Model LIKE ? OR c.Color LIKE ? OR sp.BodyType LIKE ?
                 OR sp.Fuel LIKE ? OR b.Name LIKE ?)`);
    params.push(term, term, term, term, term, term);
  }
  if (q.yearMin) {
    where.push('c.Year >= ?');
    params.push(Number(q.yearMin));
  }
  if (q.yearMax) {
    where.push('c.Year <= ?');
    params.push(Number(q.yearMax));
  }
  if (q.priceMin) {
    where.push('c.Price >= ?');
    params.push(Number(q.priceMin));
  }
  if (q.priceMax) {
    where.push('c.Price <= ?');
    params.push(Number(q.priceMax));
  }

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
  // Photographs first: a car with its own uploaded photo, then a car whose model
  // we hold a photograph of, then the rest. Page one shows pictures, not drawings.
  const photoModels = Object.keys(require('../car-photos').MODEL_PHOTOS);
  const photoRank = `CASE
      WHEN EXISTS (SELECT 1 FROM CarPhoto cp WHERE cp.CarID = c.CarID) THEN 0
      WHEN (c.Brand || ' ' || c.Model) IN (${photoModels.map(() => '?').join(',')}) THEN 1
      ELSE 2 END`;
  const orderBy = `${photoRank}, CASE WHEN ${photoRank} = 1 AND c.CarID = fc.FirstCar THEN 0 ELSE 1 END, ${orderSql}`;
  const total = db.prepare(`SELECT COUNT(*) AS c ${FROM} ${whereSql}`).get(...params).c;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
  const cars = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.Power
       ${FROM} ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
    )
    .all(...params, ...photoModels, ...photoModels, ...orderParams, PER_PAGE, (page - 1) * PER_PAGE);
  photos.attachPhotos(db, cars);

  const years = db.prepare('SELECT MIN(Year) AS minYear, MAX(Year) AS maxYear FROM Car').get();
  const yearOptions = [{ value: '', label: 'Any year' }];
  for (let year = years.maxYear; year >= years.minYear; year -= 1) {
    yearOptions.push({ value: year, label: String(year) });
  }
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

  // A chip per active filter; each chip is a link that drops that one filter.
  const branchLabels = branchOptions(db);
  const CHIPS = [
    ['q', 'Search', (v) => `"${v}"`],
    ['brand', 'Brand', (v) => v],
    ['model', 'Model', (v) => v],
    ['body', 'Body', (v) => v],
    ['fuel', 'Fuel', (v) => v],
    ['gearbox', 'Gearbox', (v) => v],
    ['branch', 'Branch', (v) => (branchLabels.find((o) => String(o.value) === String(v)) || {}).label || v],
    ['yearMin', 'From', (v) => v],
    ['yearMax', 'To', (v) => v],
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
    return `<a class="chip" href="${h(href)}">${h(label)}: ${h(show(String(q[key])))} <span aria-hidden="true">&times;</span></a>`;
  });
  const chipRow = chips.length
    ? `<div class="chip-row">${chips.join('')}<a class="chip chip-clear" href="/cars">Clear all</a></div>`
    : '';

  const body = `
  <div class="page-head">
    <div>
      <h1>Cars</h1>
      <p class="muted">${total.toLocaleString('en-US')} car${total === 1 ? '' : 's'} in stock${total ? `, page ${page} of ${pages}` : ''}.</p>
    </div>
  </div>
  <div class="browse">
    <form class="filters card" method="get" action="/cars">
      <h2 class="filters-title">Filters</h2>
      ${ui.textField({ label: 'Search', name: 'q', value: q.q || '', placeholder: 'Chery, Tiggo, SUV, Alexandria' })}
      ${ui.selectField({ label: 'Brand', name: 'brand', value: q.brand || '', options: brandOptions(db) })}
      ${ui.textField({ label: 'Model', name: 'model', value: q.model || '', placeholder: 'e.g. Corolla' })}
      ${ui.selectField({ label: 'Body type', name: 'body', value: q.body || '', options: bodyOptions })}
      ${ui.selectField({ label: 'Fuel', name: 'fuel', value: q.fuel || '', options: fuelOptions })}
      ${ui.selectField({ label: 'Gearbox', name: 'gearbox', value: q.gearbox || '', options: gearboxOptions })}
      ${ui.selectField({ label: 'Branch', name: 'branch', value: q.branch || '', options: branchOptions(db) })}
      <div class="field-row">
        ${ui.selectField({ label: 'From year', name: 'yearMin', value: q.yearMin || '', options: yearOptions })}
        ${ui.selectField({ label: 'To year', name: 'yearMax', value: q.yearMax || '', options: yearOptions })}
      </div>
      ${ui.selectField({ label: 'Maximum price', name: 'priceMax', value: q.priceMax || '', options: priceOptions })}
      ${ui.selectField({ label: 'Status', name: 'status', value: status, options: ['Available', 'Reserved', 'Sold', 'In Maintenance', 'All'] })}
      ${ui.selectField({ label: 'Sort by', name: 'sort', value: q.sort || 'newest', options: [
        { value: 'newest', label: 'Newest arrivals' },
        { value: 'price-asc', label: 'Price: low to high' },
        { value: 'price-desc', label: 'Price: high to low' },
        { value: 'year-desc', label: 'Newest model year' },
        { value: 'nearest', label: 'Nearest branch first' },
      ] })}
      <div class="filters-actions">
        <button class="btn btn-primary" type="submit">Apply filters</button>
        <a class="btn btn-ghost" href="/cars">Reset</a>
      </div>
    </form>

    <div class="browse-results">
      ${saveSearchCard(ctx, q)}
      ${chipRow}
      ${cars.length ? `<div class="car-grid">${cars.map(carCard).join('')}</div>` : ui.emptyState('No cars match these filters', 'Try a different brand, body type or branch, or clear the filters to see the whole showroom.', '<a class="btn btn-primary" href="/cars">Clear all</a>')}
      ${ui.pagination(ctx, { page, pages, total })}
    </div>
  </div>`;

  return ctx.html(ui.layout(ctx, { title: 'Browse cars', body }));
}

/* ---------------------------------------------------------------------------
 * Car details
 * ------------------------------------------------------------------------- */


/* ---------------------------------------------------------------------------
 * The car gallery
 *
 * One photograph per model; real uploaded photographs, when staff add them,
 * which replace the placeholder for that car. Plus the share row: a WhatsApp
 * message pre-filled with the car and its price, the compare button, and the
 * QR code.
 * ------------------------------------------------------------------------- */

function carGalleryBlock(ctx, car, carPhotos) {
  const carPhotoMap = require('../car-photos');
  const photos = carPhotos && carPhotos.length ? carPhotos : [];
  // No photo of this exact car was uploaded: open on the catalogue photograph of
  // the model, on its own.
  const photo = photos.length ? null : carPhotoMap.photoFor(car);
  // Only real photographs make a gallery. The catalogue photograph stands alone; with no
  // photograph at all the page shows the single studio plate, never a strip of drawn views.
  const list = photos.length ? photos : photo ? [{ Url: photo, Caption: `${car.Brand} ${car.Model}` }] : [];
  const gallery = ui.carGallery(car, list);
  const standIn = carPhotoMap.standInFor ? carPhotoMap.standInFor(car) : null;
  const photoNote = photo && standIn
    ? '<p class="photo-note">Representative photograph</p>' : '';
  const videos = (() => {
    try {
      const rows = ctx.db.prepare('SELECT Title, Url FROM CarVideo WHERE CarID = ? ORDER BY VideoID').all(car.CarID);
      if (!rows.length) return '';
      return `<div class="video-list"><p class="form-title">Video</p>${rows
        .map((row) => `<a class="video-link" href="${h(row.Url)}" target="_blank" rel="noopener">${h(row.Title)}</a>`)
        .join('')}</div>`;
    } catch (err) {
      return '';
    }
  })();
  const waText = `${car.Brand} ${car.Model} ${car.Year} - ${money(car.Price)}`;
  const waPhone = String(car.BranchPhone || '').replace(/[^0-9]/g, '');
  const share = `<div class="share-row">
    <a class="btn btn-ghost btn-sm" href="https://wa.me/${h(waPhone)}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">Ask on WhatsApp</a>
    <a class="btn btn-ghost btn-sm" href="/compare-cars?add=${h(car.CarID)}">Compare this car</a>
    <a class="btn btn-ghost btn-sm" href="/cars/${h(car.CarID)}/qr.svg" target="_blank" rel="noopener">QR code</a>
  </div>`;
  return `${gallery}${photoNote}${videos}${share}`;
}

function carDetail(ctx) {
  const db = ctx.db;
  const car = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
              sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.EngineCC, sp.Power, sp.Origin
       FROM Car c
       JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.CarID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!car) return ctx.notFound();

  // One row per customer view, for the staff analytics page. Staff previews are
  // not counted, so the numbers describe the people the showroom is selling to.
  if (!(ctx.user && (ctx.user.role === 'admin' || ctx.user.role === 'employee'))) {
    analytics.trackView(db, car);
  }

  const carPhotos = photos.photosForCar(db, car.CarID);
  // What a visitor can look at next: the same brand or the same body type, in
  // stock, nearest in price first. Without this the car page is a dead end and
  // the only way on is the back button.
  const similar = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, sp.BodyType FROM Car c
         JOIN Branch b ON b.BranchID = c.BranchID
         LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
         LEFT JOIN (SELECT DISTINCT CarID FROM CarPhoto) p ON p.CarID = c.CarID
        WHERE c.CarID <> ? AND c.Status = 'Available'
          AND (c.Brand = ? OR (sp.BodyType IS NOT NULL AND sp.BodyType = ?))
        ORDER BY (p.CarID IS NOT NULL) DESC, (c.Brand = ?) DESC, ABS(c.Price - ?) ASC
        LIMIT 4`,
    )
    .all(car.CarID, car.Brand, car.BodyType || '', car.Brand, Number(car.Price));
  const user = ctx.user;
  const isStaff = user && (user.role === 'admin' || user.role === 'employee');
  const owns =
    user &&
    user.role === 'customer' &&
    db
      .prepare('SELECT SaleID FROM Sale WHERE CarID = ? AND CustomerID = ?')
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

  const canDrive = car.Status === 'Available';
  const canBuy = car.Status === 'Available';
  const minDate = offsetDate(0);
  const maxDate = offsetDate(60);
  const serviceSlot = nextServiceSlot();

  let actions = '';
  if (!user) {
    actions = `
      <div class="action-note">Log in to book a test drive or to buy this car.</div>
      <a class="btn btn-primary btn-block" href="/login?next=${encodeURIComponent(`/cars/${car.CarID}`)}">Log in to continue</a>
      <a class="btn btn-ghost btn-block" href="/register">Create an account</a>`;
  } else if (isStaff) {
    actions = `
      <div class="action-note">You are signed in as staff.</div>
      <a class="btn btn-primary btn-block" href="/staff/cars/${car.CarID}/edit">Edit this car</a>
      ${car.Status === 'Available' ? `<a class="btn btn-ghost btn-block" href="/staff/sales/new?car=${car.CarID}">Record a sale</a>` : ''}`;
  } else {
    const blocks = [];
    if (canDrive) {
      if (myDrive) {
        blocks.push(`<div class="action-note">You have a ${h(myDrive.Status.toLowerCase())} test drive on ${h(fmtDateTime(myDrive.DriveDate))}.</div>`);
      } else {
        blocks.push(`
          <form method="post" action="/test-drives" class="stack">
            ${csrfField(ctx)}
            <input type="hidden" name="carId" value="${car.CarID}">
            <p class="form-title">Book a test drive</p>
            <div class="field-row">
              ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(2), attrs: `min="${minDate}" max="${maxDate}"` })}
              ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: '11:00' })}
            </div>
            <button class="btn btn-primary btn-block" type="submit">Request test drive</button>
            <p class="field-hint">The branch confirms your slot. We will show it in your account.</p>
          </form>`);
      }
    }
    if (canBuy) {
      if (myPendingSale) {
        blocks.push(`<div class="action-note">Your purchase request is waiting for the branch to confirm it.</div>`);
      } else {
        blocks.push(`
          <form method="post" action="/purchases" class="stack">
            ${csrfField(ctx)}
            <input type="hidden" name="carId" value="${car.CarID}">
            <p class="form-title">Buy this car</p>
            ${ui.selectField({ label: 'Payment method', name: 'paymentMethod', value: 'Bank Transfer', options: ['Cash', 'Card', 'Bank Transfer', 'Installments'] })}
            <button class="btn btn-primary btn-block" type="submit">Request to buy</button>
            <p class="field-hint">The branch confirms the sale and you get a contract and an invoice.</p>
          </form>`);
      }
    }
    if (!blocks.length) {
      blocks.push(`<div class="action-note">This car is ${h(car.Status.toLowerCase())} and cannot be booked right now.</div>`);
    }
    actions = blocks.join('');
  }

  // The service side of this car belongs to every visitor, not only to the
  // person who bought it: someone still comparing cars wants to know where the
  // workshop is and how booking works. The booking form and the history link
  // are the parts that need the owner (or staff).
  // What a visitor who does not own this car gets from the workshop: what it
  // handles, when it is open, and the branch number as a tap-to-call link. The
  // online booking form stays with the owner, because a slot is booked against
  // a sale that exists.
  const workshopPanel = `
      <p class="form-title">What the workshop handles</p>
      <ul class="checklist">
        <li>${icon('check')} Periodic maintenance and oil changes</li>
        <li>${icon('check')} Brakes, tyres and suspension</li>
        <li>${icon('check')} Air conditioning and electrical faults</li>
        <li>${icon('check')} A check-over before you buy a used car</li>
      </ul>
      <p class="muted small">Open Saturday to Thursday, 8:00 to 17:00. Closed Friday.</p>
      <a class="btn btn-primary btn-block" href="tel:${String(car.BranchPhone).replace(/[^0-9+]/g, '')}">Call the workshop</a>`;

  let serviceBody = '';
  if (owns) {
    serviceBody = `
      <div class="action-note success">This car is yours. Keep the service record up to date.</div>
      <a class="btn btn-ghost btn-block" href="/cars/${car.CarID}/history">Service history</a>
      <form method="post" action="/maintenance" class="stack">
        ${csrfField(ctx)}
        <input type="hidden" name="carId" value="${car.CarID}">
        <p class="form-title">Book a service</p>
        <div class="field-row">
          ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: serviceSlot.date, attrs: `min="${minDate}" max="${maxDate}"` })}
          ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: serviceSlot.time, attrs: `min="08:00" max="17:00"` })}
        </div>
        ${ui.textField({ label: 'What needs doing?', name: 'description', placeholder: 'Periodic maintenance at 20,000 km' })}
        <button class="btn btn-primary btn-block" type="submit">Book appointment</button>
      </form>`;
  } else if (isStaff) {
    serviceBody = `<a class="btn btn-ghost btn-block" href="/cars/${car.CarID}/history">Service history</a>`;
  } else if (user) {
    serviceBody = `${workshopPanel}
      <div class="action-note">Service booking is for a car you bought from Auto Hub. Your own cars and their service records are in your account.</div>
      <a class="btn btn-ghost btn-block" href="/account">Open my account</a>`;
  } else {
    serviceBody = `${workshopPanel}
      <div class="action-note">Service booking is for a car you bought from Auto Hub. Log in to book a service for your car.</div>
      <a class="btn btn-ghost btn-block" href="/login?next=${encodeURIComponent('/account')}">Log in</a>
      <a class="btn btn-ghost btn-block" href="/register">Create an account</a>`;
  }

  const saved =
    ctx.user && ctx.user.role === 'customer'
      ? db.prepare('SELECT 1 AS yes FROM Favourite WHERE CustomerID = ? AND CarID = ?').get(ctx.user.id, car.CarID)
      : null;
  const favouriteButton =
    ctx.user && ctx.user.role === 'customer'
      ? `<form method="post" action="/account/favourites/${car.CarID}" class="inline">
          ${csrfField(ctx)}
          <input type="hidden" name="next" value="/cars/${car.CarID}">
          <button class="btn ${saved ? 'btn-saved' : 'btn-ghost'} btn-block" type="submit">${saved ? 'Saved to your cars' : 'Save this car'}</button>
        </form>`
      : '';

  const body = `
  <nav class="breadcrumb"><a href="/cars">Cars</a> <span>/</span> <span>${h(car.Brand)} ${h(car.Model)}</span></nav>
  <div class="page-head">
    <div>
      <h1>${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</h1>
      <p class="muted">${h(car.BodyType || 'Car')} &middot; ${h(car.Color)} &middot; ${h(car.BranchName)} &middot; stock AH-${String(car.CarID).padStart(4, '0')}</p>
    </div>
    <div class="main-actions">${statusPill(car.Status)}</div>
  </div>
  <div class="detail">
    <div class="detail-main">
      ${carGalleryBlock(ctx, car, carPhotos)}
      <div class="card">
        <h2>Specifications</h2>
        <dl class="spec-grid">
          <div><dt>Brand</dt><dd>${h(car.Brand)}</dd></div>
          <div><dt>Model</dt><dd>${h(car.Model)}</dd></div>
          <div><dt>Body type</dt><dd>${h(car.BodyType || '-')}</dd></div>
          <div><dt>Year</dt><dd>${h(car.Year)}</dd></div>
          <div><dt>Colour</dt><dd>${h(car.Color)}</dd></div>
          <div><dt>Fuel</dt><dd>${h(car.Fuel || '-')}</dd></div>
          <div><dt>Gearbox</dt><dd>${h(car.Transmission || '-')}</dd></div>
          <div><dt>Engine</dt><dd>${car.EngineCC ? `${h(String(car.EngineCC))} cc` : 'Electric'}</dd></div>
          <div><dt>Power</dt><dd>${car.Power ? `${h(String(car.Power))} hp` : '-'}</dd></div>
          <div><dt>Seats</dt><dd>${h(String(car.Seats || 5))}</dd></div>
          <div><dt>Origin</dt><dd>${h(car.Origin || '-')}</dd></div>
          <div><dt>Price</dt><dd>${money(car.Price)}</dd></div>
          <div><dt>Status</dt><dd>${statusPill(car.Status)}</dd></div>
          <div><dt>Branch</dt><dd>${h(car.BranchName)}</dd></div>
          <div><dt>Stock number</dt><dd>AH-${String(car.CarID).padStart(4, '0')}</dd></div>
        </dl>
      </div>
      <div class="card">
        <h2>Where to find it</h2>
        <p class="muted">${h(car.BranchLocation)}</p>
        <p class="branch-meta"><span>${icon('phone')} ${h(car.BranchPhone)}</span><span>${h(car.BranchName)}</span></p>
      </div>
      <div class="card" id="service">
        <h2>Service and maintenance</h2>
        <p class="muted">Every car we sell is serviced at our workshop, and the service record stays with the car.</p>
        <p class="branch-meta"><span>${icon('phone')} ${h(car.BranchPhone)}</span><span>${h(car.BranchName)}</span></p>
        ${serviceBody}
      </div>
    </div>
    <aside class="detail-side">
      <div class="card calc-card">
        <p class="form-title">Instalment calculator</p>
        <div class="calc" data-instalment data-price="${Number(car.Price)}">
          <label class="field">
            <span class="field-label">Down payment <output data-down-out>20%</output></span>
            <input class="calc-range" type="range" min="0" max="60" step="5" value="20" data-down>
          </label>
          <label class="field">
            <span class="field-label">Years <output data-years-out>5</output></span>
            <input class="calc-range" type="range" min="1" max="7" step="1" value="5" data-years>
          </label>
          <div class="calc-result">
            <span class="muted small">Estimated monthly payment</span>
            <strong data-monthly>--</strong>
            <span class="muted small" data-calc-note>21.5% annual rate, estimate only</span>
          </div>
        </div>
      </div>
      <div class="card buy-card">
        <p class="muted small">${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</p>
        <p class="price">${money(car.Price)}</p>
        <p class="muted small">${h(car.Color)} &middot; ${h(car.BranchName)}</p>
        <div class="divider"></div>
        ${actions}
        ${favouriteButton}
      </div>
      <div class="card qr-card">
        <p class="form-title">Scan on your phone</p>
        <img class="qr-img" src="/cars/${car.CarID}/qr.svg" width="168" height="168" alt="QR code for this car">
        <p class="muted small">Opens this car's page. Useful on the showroom floor.</p>
        <a class="link-small" href="/cars/${car.CarID}/qr.svg" download="autohub-car-${car.CarID}-qr.svg">Download the QR code</a>
      </div>
    </aside>
  </div>
  ${similar.length ? `<section class="section similar">
    <div class="section-head">
      <h2>More cars like this one</h2>
      <p class="muted">Same brand or body type, in stock now.</p>
    </div>
    <div class="car-grid">${similar.map(carCard).join('')}</div>
    <p class="similar-more"><a class="btn btn-ghost" href="/cars">See the whole showroom</a></p>
  </section>` : ''}`;

  return ctx.html(ui.layout(ctx, { title: `${car.Brand} ${car.Model}`, body }));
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
  const isStaff = user && (user.role === 'admin' || user.role === 'employee');
  const sale = db
    .prepare('SELECT * FROM Sale WHERE CarID = ?')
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
      <tr>
        <td>${h(fmtDateTime(row.ServiceDate))}</td>
        <td>${h(row.Description)}</td>
        <td>${statusPill(row.ServiceStatus)}</td>
        <td class="num">${money(row.Cost)}</td>
      </tr>`,
        )
        .join('')
    : `<tr><td colspan="4" class="muted">No service records yet.</td></tr>`;

  const myRatings = new Map();
  if (isOwner) {
    for (const row of db.prepare('SELECT MaintenanceID, Stars, Comment FROM ServiceRating WHERE CustomerID = ?').all(user.id)) {
      myRatings.set(row.MaintenanceID, row);
    }
  }
  const rateable = isOwner ? records.filter((record) => record.ServiceStatus === 'Completed') : [];
  const ratingCard = rateable.length
    ? `<section class="card">
    <h2>Rate the service</h2>
    <p class="muted small">How did the workshop do? Your rating stays with the service record.</p>
    <div class="notice-list">
      ${rateable
        .map((record) => {
          const mine = myRatings.get(record.MaintenanceID);
          if (mine) {
            return `<div class="notice notice-info">${'\u2605'.repeat(mine.Stars)}${'\u2606'.repeat(5 - mine.Stars)} <span class="muted small">${h(record.Description)} - ${fmtDate(record.ServiceDate)}</span></div>`;
          }
          return `<form method="post" action="/account/service/${record.MaintenanceID}/rating" class="form-grid form-grid-inline">
            ${csrfField(ctx)}
            <label class="field">
              <span class="field-label">${h(record.Description)} (${fmtDate(record.ServiceDate)})</span>
              <select class="input" name="stars">
                <option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option>
              </select>
            </label>
            <label class="field">
              <span class="field-label">Comment (optional)</span>
              <input class="input" type="text" name="comment" placeholder="Anything we should know?">
            </label>
            <div class="form-actions"><button class="btn btn-primary" type="submit">Send rating</button></div>
          </form>`;
        })
        .join('')}
    </div>
  </section>`
    : '';

  const body = `
  <nav class="breadcrumb"><a href="/cars">Cars</a> <span>/</span> <a href="/cars/${car.CarID}">${h(car.Brand)} ${h(car.Model)}</a> <span>/</span> <span>Service history</span></nav>
  <div class="page-head">
    <div>
      <h1>Service history</h1>
      <p class="muted">${h(car.Brand)} ${h(car.Model)} ${h(car.Year)} &middot; stock AH-${String(car.CarID).padStart(4, '0')} &middot; ${h(car.BranchName)}</p>
    </div>
    <div class="main-actions">
      <a class="btn btn-ghost" href="/cars/${car.CarID}">Back to the car</a>
      <a class="btn btn-primary" href="/cars/${car.CarID}/history.pdf">Download PDF</a>
    </div>
  </div>
  <div class="stat-row">
    <div class="stat"><span class="stat-label">Visits</span><strong>${records.length}</strong></div>
    <div class="stat"><span class="stat-label">Total spent</span><strong>${money(totalCost)}</strong></div>
    <div class="stat"><span class="stat-label">Open jobs</span><strong>${records.filter((r) => ['Scheduled', 'In Progress'].includes(r.Status)).length}</strong></div>
  </div>
  <div class="card">
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Date</th><th>Work done</th><th>Status</th><th class="num">Cost</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
  ${ratingCard}`;

  const shell = isStaff
    ? ui.staffLayout(ctx, { title: 'Service history', subtitle: `${car.Brand} ${car.Model} ${car.Year}`, body, active: '/staff/maintenance' })
    : ui.layout(ctx, { title: 'Service history', body });
  return ctx.html(shell);
}

/* ---------------------------------------------------------------------------
 * Authentication
 * ------------------------------------------------------------------------- */

function loginPage(ctx) {
  const next = typeof ctx.query.next === 'string' ? ctx.query.next : '';
  const body = `
  <div class="auth">
    <div class="auth-copy">
      <h1>Welcome back</h1>
      <p class="muted">Log in to book a test drive, buy a car or open the staff dashboard.</p>
      <div class="demo-card">
        <p class="demo-title">Demo accounts</p>
        <p><strong>Admin</strong> admin@autohub.eg &middot; Admin@123</p>
        <p><strong>Sales employee</strong> karim@autohub.eg &middot; Sales@123</p>
        <p><strong>Customer</strong> customer@autohub.eg &middot; Customer@123</p>
      </div>
    </div>
    <form class="card auth-form" method="post" action="/login">
      ${csrfField(ctx)}
      <input type="hidden" name="next" value="${h(next)}">
      <h2>Log in</h2>
      ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: ctx.body.email || '', error: ctx.formErrors && ctx.formErrors.email })}
      ${ui.textField({ label: 'Password', name: 'password', type: 'password', error: ctx.formErrors && ctx.formErrors.password })}
      <button class="btn btn-primary btn-block" type="submit">Log in</button>
      <p class="muted small">New here? <a href="/register">Create a customer account</a></p>
    </form>
  </div>`;
  return ctx.html(ui.layout(ctx, { title: 'Log in', body }));
}

function loginSubmit(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const email = form.email('email', 'Email');
  const password = form.raw('password');
  const account = email ? findLoginAccount(db, email) : null;
  const correct = account && verifyPassword(password, account.password);

  if (!form.valid() || !correct) {
    ctx.formErrors = { ...form.errors };
    if (!form.errors.password && !correct) {
      ctx.formErrors.password = 'Email or password is not correct.';
    }
    ctx.body.email = email;
    return loginPage(ctx);
  }

  startSession(ctx.session, { id: account.id, role: account.role });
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

function registerPage(ctx) {
  const body = `
  <div class="auth">
    <div class="auth-copy">
      <h1>Create your account</h1>
      <p class="muted">One account to book test drives, buy a car and follow every service visit.</p>
      <ul class="checklist">
        <li>${icon('check')} Book a test drive in a few clicks</li>
        <li>${icon('check')} Buy online and download your contract and invoice</li>
        <li>${icon('check')} Keep the service history of your car in one place</li>
      </ul>
    </div>
    <form class="card auth-form" method="post" action="/register">
      ${csrfField(ctx)}
      <h2>Register</h2>
      ${ui.textField({ label: 'Full name', name: 'name', value: (ctx.formValues && ctx.formValues.name) || '', error: ctx.formErrors && ctx.formErrors.name })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: (ctx.formValues && ctx.formValues.phone) || '', placeholder: '+20 1XX XXX XXXX', error: ctx.formErrors && ctx.formErrors.phone })}
      ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: (ctx.formValues && ctx.formValues.email) || '', error: ctx.formErrors && ctx.formErrors.email })}
      ${ui.textField({ label: 'Password', name: 'password', type: 'password', hint: 'At least 8 characters.', error: ctx.formErrors && ctx.formErrors.password })}
      ${ui.textField({ label: 'Confirm password', name: 'confirm', type: 'password', error: ctx.formErrors && ctx.formErrors.confirm })}
      <button class="btn btn-primary btn-block" type="submit">Create account</button>
      <p class="muted small">Already registered? <a href="/login">Log in</a></p>
    </form>
  </div>`;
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
  if (email) {
    const exists =
      db.prepare('SELECT 1 FROM Customer WHERE lower(Email) = ?').get(email) ||
      db.prepare('SELECT 1 FROM StaffAccount WHERE lower(Email) = ?').get(email);
    if (exists) form.fail('email', 'An account with this email already exists. Try logging in.');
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

/** Arabic / English switch. */
function languageSwitch(ctx) {
  ctx.session.lang = ctx.query.lang === 'ar' ? 'ar' : 'en';
  return ctx.redirect(safeNext(ctx.query.next));
}

/** Light / dark switch. */
function themeSwitch(ctx) {
  ctx.session.theme = ctx.query.theme === 'dark' ? 'dark' : 'light';
  return ctx.redirect(safeNext(ctx.query.next));
}

/**
 * Save the filters the customer is looking at. The label is the filters in
 * words, so the account page reads "Toyota · SUV · up to EGP 900,000" even when
 * the customer did not type a name.
 */
function saveSearch(ctx) {
  const body = ctx.body || {};
  const { label } = savedSearches.createSearch(ctx.db, ctx.user.id, {
    brand: body.brand,
    model: body.model,
    bodyType: body.body,
    maxPrice: body.priceMax,
    label: body.label,
  });
  logActivity(ctx.db, {
    actorType: 'customer',
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: 'Saved search',
    details: label,
  });
  ctx.flash('success', `Saved "${label}". A price drop on a matching car will appear in your account.`);
  return ctx.redirect('/account');
}

module.exports = function registerPublic(app) {
  app.get('/', landing);
  app.get('/cars', browse);
  app.post('/saved-searches', requireCustomer(saveSearch));
  app.get('/cars/:id', carDetail);
  app.get('/cars/:id/history', carHistory);
  app.get('/cars/:id/history.pdf', documents.historyPdf);

  // QR code for one car (approved extra): an SVG pointing at the car's page.
  app.get('/cars/:id/qr.svg', (ctx) => {
    const car = ctx.db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ?').get(Number(ctx.params.id));
    if (!car) return ctx.notFound();
    const host = String(ctx.req.headers.host || 'localhost:3000').replace(/[^A-Za-z0-9.:\-]/g, '');
    const url = `http://${host}/cars/${car.CarID}`;
    const svg = qr.qrSvg(url, { px: 320 });
    return { kind: 'binary', body: Buffer.from(svg, 'utf8'), contentType: 'image/svg+xml' };
  });
  app.get('/language', languageSwitch);
  app.get('/theme', themeSwitch);
  app.get('/car-art/:file', (ctx) => {
    const car = ctx.db
      .prepare(
        `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Color, sp.BodyType
         FROM Car c LEFT JOIN CarSpec sp ON sp.CarID = c.CarID WHERE c.CarID = ?`,
      )
      .get(Number(String(ctx.params.file).replace(/\.svg$/, '')));
    if (!car) return ctx.notFound();
    return { kind: 'text', status: 200, body: carArtSvg(car), headers: { 'Content-Type': 'image/svg+xml' } };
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
    return { kind: 'text', status: 200, body: carViewSvg(car, view), headers: { 'Content-Type': 'image/svg+xml' } };
  });

  // The offline page the service worker shows when the phone has no network.
  app.get('/offline', (ctx) =>
    ctx.html(`<!doctype html>
<html lang="en" dir="ltr" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css">
</head>
<body class="site">
<main class="wrap page">
  <div class="error-box">
    <p class="error-code">Offline</p>
    <h1>No connection</h1>
    <p class="muted">Auto Hub could not reach the showroom. The cars you already opened are still here; check your connection and try again.</p>
    <p><button class="btn btn-primary" onclick="location.reload()">Try again</button></p>
  </div>
</main>
</body>
</html>`),
  );
  app.get('/login', loginPage);
  app.post('/login', loginSubmit);
  app.get('/register', registerPage);
  app.post('/register', registerSubmit);
  app.post('/logout', logout);
};
