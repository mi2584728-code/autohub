'use strict';
const time = require('../time');
/**
 * Customers and growth (approved extras): favourites and side-by-side
 * comparison, service ratings, the CRM interaction log, ready message
 * templates, a calendar of test drives and service jobs, plus the helpers the
 * staff dashboard uses for notifications and commission.
 */
const { Form, phoneDigits } = require('../validate');
const ui = require('../ui');
const { h, money, fmtDate, fmtDateTime, csrfField, statusPill, COMPARE_LIMIT, fmtWallDate, fmtWallDateTime} = ui;
const { requireCustomer, requireStaff } = require('../auth');
const { logUserActivity } = require('../activity');
const instalments = require('../instalments');

const COMMISSION_RATE = 0.015; // 1.5% of the sale value

function pad(n) {
  return String(n).padStart(2, '0');
}

function nowString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function todayString(date = new Date()) {
  return date ? time.isoDate(date) : time.today();
}

/* ---------------------------------------------------------------------------
 * Favourites and comparison
 * ------------------------------------------------------------------------- */

function favouriteToggle(ctx) {
  const db = ctx.db;
  const carId = Number(ctx.params.id);
  const car = db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ?').get(carId);
  if (!car) return ctx.notFound();
  const existing = db.prepare('SELECT 1 AS yes FROM Favourite WHERE CustomerID = ? AND CarID = ?').get(ctx.user.id, carId);
  if (existing) {
    db.prepare('DELETE FROM Favourite WHERE CustomerID = ? AND CarID = ?').run(ctx.user.id, carId);
    ctx.flash('success', `${car.Brand} ${car.Model} removed from your saved cars.`);
  } else {
    db.prepare('INSERT INTO Favourite (CustomerID, CarID, CreatedAt) VALUES (?, ?, ?)').run(ctx.user.id, carId, nowString());
    ctx.flash('success', `${car.Brand} ${car.Model} saved. Open your saved cars to compare.`);
  }
  const next = String((ctx.body && ctx.body.next) || '');
  return ctx.redirect(next.startsWith('/') ? next : `/cars/${carId}`);
}

function favouritesPage(ctx) {
  const db = ctx.db;
  const cars = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, p.Url AS PhotoUrl FROM Favourite f
       JOIN Car c ON c.CarID = f.CarID JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN CarPhoto p ON p.CarID = c.CarID AND p.IsPrimary = 1
       WHERE f.CustomerID = ? ORDER BY f.CreatedAt DESC`,
    )
    .all(ctx.user.id);

  const cards = cars.length
    ? `<div class="car-grid">${cars.map((car) => ui.carCard(car)).join('')}</div>`
    : '<div class="card"><p class="muted">No saved cars yet. Open any car and press "Save this car" to keep it here.</p></div>';

  const body = `
  <div class="main-head">
    <div>
      <h1>Saved cars</h1>
      <p class="muted">${cars.length} car${cars.length === 1 ? '' : 's'} saved. Compare up to three side by side.</p>
    </div>
    <div class="main-actions">
      ${cars.length >= 2 ? `<a class="btn btn-primary" href="/compare-cars?ids=${cars.slice(0, 3).map((car) => car.CarID).join(',')}">Compare them</a>` : ''}
      <a class="btn btn-ghost" href="/cars">Browse cars</a>
    </div>
  </div>
  ${cards}`;

  return ctx.html(ui.layout(ctx, { title: 'Saved cars', body }));
}

/** 100: the tray lives in the session, three cars at most, first one wins. */
function trayIds(ctx) {
  const list = (ctx.session && ctx.session.compare) || [];
  return list.map(Number).filter((value) => Number.isInteger(value) && value > 0).slice(0, COMPARE_LIMIT);
}

function trayAdd(ctx) {
  const id = Number(ctx.params.id);
  const car = ctx.db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ? AND DeletedAt IS NULL').get(id);
  if (!car) return ctx.notFound();
  const ids = trayIds(ctx);
  if (ids.includes(id)) {
    ctx.flash('success', 'That car is already in the compare tray.');
  } else if (ids.length >= COMPARE_LIMIT) {
    // A tray that quietly drops the first car loses a choice the person made.
    ctx.flash('error', `The compare tray holds ${COMPARE_LIMIT} cars. Remove one before adding another.`);
  } else {
    ids.push(id);
    ctx.session.compare = ids;
    ctx.flash('success', `${car.Brand} ${car.Model} is in the compare tray.`);
  }
  return ctx.redirect(safeBack(ctx, `/cars/${id}`));
}

function trayRemove(ctx) {
  const id = Number(ctx.params.id);
  ctx.session.compare = trayIds(ctx).filter((value) => value !== id);
  return ctx.redirect(safeBack(ctx, '/cars'));
}

function trayClear(ctx) {
  ctx.session.compare = [];
  ctx.flash('success', 'The compare tray is empty.');
  return ctx.redirect(safeBack(ctx, '/cars'));
}

/** Only send the browser back into this site. */
function safeBack(ctx, fallback) {
  const next = ctx.body && ctx.body.next;
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}

function comparePage(ctx) {
  const db = ctx.db;
  const asked = String(ctx.query.ids || '')
    .split(',')
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
  // 100: a link that names its cars fills the tray, so the bar matches the table
  // the reader is looking at. Without ids, the tray is what gets compared.
  const ids = (asked.length ? asked : trayIds(ctx)).slice(0, COMPARE_LIMIT);
  if (asked.length) ctx.session.compare = ids;
  if (ids.length < 2) {
    ctx.flash('error', 'Choose at least two cars to compare.');
    return ctx.redirect('/cars');
  }
  const placeholders = ids.map(() => '?').join(',');
  const cars = db
    .prepare(`SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID IN (${placeholders})`)
    .all(...ids);
  if (cars.length < 2) {
    ctx.flash('error', 'Those cars can no longer be compared.');
    return ctx.redirect('/cars');
  }

  const rows = [
    ['Price', (car) => money(car.Price)],
    ['Year', (car) => car.Year],
    ['Brand', (car) => h(car.Brand)],
    ['Model', (car) => h(car.Model)],
    ['Colour', (car) => h(car.Color)],
    ['Status', (car) => statusPill(car.Status)],
    ['Branch', (car) => h(car.BranchName)],
    ['Estimated monthly, 5 years', (car) => money(instalments.plan({ price: car.Price, downPercent: 20, years: 5 }).monthly)],
  ];

  const head = cars
    .map((car) => `<th><a href="/cars/${car.CarID}">${h(car.Brand)} ${h(car.Model)}</a><div class="muted small">${ui.stockNo(car.CarID)}</div></th>`)
    .join('');
  const bodyRows = rows
    .map(([label, render]) => `<tr><td><strong>${h(label)}</strong></td>${cars.map((car) => `<td>${render(car)}</td>`).join('')}</tr>`)
    .join('');

  const body = `
  <div class="main-head">
    <div>
      <h1>Compare cars</h1>
      <p class="muted">Side by side, the facts that decide it.</p>
    </div>
    <div class="main-actions"><a class="btn btn-ghost" href="/cars">Back to all cars</a></div>
  </div>
  <div class="card">
    <div class="table-wrap">
      <table class="data compare-table">
        <thead><tr><th></th>${head}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
  </div>`;

  return ctx.html(ui.layout(ctx, { title: 'Compare cars', body }));
}

/* ---------------------------------------------------------------------------
 * Service rating
 * ------------------------------------------------------------------------- */

function rateService(ctx) {
  const db = ctx.db;
  const maintenanceId = Number(ctx.params.id);
  const record = db
    .prepare(
      `SELECT m.*, st.Status AS ServiceStatus FROM Maintenance m
       LEFT JOIN ServiceStatus st ON st.MaintenanceID = m.MaintenanceID
       WHERE m.MaintenanceID = ?`,
    )
    .get(maintenanceId);
  if (!record) return ctx.notFound();
  if (record.CustomerID !== ctx.user.id) return ctx.forbidden();
  if (record.ServiceStatus !== 'Completed') {
    ctx.flash('error', 'You can rate a service once the work is completed.');
    return ctx.redirect(`/cars/${record.CarID}/history`);
  }
  const form = new Form(ctx.body);
  const stars = form.int('stars', 'Rating', { min: 1, max: 5 });
  const comment = form.text('comment', 'Comment', { required: false, max: 400 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/cars/${record.CarID}/history`);
  }
  db.prepare(
    `INSERT INTO ServiceRating (MaintenanceID, CustomerID, Stars, Comment, CreatedAt) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(MaintenanceID, CustomerID) DO UPDATE SET Stars = excluded.Stars, Comment = excluded.Comment, CreatedAt = excluded.CreatedAt`,
  ).run(maintenanceId, ctx.user.id, stars, comment, nowString());
  ctx.flash('success', 'Thanks, your rating is saved.');
  return ctx.redirect(`/cars/${record.CarID}/history`);
}

/* ---------------------------------------------------------------------------
 * CRM: the interaction log per customer
 * ------------------------------------------------------------------------- */

const INTERACTION_KINDS = ['Phone call', 'WhatsApp', 'Showroom visit', 'Email', 'Test drive', 'After-sales follow-up', 'Complaint'];

function customersPage(ctx) {
  const db = ctx.db;
  const typed = String(ctx.query.phone || '').trim();
  const wanted = phoneDigits(typed);
  const all = db
    .prepare(
      `SELECT cu.*,
              (SELECT COUNT(*) FROM LiveSale s WHERE s.CustomerID = cu.CustomerID) AS Purchases,
              (SELECT COUNT(*) FROM InteractionLog l WHERE l.CustomerID = cu.CustomerID) AS Notes,
              (SELECT COUNT(*) FROM Favourite f WHERE f.CustomerID = cu.CustomerID) AS Saved
       FROM Customer cu ORDER BY cu.Name`,
    )
    .all();
  // A pasted number is often a fragment of the stored one, so either side may
  // be the shorter: the search looks for the typed digits inside the stored ones.
  const rows = wanted ? all.filter((row) => phoneDigits(row.Phone).includes(wanted)) : all;

  const table = rows
    .map(
      (row) => `<tr>
      <td><a href="/staff/customers/${row.CustomerID}"><strong>${h(row.Name)}</strong></a>
        <div class="muted small">${h(row.Email)}</div></td>
      <td>${ui.phoneText(row.Phone)}</td>
      <td class="num">${row.Purchases}</td>
      <td class="num">${row.Saved}</td>
      <td class="num">${row.Notes}</td>
      <td class="row-actions"><a class="btn btn-ghost btn-sm" href="/staff/customers/${row.CustomerID}">Open</a></td>
    </tr>`,
    )
    .join('');

  const body = `
  <form class="toolbar" method="get" action="/staff/customers">
    <input class="input" type="search" name="phone" value="${h(typed)}" aria-label="Search by phone number" placeholder="Search by phone number">
    <button class="btn btn-ghost" type="submit">Search</button>
    ${typed ? '<a class="btn btn-ghost" href="/staff/customers">Show everyone</a>' : ''}
  </form>
  <section class="card">
    <div class="card-head"><h2>${typed ? 'Matching customers' : 'Customers'}</h2></div>
    <p class="muted small">${
      typed
        ? rows.length
          ? `Matching customers: ${rows.length} of ${all.length}`
          : 'No customer has that number.'
        : 'Every customer, what they bought, and how many notes the team has written about them.'
    }</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Customer</th><th>Phone</th><th class="num">Purchases</th><th class="num">Saved cars</th><th class="num">Notes</th><th></th></tr></thead>
        <tbody>${rows.length ? table : `<tr><td colspan="6" class="muted">No customer has that number. <a class="link" href="/staff/customers">Show everyone</a>.</td></tr>`}</tbody>
      </table>
    </div>
  </section>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Customers', subtitle: 'The CRM side of the showroom', body, active: '/staff/customers', actions: ui.printButton() }));
}

function customerPage(ctx) {
  const db = ctx.db;
  const id = Number(ctx.params.id);
  const customer = db.prepare('SELECT * FROM Customer WHERE CustomerID = ?').get(id);
  if (!customer) return ctx.notFound();

  const sales = db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, c.Year FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.CustomerID = ? ORDER BY s.SaleDate DESC`,
    )
    .all(id);
  const drives = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE t.CustomerID = ? ORDER BY t.DriveDate DESC LIMIT 5`,
    )
    .all(id);
  const notes = db
    .prepare(
      `SELECT l.*, e.Name AS EmployeeName FROM InteractionLog l
       LEFT JOIN Employee e ON e.EmployeeID = l.EmployeeID
       WHERE l.CustomerID = ? ORDER BY l.CreatedAt DESC`,
    )
    .all(id);

  // 150: the cars this customer has, and the work we did on them. A car they
  // bought here and a car they only brought in for service both belong on the
  // file: the second one is the reason they know the showroom at all.
  const services = db
    .prepare(
      `SELECT m.*, c.Brand, c.Model, c.Year,
              (SELECT st.Status FROM ServiceStatus st WHERE st.MaintenanceID = m.MaintenanceID
               ORDER BY st.UpdatedAt DESC LIMIT 1) AS Status
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       WHERE m.CustomerID = ? ORDER BY m.ServiceDate DESC`,
    )
    .all(id);

  const carsInHand = new Map();
  for (const sale of sales) {
    carsInHand.set(sale.CarID, {
      label: `${sale.Brand} ${sale.Model} ${sale.Year}`,
      sale,
      services: [],
    });
  }
  for (const job of services) {
    if (!carsInHand.has(job.CarID)) {
      carsInHand.set(job.CarID, { label: `${job.Brand} ${job.Model} ${job.Year}`, sale: null, services: [] });
    }
    carsInHand.get(job.CarID).services.push(job);
  }
  const serviceSpend = services.reduce((sum, job) => sum + Number(job.Cost || 0), 0);

  const carBlocks = carsInHand.size
    ? [...carsInHand.values()]
        .map((entry) => {
          const rows = entry.services.length
            ? entry.services
                .map(
                  (job) => `<tr>
                <td>${fmtWallDate(job.ServiceDate)}</td>
                <td>${h(job.Description)}</td>
                <td>${job.Status ? statusPill(job.Status) : '<span class="muted">-</span>'}</td>
                <td class="num">${money(job.Cost)}</td>
              </tr>`,
                )
                .join('')
            : '<tr><td colspan="4" class="muted">No services yet.</td></tr>';
          const spend = entry.services.reduce((sum, job) => sum + Number(job.Cost || 0), 0);
          const bought = entry.sale
            ? `<div class="muted small"><span>Paid</span> ${money(entry.sale.Amount)} &middot; ${fmtDate(entry.sale.SaleDate)}</div>`
            : '<div class="muted small">Not bought here</div>';
          return `<div class="car-service">
            <div class="card-head"><h3>${h(entry.label)}</h3>${bought}</div>
            <div class="table-wrap">
              <table class="data">
                <thead><tr><th>Date</th><th>What was done</th><th>Status</th><th class="num">Cost</th></tr></thead>
                <tbody>${rows}</tbody>
                <tfoot>
                  <tr><th colspan="3">Services</th><td class="num">${entry.services.length}</td></tr>
                  <tr><th colspan="3">Service spend</th><td class="num">${money(spend)}</td></tr>
                </tfoot>
              </table>
            </div>
          </div>`;
        })
        .join('')
    : '<p class="muted">No cars yet.</p>';

  const noteRows = notes.length
    ? notes
        .map(
          (note) => `<li class="timeline-item">
        <span class="timeline-dot"></span>
        <div>
          <p><strong>${h(note.Kind)}</strong> <span class="muted small">${fmtDateTime(note.CreatedAt)} &middot; ${h(note.EmployeeName || 'Staff')}</span></p>
          <p class="muted">${h(note.Note)}</p>
        </div>
      </li>`,
        )
        .join('')
    : '<li class="muted">No notes yet.</li>';

  const purchaseRows = sales.length
    ? sales
        .map(
          (sale) => `<tr><td>${fmtDate(sale.SaleDate)}</td><td>${h(sale.Brand)} ${h(sale.Model)} ${sale.Year}</td><td class="num">${money(sale.Amount)}</td><td><a class="btn btn-ghost btn-sm" href="/staff/sales/${sale.SaleID}/invoice">Invoice</a></td></tr>`,
        )
        .join('')
    : '<tr><td colspan="4" class="muted">No purchase yet.</td></tr>';

  const body = `
  <div class="stat-row">
    <div class="stat"><span class="stat-label">Purchases</span><strong>${sales.length}</strong></div>
    <div class="stat"><span class="stat-label">Test drives</span><strong>${drives.length}</strong></div>
    <div class="stat"><span class="stat-label">Services</span><strong>${services.length}</strong></div>
    <div class="stat"><span class="stat-label">Service spend</span><strong>${money(serviceSpend)}</strong></div>
    <div class="stat"><span class="stat-label">Notes</span><strong>${notes.length}</strong></div>
  </div>
  <div class="card">
    <div class="card-head"><h2>Contact</h2></div>
    <p>${h(customer.Name)} &middot; ${h(customer.Email)} &middot; ${ui.phoneText(customer.Phone)}</p>
  </div>
  <div class="card">
    <div class="card-head"><h2>Purchases</h2></div>
    <div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Car</th><th class="num">Amount</th><th></th></tr></thead><tbody>${purchaseRows}</tbody></table></div>
  </div>
  <div class="card">
    <div class="card-head"><h2>Cars and services</h2></div>
    <p class="muted small">Every car this customer has, what we sold it for, and the work we have done on it.</p>
    ${carBlocks}
  </div>
  <section class="card">
    <div class="card-head"><h2>Add a note</h2></div>
    <form method="post" action="/staff/customers/${customer.CustomerID}/log" class="form-grid">
      ${csrfField(ctx)}
      ${ui.selectField({ label: 'Kind', name: 'kind', value: '', options: INTERACTION_KINDS.map((kind) => ({ value: kind, label: kind })) })}
      ${ui.textField({ label: 'What was said', name: 'note', value: '' })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Save note</button></div>
    </form>
  </section>
  <div class="card">
    <div class="card-head"><h2>Interaction log</h2></div>
    <ul class="timeline">${noteRows}</ul>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: customer.Name,
      subtitle: 'Customer file',
      body,
      active: '/staff/customers',
      actions: '<a class="btn btn-ghost" href="/staff/customers">All customers</a>',
    }),
  );
}

function addInteraction(ctx) {
  const db = ctx.db;
  const id = Number(ctx.params.id);
  const customer = db.prepare('SELECT * FROM Customer WHERE CustomerID = ?').get(id);
  if (!customer) return ctx.notFound();
  const form = new Form(ctx.body);
  const kind = form.text('kind', 'Kind', { max: 40 });
  const note = form.text('note', 'Note', { max: 400 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/customers/${id}`);
  }
  db.prepare('INSERT INTO InteractionLog (CustomerID, EmployeeID, Kind, Note, CreatedAt) VALUES (?, ?, ?, ?, ?)').run(
    id,
    ctx.user.id,
    kind,
    note,
    nowString(),
  );
  logUserActivity(db, ctx.user, 'Customer note', `${customer.Name}: ${kind}`);
  ctx.flash('success', 'Note saved.');
  return ctx.redirect(`/staff/customers/${id}`);
}

/* ---------------------------------------------------------------------------
 * Ready message templates
 * ------------------------------------------------------------------------- */

function templatesPage(ctx) {
  const db = ctx.db;
  const nextDrive = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model, cu.Name AS CustomerName FROM TestDrive t
       JOIN Car c ON c.CarID = t.CarID JOIN Customer cu ON cu.CustomerID = t.CustomerID
       WHERE t.Status IN ('Pending', 'Confirmed') ORDER BY t.DriveDate LIMIT 1`,
    )
    .get();
  const lastSale = db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, cu.Name AS CustomerName FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID JOIN Customer cu ON cu.CustomerID = s.CustomerID
       ORDER BY s.SaleDate DESC LIMIT 1`,
    )
    .get();

  const when = nextDrive ? fmtWallDateTime(nextDrive.DriveDate) : '[date and time]';
  const who = nextDrive ? nextDrive.CustomerName : '[customer name]';
  const car = nextDrive ? `${nextDrive.Brand} ${nextDrive.Model}` : '[car]';
  const saleCar = lastSale ? `${lastSale.Brand} ${lastSale.Model}` : '[car]';
  const saleWho = lastSale ? lastSale.CustomerName : '[customer name]';

  const templates = [
    {
      title: 'Confirm a test drive',
      text: `Hello ${who}, this is Auto Hub. Your test drive of the ${car} is confirmed for ${when}. Please bring your driving licence. Reply here if you need to move it.`,
    },
    {
      title: 'Reminder the day before',
      text: `Hello ${who}, a reminder that your test drive of the ${car} is tomorrow at ${when}. See you at the showroom.`,
    },
    {
      title: 'Thank you after a purchase',
      text: `Hello ${saleWho}, thank you for choosing Auto Hub for your ${saleCar}. Your contract and invoice are ready, and your first service is on us. Call us any time on +20 3 425 7788.`,
    },
    {
      title: 'Service ready for collection',
      text: 'Hello, your car is ready for collection from Auto Hub. The workshop is open until 6 PM today. Thank you for choosing us.',
    },
    {
      title: 'Insurance or licence expiring',
      text: 'Hello, a quick reminder from Auto Hub: the insurance or licence on your car is about to expire. Reply and we will renew it for you at the branch.',
    },
  ];

  const cards = templates
    .map(
      (template) => `<div class="card template-card">
      <h3>${h(template.title)}</h3>
      <textarea class="input template-text" rows="7" readonly aria-label="${h(template.title)}">${h(template.text)}</textarea>
      <div class="form-actions"><button class="btn btn-ghost btn-sm" type="button" data-copy>Copy</button></div>
    </div>`,
    )
    .join('');

  const body = `
  <p class="muted">Ready-made wording for the messages the team sends every day, filled in with the next test drive and the latest sale. Copy, paste, send.</p>
  <div class="grid-2">${cards}</div>
  <script>
    document.querySelectorAll('[data-copy]').forEach(function (button) {
      button.addEventListener('click', function () {
        var box = button.closest('.template-card').querySelector('textarea');
        box.select();
        if (navigator.clipboard) navigator.clipboard.writeText(box.value);
        button.textContent = 'Copied';
        setTimeout(function () { button.textContent = 'Copy'; }, 1500);
      });
    });
  </script>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Message templates', subtitle: 'Words ready to send', body, active: '/staff/templates' }));
}

/* ---------------------------------------------------------------------------
 * Calendar of test drives and service jobs
 * ------------------------------------------------------------------------- */

function calendarPage(ctx) {
  const db = ctx.db;
  const monthParam = String(ctx.query.month || '');
  const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : todayString().slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(year, monthNumber - 1, 1);
  const startWeekday = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const monthStart = `${month}-01 00:00`;
  const nextMonth = new Date(year, monthNumber, 1);
  const monthEnd = `${nextMonth.getFullYear()}-${pad(nextMonth.getMonth() + 1)}-01 00:00`;

  const drives = db
    .prepare(
      `SELECT t.DriveDate AS eventDate, t.Status, c.Brand, c.Model, cu.Name AS CustomerName
       FROM TestDrive t JOIN Car c ON c.CarID = t.CarID JOIN Customer cu ON cu.CustomerID = t.CustomerID
       WHERE t.DriveDate >= ? AND t.DriveDate < ?`,
    )
    .all(monthStart, monthEnd);
  const jobs = db
    .prepare(
      `SELECT m.ServiceDate AS eventDate, COALESCE(s.Status, 'Scheduled') AS Status, c.Brand, c.Model, m.Description
       FROM Maintenance m LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       WHERE m.ServiceDate >= ? AND m.ServiceDate < ?`,
    )
    .all(monthStart, monthEnd);

  const byDay = new Map();
  const add = (when, entry) => {
    const day = String(when).slice(8, 10);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(entry);
  };
  for (const drive of drives) {
    add(drive.eventDate, { kind: 'drive', text: `Test drive: ${drive.CustomerName} - ${drive.Brand} ${drive.Model}` });
  }
  for (const job of jobs) {
    add(job.eventDate, { kind: 'job', text: `Service: ${job.Brand} ${job.Model} - ${job.Description}` });
  }

  let cells = '';
  for (let i = 0; i < startWeekday; i += 1) cells += '<div class="cal-cell cal-empty"></div>';
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = pad(day);
    const entries = byDay.get(key) || [];
    const isToday = `${year}-${pad(monthNumber)}-${key}` === todayString();
    cells += `<div class="cal-cell${isToday ? ' cal-today' : ''}">
      <span class="cal-day">${day}</span>
      ${entries
        .map(
          (entry) =>
            `<span class="cal-entry cal-${entry.kind}" title="${h(entry.text)}">${h(entry.text.length > 34 ? `${entry.text.slice(0, 33)}...` : entry.text)}</span>`,
        )
        .join('')}
    </div>`;
  }

  const previous = new Date(year, monthNumber - 2, 1);
  const following = new Date(year, monthNumber, 1);
  const link = (date, label) =>
    `<a class="btn btn-ghost btn-sm" href="/staff/calendar?month=${date.getFullYear()}-${pad(date.getMonth() + 1)}">${label}</a>`;
  const monthName = first.toLocaleString('en-GB', { month: 'long', year: 'numeric' });

  const body = `
  <div class="main-head">
    <div>
      <h2>${h(monthName)}</h2>
      <p class="muted">${drives.length} test drive${drives.length === 1 ? '' : 's'} and ${jobs.length} service job${jobs.length === 1 ? '' : 's'} this month.</p>
    </div>
    <div class="main-actions">${link(previous, 'Previous')}${link(following, 'Next')}</div>
  </div>
  <div class="card">
    <div class="cal-head">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => `<span>${day}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <p class="muted small"><span class="cal-legend cal-drive"></span> test drives <span class="cal-legend cal-job"></span> service jobs</p>
  </div>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Calendar', subtitle: 'Test drives and workshop', body, active: '/staff/calendar' }));
}

/* ---------------------------------------------------------------------------
 * Helpers used by the staff dashboard
 * ------------------------------------------------------------------------- */

function notifications(db, branchId) {
  const scope = branchId ? ' AND c.BranchID = ?' : '';
  const params = branchId ? [branchId] : [];
  const items = [];

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowString = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
  const drives = db
    .prepare(
      `SELECT COUNT(*) AS n FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE t.Status IN ('Pending', 'Confirmed') AND substr(t.DriveDate, 1, 10) = ?${scope}`,
    )
    .get(tomorrowString, ...params).n;
  if (drives) {
    items.push({ tone: 'info', text: `${drives} test drive${drives === 1 ? '' : 's'} booked for tomorrow.`, href: '/staff/test-drives' });
  }

  const reserved = db
    .prepare(
      `SELECT COUNT(*) AS n FROM Car c
       WHERE c.Status = 'Reserved' AND NOT EXISTS (SELECT 1 FROM LiveSale s WHERE s.CarID = c.CarID)${scope}`,
    )
    .get(...params).n;
  if (reserved) {
    items.push({ tone: 'warn', text: `${reserved} car${reserved === 1 ? ' is' : 's are'} reserved but not sold. Follow up before the customer walks.`, href: '/staff/cars?status=Reserved' });
  }

  const lowStock = db
    .prepare(
      `SELECT b.Name, COUNT(c.CarID) AS n FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID AND c.Status = 'Available'
       ${branchId ? 'WHERE b.BranchID = ?' : ''}
       GROUP BY b.BranchID, b.Name HAVING COUNT(c.CarID) < 3`,
    )
    .all(...params);
  for (const branch of lowStock) {
    items.push({ tone: 'warn', text: `${branch.Name} has only ${branch.n} car${branch.n === 1 ? '' : 's'} available. Low stock.`, href: '/staff/inventory' });
  }

  const expired = db
    .prepare(
      `SELECT COUNT(*) AS n FROM CarCompliance cc JOIN Car c ON c.CarID = cc.CarID
       WHERE ((cc.InsuranceExpiry IS NOT NULL AND cc.InsuranceExpiry < ?)
          OR (cc.LicenceExpiry IS NOT NULL AND cc.LicenceExpiry < ?))${scope}`,
    )
    .get(todayString(), todayString(), ...params).n;
  if (expired) {
    items.push({ tone: 'danger', text: `${expired} car${expired === 1 ? ' has' : 's have'} an expired insurance policy or licence.`, href: '/staff/compliance' });
  }

  return items;
}

/** 149: what a single sale pays the person who made it. The same rate as the
 * monthly summary, so a line and the total on the dashboard cannot disagree. */
function commissionFor(amount) {
  return Math.round(Number(amount) * COMMISSION_RATE);
}

function commissionSummary(db, employeeId) {
  const month = time.monthWindow(time.monthOf(new Date()));
  const row = db
    .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(Amount), 0) AS total FROM LiveSale WHERE EmployeeID = ? AND SaleDate >= ? AND SaleDate < ?')
    .get(employeeId, month.start, month.end);
  return { sales: row.n, total: row.total, commission: Math.round(row.total * COMMISSION_RATE) };
}

/* ---------------------------------------------------------------------------
 * Registration
 * ------------------------------------------------------------------------- */

module.exports = function registerGrowth(app) {
  app.post('/account/favourites/:id', requireCustomer(favouriteToggle));
  app.get('/account/favourites', requireCustomer(favouritesPage));
  app.get('/compare-cars', comparePage);
  app.post('/compare/add/:id', trayAdd);
  app.post('/compare/remove/:id', trayRemove);
  app.post('/compare/clear', trayClear);
  app.post('/account/service/:id/rating', requireCustomer(rateService));

  app.get('/staff/customers', requireStaff(customersPage));
  app.get('/staff/customers/:id', requireStaff(customerPage));
  app.post('/staff/customers/:id/log', requireStaff(addInteraction));

  app.get('/staff/templates', requireStaff(templatesPage));
  app.get('/staff/calendar', requireStaff(calendarPage));
};

module.exports.notifications = notifications;
module.exports.commissionSummary = commissionSummary;
module.exports.commissionFor = commissionFor;
module.exports.COMMISSION_RATE = COMMISSION_RATE;
