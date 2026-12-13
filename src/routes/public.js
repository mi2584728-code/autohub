'use strict';
/**
 * Public routes: the showroom front end and the login/registration flow.
 */
const { Form } = require('../validate');
const ui = require('../ui');
const { h, money, fmtDate, fmtDateTime, statusPill, carCard, carArt, carGallery, icon, csrfField } = ui;
const { hashPassword, verifyPassword, startSession, findLoginAccount } = require('../auth');
const { carArtSvg, carViewSvg } = require('../art');
const { logActivity } = require('../activity');
const carState = require('../cars');
const photos = require('../photos');
const documents = require('../documents');
const qr = require('../qr');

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
 delivered: db.prepare('SELECT COUNT(*) AS c FROM Sale').get().c,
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
 
 
 Multi-branch car showroom 
 Find the car you will drive next. 
 Browse live stock across our branches, book a test drive, buy online and keep every service record in one place. 
 
 
 ${ui.textField({ label: 'Search', name: 'q', value: '', placeholder: 'Brand, model or body type' })}
 ${ui.selectField({ label: 'Brand', name: 'brand', value: '', options: brands })}
 ${ui.selectField({ label: 'Branch', name: 'branch', value: '', options: branchList })}
 ${icon('search')} Search cars 
 
 
 
 ${stats.available} cars available 
 ${stats.branches} branches 
 ${stats.delivered} cars delivered 
 
 
 
 ${carArt(featured[0] || { CarID: 0, Brand: 'Auto Hub', Model: 'Showroom', Year: 2026 })}
 
 In stock now 
 ${featured[0] ? `${h(featured[0].Brand)} ${h(featured[0].Model)}` : 'Browse our stock'} 
 ${featured[0] ? ` ${money(featured[0].Price)} ` : ''}
 
 
 

 
 
 Everything in one place 
 From the first search to the last service visit. 
 
 
 ${services
 .map(
 (item) => `
 
 ${icon(item.icon)} 
 ${h(item.title)} 
 ${h(item.text)} 
 ${h(item.cta)} ${icon('arrow')} 
 `,
 )
 .join('')}
 
 

 
 
 Staff console 
 Four of the staff screens, open to try. They need a staff login: a customer who opens one is told which demo account to use. 
 
 
 
 ${icon('dashboard')} 
 Sales dashboard 
 Today's test drives, open requests and the stock that needs attention. 
 Open the console ${icon('arrow')} 
 
 
 ${icon('box')} 
 Inventory 
 Stock per branch, transfers between branches and a CSV export. 
 Open inventory ${icon('arrow')} 
 
 
 ${icon('chart')} 
 Management reports 
 Sales by branch and by employee, stock value and maintenance cost. 
 Open reports ${icon('arrow')} 
 
 
 ${icon('users')} 
 Users and roles 
 Staff accounts and the customers registered on the site. 
 Admin only ${icon('arrow')} 
 
 
 

 
 
 Available now 
 See all cars ${icon('arrow')} 
 
 
 ${featured.map(carCard).join('')}
 
 

 
 
 Our branches 
 Visit any branch for a test drive or a service. 
 
 
 ${branches
 .map(
 (branch) => `
 
 ${icon('pin')} 
 ${h(branch.Name)} 
 ${h(branch.Location)} 
 ${icon('phone')} ${h(branch.Phone)} ${branch.InStock} cars in stock 
 `,
 )
 .join('')}
 
 `;

 return ctx.html(ui.layout(ctx, { title: 'Car showroom', body }));
}

/* ---------------------------------------------------------------------------
 * Browse cars with filters
 * ------------------------------------------------------------------------- */

function browse(ctx) {
 const db = ctx.db;
 carState.releaseExpiredHolds(db);
 const q = ctx.query;
 const status = typeof q.status === 'string' && q.status ? q.status : 'Available';
 const where = [];
 const params = [];
 const FROM = `FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID`;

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
 // 28: a branch picked in the top bar stays picked on the next page. A
 // ?branch= in the address still wins, so a shared link opens the same list.
 const rememberedBranch = !q.branch && ctx.session && ctx.session.branch ? Number(ctx.session.branch) : 0;
 const branchFilter = q.branch ? Number(q.branch) : rememberedBranch;
 if (branchFilter) {
 where.push('c.BranchID = ?');
 params.push(branchFilter);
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
 const total = db.prepare(`SELECT COUNT(*) AS c ${FROM} ${whereSql}`).get(...params).c;
 const pages = Math.max(1, Math.ceil(total / PER_PAGE));
 const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
 const cars = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.Power
 ${FROM} ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
 )
 .all(...params, ...orderParams, PER_PAGE, (page - 1) * PER_PAGE);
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
 return ` ${h(label)}: ${h(show(String(q[key])))} × `;
 });
 const chipRow = chips.length
 ? ` ${chips.join('')} Clear all `
 : '';

 const body = `
 
 
 Cars 
 ${total.toLocaleString('en-US')} car${total === 1 ? '' : 's'} in stock${total ? `, page ${page} of ${pages}` : ''}. 
 
 
 
 
 Filters 
 ${ui.textField({ label: 'Search', name: 'q', value: q.q || '', placeholder: 'Chery, Tiggo, SUV, Alexandria' })}
 ${ui.selectField({ label: 'Brand', name: 'brand', value: q.brand || '', options: brandOptions(db) })}
 ${ui.textField({ label: 'Model', name: 'model', value: q.model || '', placeholder: 'e.g. Corolla' })}
 ${ui.selectField({ label: 'Body type', name: 'body', value: q.body || '', options: bodyOptions })}
 ${ui.selectField({ label: 'Fuel', name: 'fuel', value: q.fuel || '', options: fuelOptions })}
 ${ui.selectField({ label: 'Gearbox', name: 'gearbox', value: q.gearbox || '', options: gearboxOptions })}
 ${ui.selectField({ label: 'Branch', name: 'branch', value: q.branch || (rememberedBranch ? String(rememberedBranch) : ''), options: branchOptions(db) })}
 
 ${ui.selectField({ label: 'From year', name: 'yearMin', value: q.yearMin || '', options: yearOptions })}
 ${ui.selectField({ label: 'To year', name: 'yearMax', value: q.yearMax || '', options: yearOptions })}
 
 ${ui.selectField({ label: 'Maximum price', name: 'priceMax', value: q.priceMax || '', options: priceOptions })}
 ${ui.selectField({ label: 'Status', name: 'status', value: status, options: ['Available', 'Reserved', 'Sold', 'In Maintenance', 'All'] })}
 ${ui.selectField({ label: 'Sort by', name: 'sort', value: q.sort || 'newest', options: [
 { value: 'newest', label: 'Newest arrivals' },
 { value: 'price-asc', label: 'Price: low to high' },
 { value: 'price-desc', label: 'Price: high to low' },
 { value: 'year-desc', label: 'Newest model year' },
 { value: 'nearest', label: 'Nearest branch first' },
 ] })}
 
 Apply filters 
 Reset 
 
 

 
 ${chipRow}
 ${cars.length ? ` ${cars.map(carCard).join('')} ` : ui.emptyState('No cars match these filters', 'Try a different brand, body type or branch, or clear the filters to see the whole showroom.')}
 ${ui.pagination(ctx, { page, pages, total })}
 
 `;

 return ctx.html(ui.layout(ctx, { title: 'Browse cars', body }));
}

/* ---------------------------------------------------------------------------
 * Car details
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * The car gallery
 *
 * Six rendered views per car (front, side, rear, interior, engine, chassis)
 * drawn from the car's own record, or the real photographs staff uploaded,
 * which replace the renders for that car. Plus the share row: a WhatsApp
 * message pre-filled with the car and its price, the compare button, and the
 * QR code.
 * ------------------------------------------------------------------------- */

function carGalleryBlock(ctx, car, carPhotos) {
 const art = require('../art');
 const views = art.VIEWS.map((view) => ({
 Url: `/car-art/${car.CarID}/${view.key}.svg`,
 Caption: `${car.Brand} ${car.Model} - ${view.label.toLowerCase()}`,
 }));
 const photos = carPhotos && carPhotos.length ? carPhotos : [];
 const gallery = ui.carGallery(car, photos.length ? photos : views);
 const videos = (() => {
 try {
 const rows = ctx.db.prepare('SELECT Title, Url FROM CarVideo WHERE CarID = ? ORDER BY VideoID').all(car.CarID);
 if (!rows.length) return '';
 return ` Video ${rows
 .map((row) => ` ${h(row.Title)} `)
 .join('')} `;
 } catch (err) {
 return '';
 }
 })();
 const waText = `${car.Brand} ${car.Model} ${car.Year} - ${money(car.Price)}`;
 const waPhone = String(car.BranchPhone || '').replace(/[^0-9]/g, '');
 const share = ` 
 Ask on WhatsApp 
 Compare this car 
 QR code 
 `;
 return `${gallery}${videos}${share}`;
}

function carDetail(ctx) {
 const db = ctx.db;
 carState.releaseExpiredHolds(db);
 const car = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
 COALESCE(bd.OpensAt, '09:00') AS OpensAt, COALESCE(bd.ClosesAt, '21:00') AS ClosesAt,
 sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.EngineCC, sp.Power, sp.Origin
 FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 LEFT JOIN BranchDetail bd ON bd.BranchID = b.BranchID
 WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const carPhotos = photos.photosForCar(db, car.CarID);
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

 const hold = carState.activeHold(db, car.CarID);
 const heldByMe = Boolean(hold && ctx.user && hold.customerId === Number(ctx.user.id));
 const canDrive = car.Status === 'Available';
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
 <p><a class="btn btn-ghost" href="/cars/${car.CarID}/service">Service history</a></p>
 <h3>Book a service</h3>
 <form method="post" action="/maintenance" class="stack">
 ${csrfField(ctx)}
 <input type="hidden" name="carId" value="${car.CarID}">
 ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(1), attrs: `min="${minDate}" max="${maxDate}"` })}
 ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: '10:00' })}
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
 actions = `<div class="card buy-card">
 <p class="action-note">Log in to book a test drive or to buy this car.</p>
 <p class="form-actions">
 <a class="btn btn-primary" href="/login?next=%2Fcars%2F${car.CarID}">Log in to continue</a>
 <a class="btn btn-ghost" href="/register">Create an account</a>
 </p>
 </div>`;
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
 <p class="action-note">You have a ${h(myDrive.Status.toLowerCase())} test drive on ${h(fmtDateTime(myDrive.DriveDate))}.</p>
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
 return `<p class="hours-note"><span class="hours-label">Open</span> <strong>${h(opens)}–${h(closes)}</strong>
 <span class="muted small">Pick a time inside the branch hours.</span></p>
 ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(2), attrs: `min="${minDate}" max="${maxDate}"` })}
 ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: opens, attrs: `min="${h(opens)}" max="${h(closes)}"` })}`;
 })()}
 <button class="btn btn-primary" type="submit">Request test drive</button>
 <p class="muted small">The branch confirms your slot. We will show it in your account.</p>
 </form>`);
 }
 }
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
 if (heldByMe) {
 blocks.push(`<form method="post" action="/cars/${car.CarID}/hold/release" class="card buy-card stack">
 ${csrfField(ctx)}
 <p class="hold-note">محجوزة لك حتى ${h(hold.until)}</p>
 <button class="btn btn-ghost" type="submit">إلغاء الحجز</button>
 </form>`);
 } else if (hold) {
 blocks.push(`<div class="card buy-card"><p class="hold-note muted">محجوزة لحد ${h(hold.until)}</p></div>`);
 } else if (car.Status === 'Available') {
 blocks.push(`<form method="post" action="/cars/${car.CarID}/hold" class="card buy-card stack">
 ${csrfField(ctx)}
 <p class="muted small">احجزها لمدة ${carState.HOLD_HOURS} ساعة باسمك، وتفضل محجوزة لك لحد ما تحجز تست درايف أو تشتري.</p>
 <button class="btn btn-ghost" type="submit">احجزها ${carState.HOLD_HOURS} ساعة</button>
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
 ? `<form method="post" action="/account/favourites/${car.CarID}" class="inline-form">
 ${csrfField(ctx)}
 <button class="btn btn-ghost" type="submit">${saved ? 'Saved to your cars' : 'Save this car'}</button>
 </form>`
 : '';

 const body = `
 
 
 Multi-branch car showroom 
 Find the car you will drive next. 
 Browse live stock across our branches, book a test drive, buy online and keep every service record in one place. 
 
 
 ${ui.textField({ label: 'Search', name: 'q', value: '', placeholder: 'Brand, model or body type' })}
 ${ui.selectField({ label: 'Brand', name: 'brand', value: '', options: brands })}
 ${ui.selectField({ label: 'Branch', name: 'branch', value: '', options: branchList })}
 ${icon('search')} Search cars 
 
 
 
 ${stats.available} cars available 
 ${stats.branches} branches 
 ${stats.delivered} cars delivered 
 
 
 
 ${carArt(featured[0] || { CarID: 0, Brand: 'Auto Hub', Model: 'Showroom', Year: 2026 })}
 
 In stock now 
 ${featured[0] ? `${h(featured[0].Brand)} ${h(featured[0].Model)}` : 'Browse our stock'} 
 ${featured[0] ? ` ${money(featured[0].Price)} ` : ''}
 
 
 

 
 
 Everything in one place 
 From the first search to the last service visit. 
 
 
 ${services
 .map(
 (item) => `
 
 ${icon(item.icon)} 
 ${h(item.title)} 
 ${h(item.text)} 
 ${h(item.cta)} ${icon('arrow')} 
 `,
 )
 .join('')}
 
 

 
 
 Staff console 
 Four of the staff screens, open to try. They need a staff login: a customer who opens one is told which demo account to use. 
 
 
 
 ${icon('dashboard')} 
 Sales dashboard 
 Today's test drives, open requests and the stock that needs attention. 
 Open the console ${icon('arrow')} 
 
 
 ${icon('box')} 
 Inventory 
 Stock per branch, transfers between branches and a CSV export. 
 Open inventory ${icon('arrow')} 
 
 
 ${icon('chart')} 
 Management reports 
 Sales by branch and by employee, stock value and maintenance cost. 
 Open reports ${icon('arrow')} 
 
 
 ${icon('users')} 
 Users and roles 
 Staff accounts and the customers registered on the site. 
 Admin only ${icon('arrow')} 
 
 
 

 
 
 Available now 
 See all cars ${icon('arrow')} 
 
 
 ${featured.map(carCard).join('')}
 
 

 
 
 Our branches 
 Visit any branch for a test drive or a service. 
 
 
 ${branches
 .map(
 (branch) => `
 
 ${icon('pin')} 
 ${h(branch.Name)} 
 ${h(branch.Location)} 
 ${icon('phone')} ${h(branch.Phone)} ${branch.InStock} cars in stock 
 `,
 )
 .join('')}
 
 `;

 return ctx.html(ui.layout(ctx, { title: 'Car showroom', body }));
}

/* ---------------------------------------------------------------------------
 * Browse cars with filters
 * ------------------------------------------------------------------------- */

function browse(ctx) {
 const db = ctx.db;
 carState.releaseExpiredHolds(db);
 const q = ctx.query;
 const status = typeof q.status === 'string' && q.status ? q.status : 'Available';
 const where = [];
 const params = [];
 const FROM = `FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID`;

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
 // 28: a branch picked in the top bar stays picked on the next page. A
 // ?branch= in the address still wins, so a shared link opens the same list.
 const rememberedBranch = !q.branch && ctx.session && ctx.session.branch ? Number(ctx.session.branch) : 0;
 const branchFilter = q.branch ? Number(q.branch) : rememberedBranch;
 if (branchFilter) {
 where.push('c.BranchID = ?');
 params.push(branchFilter);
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
 const total = db.prepare(`SELECT COUNT(*) AS c ${FROM} ${whereSql}`).get(...params).c;
 const pages = Math.max(1, Math.ceil(total / PER_PAGE));
 const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
 const cars = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.Power
 ${FROM} ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`,
 )
 .all(...params, ...orderParams, PER_PAGE, (page - 1) * PER_PAGE);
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
 return ` ${h(label)}: ${h(show(String(q[key])))} × `;
 });
 const chipRow = chips.length
 ? ` ${chips.join('')} Clear all `
 : '';

 const body = `
 
 
 Cars 
 ${total.toLocaleString('en-US')} car${total === 1 ? '' : 's'} in stock${total ? `, page ${page} of ${pages}` : ''}. 
 
 
 
 
 Filters 
 ${ui.textField({ label: 'Search', name: 'q', value: q.q || '', placeholder: 'Chery, Tiggo, SUV, Alexandria' })}
 ${ui.selectField({ label: 'Brand', name: 'brand', value: q.brand || '', options: brandOptions(db) })}
 ${ui.textField({ label: 'Model', name: 'model', value: q.model || '', placeholder: 'e.g. Corolla' })}
 ${ui.selectField({ label: 'Body type', name: 'body', value: q.body || '', options: bodyOptions })}
 ${ui.selectField({ label: 'Fuel', name: 'fuel', value: q.fuel || '', options: fuelOptions })}
 ${ui.selectField({ label: 'Gearbox', name: 'gearbox', value: q.gearbox || '', options: gearboxOptions })}
 ${ui.selectField({ label: 'Branch', name: 'branch', value: q.branch || (rememberedBranch ? String(rememberedBranch) : ''), options: branchOptions(db) })}
 
 ${ui.selectField({ label: 'From year', name: 'yearMin', value: q.yearMin || '', options: yearOptions })}
 ${ui.selectField({ label: 'To year', name: 'yearMax', value: q.yearMax || '', options: yearOptions })}
 
 ${ui.selectField({ label: 'Maximum price', name: 'priceMax', value: q.priceMax || '', options: priceOptions })}
 ${ui.selectField({ label: 'Status', name: 'status', value: status, options: ['Available', 'Reserved', 'Sold', 'In Maintenance', 'All'] })}
 ${ui.selectField({ label: 'Sort by', name: 'sort', value: q.sort || 'newest', options: [
 { value: 'newest', label: 'Newest arrivals' },
 { value: 'price-asc', label: 'Price: low to high' },
 { value: 'price-desc', label: 'Price: high to low' },
 { value: 'year-desc', label: 'Newest model year' },
 { value: 'nearest', label: 'Nearest branch first' },
 ] })}
 
 Apply filters 
 Reset 
 
 

 
 ${chipRow}
 ${cars.length ? ` ${cars.map(carCard).join('')} ` : ui.emptyState('No cars match these filters', 'Try a different brand, body type or branch, or clear the filters to see the whole showroom.')}
 ${ui.pagination(ctx, { page, pages, total })}
 
 `;

 return ctx.html(ui.layout(ctx, { title: 'Browse cars', body }));
}

/* ---------------------------------------------------------------------------
 * Car details
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * The car gallery
 *
 * Six rendered views per car (front, side, rear, interior, engine, chassis)
 * drawn from the car's own record, or the real photographs staff uploaded,
 * which replace the renders for that car. Plus the share row: a WhatsApp
 * message pre-filled with the car and its price, the compare button, and the
 * QR code.
 * ------------------------------------------------------------------------- */

function carGalleryBlock(ctx, car, carPhotos) {
 const art = require('../art');
 const views = art.VIEWS.map((view) => ({
 Url: `/car-art/${car.CarID}/${view.key}.svg`,
 Caption: `${car.Brand} ${car.Model} - ${view.label.toLowerCase()}`,
 }));
 const photos = carPhotos && carPhotos.length ? carPhotos : [];
 const gallery = ui.carGallery(car, photos.length ? photos : views);
 const videos = (() => {
 try {
 const rows = ctx.db.prepare('SELECT Title, Url FROM CarVideo WHERE CarID = ? ORDER BY VideoID').all(car.CarID);
 if (!rows.length) return '';
 return ` Video ${rows
 .map((row) => ` ${h(row.Title)} `)
 .join('')} `;
 } catch (err) {
 return '';
 }
 })();
 const waText = `${car.Brand} ${car.Model} ${car.Year} - ${money(car.Price)}`;
 const waPhone = String(car.BranchPhone || '').replace(/[^0-9]/g, '');
 const share = ` 
 Ask on WhatsApp 
 Compare this car 
 QR code 
 `;
 return `${gallery}${videos}${share}`;
}

function carDetail(ctx) {
 const db = ctx.db;
 carState.releaseExpiredHolds(db);
 const car = db
 .prepare(
 `SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
 COALESCE(bd.OpensAt, '09:00') AS OpensAt, COALESCE(bd.ClosesAt, '21:00') AS ClosesAt,
 sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.EngineCC, sp.Power, sp.Origin
 FROM Car c
 JOIN Branch b ON b.BranchID = c.BranchID
 LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
 LEFT JOIN BranchDetail bd ON bd.BranchID = b.BranchID
 WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
 )
 .get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const carPhotos = photos.photosForCar(db, car.CarID);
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

 const hold = carState.activeHold(db, car.CarID);
 const heldByMe = Boolean(hold && ctx.user && hold.customerId === Number(ctx.user.id));
 const canDrive = car.Status === 'Available';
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
 <p><a class="btn btn-ghost" href="/cars/${car.CarID}/service">Service history</a></p>
 <h3>Book a service</h3>
 <form method="post" action="/maintenance" class="stack">
 ${csrfField(ctx)}
 <input type="hidden" name="carId" value="${car.CarID}">
 ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(1), attrs: `min="${minDate}" max="${maxDate}"` })}
 ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: '10:00' })}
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
 actions = `<div class="card buy-card">
 <p class="action-note">Log in to book a test drive or to buy this car.</p>
 <p class="form-actions">
 <a class="btn btn-primary" href="/login?next=%2Fcars%2F${car.CarID}">Log in to continue</a>
 <a class="btn btn-ghost" href="/register">Create an account</a>
 </p>
 </div>`;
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
 <p class="action-note">You have a ${h(myDrive.Status.toLowerCase())} test drive on ${h(fmtDateTime(myDrive.DriveDate))}.</p>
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
 return `<p class="hours-note"><span class="hours-label">Open</span> <strong>${h(opens)}–${h(closes)}</strong>
 <span class="muted small">Pick a time inside the branch hours.</span></p>
 ${ui.textField({ label: 'Date', name: 'date', type: 'date', value: offsetDate(2), attrs: `min="${minDate}" max="${maxDate}"` })}
 ${ui.textField({ label: 'Time', name: 'time', type: 'time', value: opens, attrs: `min="${h(opens)}" max="${h(closes)}"` })}`;
 })()}
 <button class="btn btn-primary" type="submit">Request test drive</button>
 <p class="muted small">The branch confirms your slot. We will show it in your account.</p>
 </form>`);
 }
 }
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
 if (heldByMe) {
 blocks.push(`<form method="post" action="/cars/${car.CarID}/hold/release" class="card buy-card stack">
 ${csrfField(ctx)}
 <p class="hold-note">محجوزة لك حتى ${h(hold.until)}</p>
 <button class="btn btn-ghost" type="submit">إلغاء الحجز</button>
 </form>`);
 } else if (hold) {
 blocks.push(`<div class="card buy-card"><p class="hold-note muted">محجوزة لحد ${h(hold.until)}</p></div>`);
 } else if (car.Status === 'Available') {
 blocks.push(`<form method="post" action="/cars/${car.CarID}/hold" class="card buy-card stack">
 ${csrfField(ctx)}
 <p class="muted small">احجزها لمدة ${carState.HOLD_HOURS} ساعة باسمك، وتفضل محجوزة لك لحد ما تحجز تست درايف أو تشتري.</p>
 <button class="btn btn-ghost" type="submit">احجزها ${carState.HOLD_HOURS} ساعة</button>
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
 ? ` 
 ${csrfField(ctx)}
 
 ${saved ? 'Saved to your cars' : 'Save this car'} 
 `
 : '';

 const body = `
 <nav class="breadcrumb" aria-label="Breadcrumb">
 <a href="/cars">Cars</a> <span aria-hidden="true">/</span> <span>${h(car.Brand)} ${h(car.Model)}</span>
 </nav>

 <div class="detail">
 <div class="detail-main">
 <header class="detail-head">
 <p class="eyebrow">${h(car.BodyType || 'Car')} · ${h(car.Color)} · ${h(car.BranchName)} · stock AH-${String(car.CarID).padStart(4, '0')}</p>
 <h1>${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</h1>
 <p>${statusPill(car.Status)}</p>
 </header>

 ${carGalleryBlock(ctx, car, carPhotos)}

 <section class="card">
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
 </section>

 <section class="card">
 <h2>Where to find it</h2>
 <p>${h(car.BranchLocation)}</p>
 <p>${icon('phone')} ${h(car.BranchPhone)} · ${h(car.BranchName)}</p>
 </section>

 ${serviceSection}
 </div>

 <aside class="detail-side">
 <div class="card buy-card">
 <p class="big-price">${money(car.Price)}</p>
 <p class="muted">${h(car.Color)} · ${h(car.BranchName)}</p>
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
 <p class="muted small">21.5% annual rate, estimate only</p>
 </div>

 ${actions}
 ${favouriteButton}

 <div class="card buy-card">
 <h3 class="form-title">Scan on your phone</h3>
 <p class="muted small">Opens this car's page. Useful on the showroom floor.</p>
 <p><img src="/cars/${car.CarID}/qr.svg" alt="QR code for ${h(car.Brand)} ${h(car.Model)}" width="132" height="132" loading="lazy"></p>
 <p><a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}/qr.svg" download="autohub-${car.CarID}.svg">Download the QR code</a></p>
 </div>
 </aside>
 </div>
 `;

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
 
 ${h(fmtDateTime(row.ServiceDate))} 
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
 return ` ${'\u2605'.repeat(mine.Stars)}${'\u2606'.repeat(5 - mine.Stars)} ${h(record.Description)} - ${fmtDate(record.ServiceDate)} `;
 }
 return ` 
 ${csrfField(ctx)}
 
 ${h(record.Description)} (${fmtDate(record.ServiceDate)}) 
 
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
 
 
 Welcome back 
 Log in to book a test drive, buy a car or open the staff dashboard. 
 
 Log in with one click 
 Press a role and the demo signs in for you. Every one of these is a demo account on demo data. 
 ${demoRoles(ctx)}
 
 
 
 ${csrfField(ctx)}
 
 Log in 
 ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: ctx.body.email || '', error: ctx.formErrors && ctx.formErrors.email })}
 ${ui.textField({ label: 'Password', name: 'password', type: 'password', error: ctx.formErrors && ctx.formErrors.password })}
 Log in 
 New here? Create a customer account 
 
 `;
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

/* POST /demo-login/:role - the login page's role buttons land here. The demo
 * accounts are looked up in the database by role, so no password is ever
 * written into the page and the buttons cannot be used to reach anything the
 * role could not already reach. */
function demoLogin(ctx) {
 const byRole = { admin: 'admin@autohub.eg', sales: 'karim@autohub.eg', customer: 'customer@autohub.eg' };
 const email = byRole[String((ctx.params && ctx.params.role) || '')];
 const account = email ? findLoginAccount(ctx.db, email) : null;
 if (!account) {
 ctx.flash('error', 'That demo account is not available.');
 return ctx.redirect('/login');
 }
 startSession(ctx.session, { id: account.id, role: account.role });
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

function registerPage(ctx) {
 const body = `
 
 
 Create your account 
 One account to book test drives, buy a car and follow every service visit. 
 
 ${icon('check')} Book a test drive in a few clicks 
 ${icon('check')} Buy online and download your contract and invoice 
 ${icon('check')} Keep the service history of your car in one place 
 
 
 
 ${csrfField(ctx)}
 Register 
 ${ui.textField({ label: 'Full name', name: 'name', value: (ctx.formValues && ctx.formValues.name) || '', error: ctx.formErrors && ctx.formErrors.name })}
 ${ui.textField({ label: 'Phone', name: 'phone', value: (ctx.formValues && ctx.formValues.phone) || '', placeholder: '+20 1XX XXX XXXX', error: ctx.formErrors && ctx.formErrors.phone })}
 ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: (ctx.formValues && ctx.formValues.email) || '', error: ctx.formErrors && ctx.formErrors.email })}
 ${ui.textField({ label: 'Password', name: 'password', type: 'password', hint: 'At least 8 characters.', error: ctx.formErrors && ctx.formErrors.password })}
 ${ui.textField({ label: 'Confirm password', name: 'confirm', type: 'password', error: ctx.formErrors && ctx.formErrors.confirm })}
 Create account 
 Already registered? Log in 
 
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

/** 24: hold a car for the signed-in customer for a day. */
function holdCar(ctx) {
 const db = ctx.db;
 if (!ctx.user || ctx.user.role !== 'customer') return ctx.forbidden();
 const car = db.prepare('SELECT * FROM Car WHERE CarID = ? AND DeletedAt IS NULL').get(Number(ctx.params.id));
 if (!car) return ctx.notFound();

 const hold = carState.activeHold(db, car.CarID);
 if (hold && hold.customerId !== Number(ctx.user.id)) {
 ctx.flash('error', 'العربية محجوزة لحد تاني دلوقتي. جرّب تاني بعد شوية.');
 return ctx.redirect(`/cars/${car.CarID}`);
 }
 if (!hold && car.Status !== 'Available') {
 ctx.flash('error', `العربية ${car.Status === 'Reserved' ? 'محجوزة' : 'مش متاحة'} ومينفعش تتحجز دلوقتي.`);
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
 ctx.flash('success', `العربية محجوزة لك لحد ${until}.`);
 return ctx.redirect(`/cars/${car.CarID}`);
}

function releaseHold(ctx) {
 const db = ctx.db;
 if (!ctx.user || ctx.user.role !== 'customer') return ctx.forbidden();
 const car = db.prepare('SELECT * FROM Car WHERE CarID = ?').get(Number(ctx.params.id));
 if (!car) return ctx.notFound();
 const hold = carState.activeHold(db, car.CarID);
 if (!hold || hold.customerId !== Number(ctx.user.id)) {
 ctx.flash('error', 'مفيش حجز باسمك على العربية دي.');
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
 ctx.flash('success', 'تم إلغاء الحجز.');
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

/** Light / dark switch. */
function themeSwitch(ctx) {
 ctx.session.theme = ctx.query.theme === 'dark' ? 'dark' : 'light';
 return ctx.redirect(safeNext(ctx.query.next));
}

module.exports = function registerPublic(app) {
 app.get('/', landing);
 app.get('/cars', browse);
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
 ctx.html(` 
 
 
 
 
 Offline · Auto Hub 
 
 
 
 
 
 Offline 
 No connection 
 Auto Hub could not reach the showroom. The cars you already opened are still here; check your connection and try again. 
 Try again 
 
 
 
 `),
 );
 app.get('/login', loginPage);
 app.post('/login', loginSubmit);
 app.post('/demo-login/:role', demoLogin);
 app.get('/register', registerPage);
 app.post('/register', registerSubmit);
 app.post('/logout', logout);
};
