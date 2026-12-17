'use strict';
/**
 * Customer area: account dashboard, test drive booking, purchase requests and
 * maintenance appointments.
 */
const { Form } = require('../validate');
const ui = require('../ui');
const { queueMessage } = require('./commerce');
const { h, money, fmtDate, fmtDateTime, statusPill, carArt, icon, csrfField, fmtWallDate, fmtWallDateTime} = ui;
const { requireCustomer } = require('../auth');
const { refreshCarStatus, nowString, releaseExpiredHolds, holdRemaining, holdLeftText, driveConflict } = require('../cars');
const { driveStatusLabel } = require('../statuses');
const { logActivity } = require('../activity');
const documents = require('../documents');
const { serviceDue, dueNote, modelInterval } = require('../service-due');
const photos = require('../photos');
const savedSearches = require('../saved-searches');

/** A purchase request is assigned to a sales employee of the car's branch. */
function employeeForBranch(db, branchId) {
  const employee =
    db.prepare("SELECT EmployeeID FROM Employee WHERE BranchID = ? AND Role = 'Sales Employee' ORDER BY EmployeeID LIMIT 1").get(branchId) ||
    db.prepare('SELECT EmployeeID FROM Employee WHERE BranchID = ? ORDER BY EmployeeID LIMIT 1').get(branchId) ||
    db.prepare('SELECT EmployeeID FROM Employee ORDER BY EmployeeID LIMIT 1').get();
  return employee ? employee.EmployeeID : null;
}

function hourOf(time) {
  return Number(String(time).slice(0, 2));
}

/**
 * 131: the hours this branch keeps on this day.
 *
 * The booking form prints them and limits the time field to them, but a form is
 * a suggestion: the same hours are checked here, from the branch's own row, and
 * Friday has its own opening time. A drive takes an hour, so the last start is
 * an hour before closing.
 */
function branchHoursFor(car, dateText) {
  const opens = String(car.OpensAt || '09:00');
  const closes = String(car.ClosesAt || '21:00');
  const fridayOpens = String(car.FridayOpensAt || opens);
  const day = (() => {
    const at = new Date(`${String(dateText).slice(0, 10)}T00:00:00`);
    return Number.isNaN(at.getTime()) ? null : at.getDay();
  })();
  return { opens: day === 5 ? fridayOpens : opens, closes };
}

/** The minutes in a 'HH:MM' string, or null. */
function minutesOf(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || '').trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function firstErrors(errors) {
  return Object.values(errors).join(' ');
}

/* ---------------------------------------------------------------------------
 * Dashboard
 * ------------------------------------------------------------------------- */

/**
 * The saved searches block of the account page: every search the customer keeps,
 * the price drops it has caught, and a way to stop watching one.
 */
function savedSearchRows(ctx, searches) {
  const ar = ctx.session && ctx.session.lang === 'ar';
  // In RTL an arrow pointing right reads as "back to the old price", so the
  // glyph follows the writing direction while the DOM order stays old -> new.
  const arrow = ar ? '&larr;' : '&rarr;';
  const said = ar ? 'السعر نزل من' : 'price dropped from';
  const to = ar ? 'إلى' : 'to';
  // The page translator rewrites a text node that is exactly an amount; inside
  // the spoken sentence it is one word among many, so it has to be Arabic here.
  const spoken = (value) => (ar ? money(value).replace(/^EGP\s/, 'ج.م ') : money(value));
  if (!searches.length) {
    return `<p class="muted">You are not watching any search yet. Open <a href="/cars">the catalogue</a>,
      set the filters you want and press "Save this search": when a matching car drops in price it appears here.</p>`;
  }
  return searches
    .map((search) => {
      const hits = search.hits.length
        ? `<ul class="drop-list">${search.hits
            .map(
              (hit) => `<li>
              <a href="/cars/${hit.CarID}">${h(hit.Brand)} ${h(hit.Model)} ${h(hit.Year)}</a>
              <span class="drop-price">${money(hit.OldPrice)} <span aria-hidden="true">${arrow}</span> <strong>${money(hit.NewPrice)}</strong><span class="sr-only"> (${said} ${spoken(hit.OldPrice)} ${to} ${spoken(hit.NewPrice)})</span></span>
              <span class="muted small">${h(fmtDateTime(hit.CreatedAt))}</span>
            </li>`,
            )
            .join('')}</ul>`
        : '<p class="muted small">No price drop yet. We check every time a price is changed.</p>';
      const active = search.Status === 'Active';
      return `<div class="saved-search">
        <div class="saved-search-head">
          <div>
            <p class="saved-search-title">${h(search.Label)}</p>
            <p class="muted small">Saved ${h(fmtDateTime(search.CreatedAt))}${active ? '' : ' \u00b7 no longer watched'}</p>
          </div>
          <div class="saved-search-actions">
            ${active && search.ShareToken
              ? `<p class="share-line"><label class="sr-only" for="share-${search.SearchID}">Share link</label>
                   <input class="input input-share" id="share-${search.SearchID}" type="text" readonly dir="ltr" value="${h(`${baseUrl(ctx)}/s/${search.ShareToken}`)}">
                   <button class="btn btn-ghost btn-sm" type="button" data-copy-target="share-${search.SearchID}">Copy</button></p>`
              : ''}
            ${active
              ? `<form method="post" action="/saved-searches/${search.SearchID}/share" class="inline">
                   ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">${search.ShareToken ? 'New share link' : 'Share link'}</button>
                 </form>
                 <form method="post" action="/saved-searches/${search.SearchID}/close" class="inline">
                   ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Stop watching</button>
                 </form>`
              : ''}
          </div>
        </div>
        ${hits}
      </div>`;
    })
    .join('');
}

/**
 * The last cell of a purchase request row: the contract once a sale exists,
 * otherwise what the branch has decided so far. Without this a cancelled or
 * rejected request still read as "waiting for the branch".
 */
function requestOutcome(request) {
  if (request.SaleID) {
    return `<a class="btn btn-ghost btn-sm" href="/account/sales/${request.SaleID}/contract">Contract</a>`;
  }
  const note =
    {
      Pending: 'Waiting for the branch',
      Confirmed: 'Confirmed, the branch is preparing your documents',
      Completed: 'The branch finished this request',
      Cancelled: 'The branch cancelled this request',
      Rejected: 'The branch rejected this request',
    }[request.Status] || 'Waiting for the branch';
  return `<span class="muted small">${h(note)}</span>`;
}

/**
 * 18: a customer who cannot make a slot has to be able to move or drop it
 * without ringing the branch. Only a drive that has not happened yet offers
 * either button.
 */
function driveActions(ctx, drive) {
  if (!['Pending', 'Confirmed'].includes(drive.Status)) return '<span class="muted small">—</span>';
  const when = String(drive.DriveDate || '');
  const date = when.slice(0, 10);
  const time = when.slice(11, 16) || '11:00';
  return `<form method="post" action="/test-drives/${drive.TestDriveID}/reschedule" class="drive-form">
      ${csrfField({ csrf: ctx.csrf })}
      <input class="input input-sm" type="date" name="date" value="${h(date)}" required aria-label="New date" data-when>
      <input class="input input-sm" type="time" name="time" value="${h(time)}" min="09:00" max="19:00" required aria-label="New time" data-when>
      <button class="btn btn-ghost btn-sm" type="submit">Move</button>
    </form>
    <form method="post" action="/test-drives/${drive.TestDriveID}/cancel" class="inline">
      ${csrfField({ csrf: ctx.csrf })}
      <button class="btn btn-link btn-sm" type="submit">Cancel</button>
    </form>`;
}

/**
 * 211: the extra work the workshop found, put to the customer.
 *
 * A workshop that finds more to do asks before it does it, and the sheet cannot
 * carry a charge nobody agreed to. Each line is one question with two answers.
 */
function approvalBlock(ctx, approvals) {
  if (!approvals.length) return '';
  const rows = approvals
    .map(
      (row) => `<tr>
        <td><strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">${h(fmtWallDate(row.ServiceDate))} &middot; ${h(row.BranchName)}</div></td>
        <td>${h(row.Reason)}</td>
        <td class="num">${money(Math.abs(Number(row.Amount)))}</td>
        <td class="no-print">
          <form method="post" action="/account/service-approvals/${row.AdjustmentID}/approve" class="inline">
            ${csrfField(ctx)}<button class="btn btn-primary btn-sm" type="submit">Approve</button>
          </form>
          <form method="post" action="/account/service-approvals/${row.AdjustmentID}/decline" class="inline">
            ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Decline</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');
  return `<section id="approvals" class="card">
    <h2>Extra work waiting for your answer</h2>
    <p class="muted small">The workshop found more to do. Nothing is charged until you agree, and the job card shows what is waiting.</p>
    <div class="table-wrap">
    <table class="table">
      <thead><tr><th>Car</th><th>Work</th><th class="num">Amount</th><th class="no-print"></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    </div>
  </section>`;
}

/** The adjustment a customer is answering about, or null if it is not theirs. */
function customerAdjustment(ctx, id) {
  return (
    ctx.db
      .prepare(
        `SELECT a.AdjustmentID, a.MaintenanceID, a.Amount, a.Reason, m.CustomerID
         FROM JobAdjustment a JOIN Maintenance m ON m.MaintenanceID = a.MaintenanceID
         WHERE a.AdjustmentID = ? AND m.CustomerID = ?`,
      )
      .get(Number(id), ctx.user.id) || null
  );
}

function serviceApprovalApprove(ctx) {
  const db = ctx.db;
  const row = customerAdjustment(ctx, ctx.params.id);
  if (!row) return ctx.notFound();
  db.prepare("UPDATE JobAdjustment SET ApprovedAt = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE AdjustmentID = ?").run(
    row.AdjustmentID,
  );
  require('../job-costs').recomputeJobCost(db, row.MaintenanceID);
  ctx.flash('success', 'Approved. The work is on your job card.');
  return ctx.redirect('/account#approvals');
}

function serviceApprovalDecline(ctx) {
  const db = ctx.db;
  const row = customerAdjustment(ctx, ctx.params.id);
  if (!row) return ctx.notFound();
  db.prepare('DELETE FROM JobAdjustment WHERE AdjustmentID = ?').run(row.AdjustmentID);
  require('../job-costs').recomputeJobCost(db, row.MaintenanceID);
  ctx.flash('success', 'Declined. Nothing is charged for that work.');
  return ctx.redirect('/account#approvals');
}

function accountPage(ctx) {
  const db = ctx.db;
  const userId = ctx.user.id;
  // 99: the account is where a customer looks, so an expired hold is released
  // here too - not only on the catalogue and the car page.
  releaseExpiredHolds(db);

  /* 99: the holds this customer is sitting on, with the time each one has left,
     so a timer that ends by itself is visible before it ends. */
  const holds = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.HoldUntil, b.Name AS BranchName
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.HoldCustomerID = ? AND c.HoldUntil > ? AND c.DeletedAt IS NULL
       ORDER BY c.HoldUntil`,
    )
    .all(userId, nowString());

  const purchases = db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, c.Year, c.Color, b.Name AS BranchName, e.Name AS EmployeeName
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Employee e ON e.EmployeeID = s.EmployeeID
       WHERE s.CustomerID = ? ORDER BY s.SaleDate DESC`,
    )
    .all(userId);

  const requests = db
    .prepare(
      `SELECT r.*, c.Brand, c.Model, c.Year, b.Name AS BranchName, e.Name AS EmployeeName
       FROM PurchaseRequest r
       JOIN Car c ON c.CarID = r.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Employee e ON e.EmployeeID = r.EmployeeID
       WHERE r.CustomerID = ? ORDER BY r.RequestedAt DESC`,
    )
    .all(userId);

  const myCars = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, s.SaleID, s.SaleDate
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE s.CustomerID = ? ORDER BY s.SaleDate DESC`,
    )
    .all(userId);
  photos.attachPhotos(db, myCars);

  const testDrives = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model, c.Year, b.Name AS BranchName
       FROM TestDrive t
       JOIN Car c ON c.CarID = t.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE t.CustomerID = ? ORDER BY t.DriveDate DESC`,
    )
    .all(userId);

  /* 17: a reminder the day before a booked test drive. The demo sends no mail,
     so the reminder lives where the customer actually looks: at the top of
     their own account, on the day before the booking. */
  const tomorrowStart = new Date();
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  tomorrowStart.setHours(0, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrowStart.getTime() + 24 * 60 * 60 * 1000);
  const when = (value) => new Date(String(value).replace(' ', 'T'));
  const reminders = testDrives.filter(
    (drive) =>
      (drive.Status === 'Pending' || drive.Status === 'Confirmed') &&
      when(drive.DriveDate) >= tomorrowStart &&
      when(drive.DriveDate) < tomorrowEnd,
  );

  const services = db
    .prepare(
      `SELECT m.*, COALESCE(s.Status, 'Scheduled') AS ServiceStatus, c.Brand, c.Model, c.Year, b.Name AS BranchName
       FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE m.CustomerID = ? ORDER BY m.ServiceDate DESC`,
    )
    .all(userId);

  /* 211: extra work the workshop added and this customer has not agreed to yet.
     It is their money, so it is their page that asks. */
  const approvals = db
    .prepare(
      `SELECT a.AdjustmentID, a.Amount, a.Reason, a.ApprovedAt, m.MaintenanceID, m.ServiceDate,
              c.Brand, c.Model, c.CarID, b.Name AS BranchName, COALESCE(st.Status, 'Scheduled') AS ServiceStatus
       FROM JobAdjustment a
       JOIN Maintenance m ON m.MaintenanceID = a.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN ServiceStatus st ON st.MaintenanceID = m.MaintenanceID
       WHERE m.CustomerID = ? AND a.ApprovedAt IS NULL
         AND COALESCE(st.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       ORDER BY a.AdjustmentID DESC`,
    )
    .all(userId);

  const openDrives = testDrives.filter((row) => ['Pending', 'Confirmed'].includes(row.Status)).length;
  const openServices = services.filter((row) => ['Scheduled', 'In Progress'].includes(row.ServiceStatus)).length;

  // Saved searches and the price drops they caught. The unseen ones are counted
  // before they are marked as read, so the badge is right on this visit.
  const searches = savedSearches.listForCustomer(db, userId);
  const unseenDrops = savedSearches.unseenCount(db, userId);
  savedSearches.markSeen(db, userId);
  const savedSearchBlock = savedSearchRows(ctx, searches);

  /* 457: how many of the customer's cars are due a service, worked out once so the
     count in the stats and the reminder on each car cannot disagree. */
  const dueByCar = new Map(myCars.map((car) => [car.CarID, serviceDueText(db, car.CarID)]));
  const dueCount = [...dueByCar.values()].filter(Boolean).length;

  const carRows = myCars.length
    ? myCars
        .map(
          (car) => {
        /* 202: the reminder sits on the car it belongs to, in the customer's own
           garage, rather than in a list of alerts somewhere else. */
        const due = dueByCar.get(car.CarID);
        return `
      <div class="garage-item">
        ${carArt(car, 'garage-art')}
        <div class="garage-body">
          <p class="garage-title">${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</p>
          <p class="muted small">${h(car.Color)} &middot; stock AH-${String(car.CarID).padStart(4, '0')} &middot; bought ${h(fmtDateTime(car.SaleDate))}</p>
          ${due ? `<p class="due-note">${h(due)}</p>` : ''}
          ${scheduleLine(db, car.CarID)}
        </div>
        <div class="garage-actions">
          <a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}/history">Service history</a>
          <a class="btn btn-ghost btn-sm" href="/cars/${car.CarID}">Book a service</a>
        </div>
      </div>`;
        },
        )
        .join('')
    : ui.emptyState('No cars yet', 'When you buy a car it appears here with its service history.');

  const purchaseRows = purchases.length
    ? purchases
        .map(
          (sale) => `
      <tr>
        <td>
          <strong>${h(sale.Brand)} ${h(sale.Model)}</strong>
          <div class="muted small">${h(sale.Year)} &middot; ${h(sale.BranchName)}</div>
        </td>
        <td>${h(fmtDateTime(sale.SaleDate))}</td>
        <td>${h(sale.EmployeeName)}</td>
        <td>${statusPill('Completed')}</td>
        <td class="num">${money(sale.Amount)}</td>
        <td class="row-actions">
          <a class="btn btn-ghost btn-sm" href="/account/sales/${sale.SaleID}/contract">Contract</a>
          <a class="btn btn-ghost btn-sm" href="/account/sales/${sale.SaleID}/invoice">Invoice</a>
          <a class="btn btn-ghost btn-sm" href="/account/sales/${sale.SaleID}/receipt">Receipt</a>
        </td>
      </tr>`,
        )
        .join('')
    : `<tr><td colspan="6" class="muted">No purchases yet. <a href="/cars">Browse the cars in stock</a>.</td></tr>`;

  const requestRows = requests
    .map(
      (request) => `
      <tr>
        <td><strong>${h(documents.requestNumber(request))}</strong></td>
        <td><strong>${h(request.Brand)} ${h(request.Model)}</strong><div class="muted small">${h(request.BranchName)}</div></td>
        <td>${h(fmtDateTime(request.RequestedAt))}</td>
        <td>${h(request.EmployeeName)}</td>
        <td>${statusPill(request.Status)}</td>
        <td class="num">${money(request.Amount)}</td>
        <td>${requestOutcome(request)}</td>
      </tr>`,
    )
    .join('');

  // 21 + 22: what this customer has paid towards each car, and the receipt.
  const payments = db
    .prepare(
      `SELECT p.*, c.CarID, c.Brand, c.Model, c.Year, c.Price AS CarPrice
       FROM Payment p
       LEFT JOIN PurchaseRequest r ON r.PurchaseRequestID = p.PurchaseRequestID
       LEFT JOIN Car c ON c.CarID = r.CarID
       WHERE p.CustomerID = ? ORDER BY p.PaymentID DESC`,
    )
    .all(userId);
  const paymentRows = payments.length
    ? payments
        .map(
          (row) => `<tr>
        <td>${row.CarID ? `<strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">AH-${String(row.CarID).padStart(4, '0')}</div>` : '<span class="muted small">—</span>'}</td>
        <td class="num">${money(row.Amount)}</td>
        <td>${statusPill(row.Status)}</td>
        <td class="num">${row.CarPrice ? money(Math.max(0, Number(row.CarPrice) - payments.filter((p) => p.CarID === row.CarID && p.Status === 'Confirmed').reduce((sum, p) => sum + Number(p.Amount), 0))) : '—'}</td>
        <td><a class="link" href="/receipts/${row.PaymentID}">الإيصال</a></td>
      </tr>`,
        )
        .join('')
    : `<tr><td colspan="5" class="muted">No payments yet. <a class="link" href="/cars">Pay a deposit from a car page</a>.</td></tr>`;

  const driveRows = testDrives.length
    ? testDrives
        .map(
          (row) => `
      <tr>
        <td><strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">${h(row.BranchName)}</div></td>
        <td>${h(fmtWallDateTime(row.DriveDate))}</td>
        <td>${statusPill(driveStatusLabel(row.Status))}</td>
        <td class="drive-actions">${driveActions(ctx, row)}</td>
      </tr>`,
        )
        .join('')
    : `<tr><td colspan="4" class="muted">No test drives booked yet. <a class="link" href="/cars">Book one from a car page</a>.</td></tr>`;

  const serviceRows = services.length
    ? services
        .map(
          (row) => `
      <tr>
        <td><strong>${h(row.Brand)} ${h(row.Model)}</strong></td>
        <td>${h(row.Description)}</td>
        <td>${h(fmtWallDateTime(row.ServiceDate))}</td>
        <td>${statusPill(row.ServiceStatus)}</td>
        <td class="num">${money(row.Cost)}</td>
      </tr>`,
        )
        .join('')
    : `<tr><td colspan="5" class="muted">No service appointments yet.</td></tr>`;

  const requestSection = requestRows
    ? `<section class="card">
        <div class="card-head"><h2>Purchase requests</h2></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Request</th><th>Car</th><th>Requested</th><th>Sales employee</th><th>Status</th><th class="num">Amount</th><th></th></tr></thead>
            <tbody>${requestRows}</tbody>
          </table>
        </div>
      </section>`
    : '';

  const body = `
  <div class="page-head">
    <div>
      <h1>Hello, ${h(ctx.user.name.split(' ')[0])}</h1>
      <p class="muted">Your cars, bookings and documents in one place.</p>
    </div>
    <div class="main-actions">
      <a class="btn btn-ghost" href="/account/documents">My documents</a>
      <a class="btn btn-primary" href="/cars">${icon('search')} Browse cars</a>
    </div>
  </div>

  ${
    reminders.length
      ? reminders
          .map(
            (drive) => `<section class="card reminder-card" id="drive-reminder-${drive.TestDriveID}">
    <h2>Reminder: your test drive is tomorrow</h2>
    <p><strong>${h(drive.Brand)} ${h(drive.Model)} ${h(drive.Year)}</strong></p>
    <p class="muted">${h(drive.BranchName)} &middot; ${h(fmtWallDateTime(drive.DriveDate))}</p>
    <p class="muted small">The branch confirms the slot. If you cannot make it, reschedule or cancel from the list below, so the car is free for someone else.</p>
    <div class="row-actions">
      <a class="btn btn-ghost btn-sm" href="/cars/${drive.CarID}">The car</a>
    </div>
  </section>`,
          )
          .join('')
      : ''
  }

  <div class="stat-row">
    <div class="stat"><span class="stat-label">My cars</span><strong>${myCars.length}</strong>${
      dueCount
        ? `<a class="due-note" href="#garage">${dueCount} car${dueCount === 1 ? '' : 's'} due a service</a>`
        : ''
    }</div>
    <div class="stat"><span class="stat-label">Open test drives</span><strong>${openDrives}</strong></div>
    <div class="stat"><span class="stat-label">Open services</span><strong>${openServices}</strong></div>
    <div class="stat"><span class="stat-label">Purchases</span><strong>${purchases.length}</strong></div>
  </div>

  <section class="card" id="saved-searches">
    <h2>Saved searches${unseenDrops ? ` <span class="pill pill-available">${unseenDrops} new price drop${unseenDrops === 1 ? '' : 's'}</span>` : ''}</h2>
    <a class="btn btn-ghost btn-sm" href="/account/digest">The last digest</a>
    ${savedSearchBlock}
  </section>

  ${holds.length
    ? `<section class="card" id="my-holds">
    <h2>Cars held for you</h2>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th>Held until</th><th>Time left</th><th></th></tr></thead>
        <tbody>${holds
          .map(
            (row) => `<tr>
          <td><strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">AH-${String(row.CarID).padStart(4, '0')} · ${h(row.BranchName)}</div></td>
          <td>${h(fmtDateTime(row.HoldUntil))}</td>
          <td>${h(holdLeftText(holdRemaining(row.HoldUntil)))}</td>
          <td><a class="btn btn-ghost btn-sm" href="/cars/${row.CarID}">Open the car</a></td>
        </tr>`,
          )
          .join('')}</tbody>
      </table>
    </div>
  </section>`
    : ''}

  <section class="card" id="garage">
    <div class="card-head"><h2>My garage</h2></div>
    <div class="garage">${carRows}</div>
  </section>

  ${requestSection}

  <section class="card">
    <div class="card-head"><h2>Test drives</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th>When</th><th>Status</th></tr></thead>
        <tbody>${driveRows}</tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <div class="card-head"><h2>Payments and receipts</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th class="num">Paid</th><th>Status</th><th class="num">Remaining</th><th></th></tr></thead>
        <tbody>${paymentRows}</tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <div class="card-head"><h2>Purchases</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th>Date</th><th>Sales employee</th><th>Status</th><th class="num">Amount</th><th></th></tr></thead>
        <tbody>${purchaseRows}</tbody>
      </table>
    </div>
  </section>

  <section class="card">
    ${approvalBlock(ctx, approvals)}
    <h2>Service appointments</h2>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th>Work</th><th>Date</th><th>Status</th><th class="num">Cost</th></tr></thead>
        <tbody>${serviceRows}</tbody>
      </table>
    </div>
  </section>`;

  return ctx.html(ui.layout(ctx, { title: 'My account', body: `<p><a class="btn btn-ghost" href="/password">Change password</a></p>${body}` }));
}

/* ---------------------------------------------------------------------------
 * Book a test drive
 * ------------------------------------------------------------------------- */

function bookTestDrive(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const carId = form.int('carId', 'Car', { min: 1 });
  const when = form.dateTime('date', 'time', 'Test drive', { minDays: 0, maxDays: 60 });
  const car = carId
    ? db.prepare(
        `SELECT c.*, b.Name AS BranchName,
                COALESCE(bd.OpensAt, '09:00') AS OpensAt, COALESCE(bd.ClosesAt, '21:00') AS ClosesAt,
                COALESCE(bd.FridayOpensAt, '14:00') AS FridayOpensAt
         FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
         LEFT JOIN BranchDetail bd ON bd.BranchID = b.BranchID
         WHERE c.CarID = ?`,
      ).get(carId)
    : null;

  if (!car) {
    ctx.flash('error', 'That car does not exist.');
    return ctx.redirect('/cars');
  }
  const hours = branchHoursFor(car, ctx.body.date);
  const starts = minutesOf(ctx.body.time);
  const opensAt = minutesOf(hours.opens);
  const closesAt = minutesOf(hours.closes);
  if (starts !== null && opensAt !== null && closesAt !== null && (starts < opensAt || starts > closesAt - 60)) {
    form.fail('time', `This branch takes test drives from ${hours.opens} to ${hours.closes}. Choose a time inside those hours.`);
  }

  const duplicate = db
    .prepare("SELECT TestDriveID FROM TestDrive WHERE CarID = ? AND CustomerID = ? AND Status IN ('Pending', 'Confirmed')")
    .get(carId, ctx.user.id);
  if (duplicate) form.fail('carId', 'You already have a test drive booked for this car.');
  // 136: a car is one car. Two drives at the same time are a car in two places,
  // and a customer in two places is just as impossible.
  const clash = form.valid() ? driveConflict(db, { carId, customerId: ctx.user.id, when }) : null;
  if (clash && clash.kind === 'car') {
    form.fail('time', `This car is already booked for a test drive at ${fmtDateTime(clash.when)}. Choose another time.`);
  } else if (clash) {
    form.fail('time', `You already have a test drive at ${fmtDateTime(clash.when)}. Choose another time.`);
  }
  if (car.Status !== 'Available') form.fail('carId', `This car is ${car.Status.toLowerCase()} and cannot be booked right now.`);

  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect(`/cars/${carId}`);
  }

  db.prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)').run(
    carId,
    ctx.user.id,
    when,
    'Pending',
  );
  refreshCarStatus(db, carId);
  logActivity(db, {
    actorType: 'customer',
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: 'Test drive requested',
    details: `${car.Brand} ${car.Model} at ${car.BranchName} on ${when}`,
  });
  // The confirmation is written to the outbox with its real delivery state: no
  // WhatsApp Business account is connected yet, so it waits there, unsent.
  queueMessage(db, {
    toPhone: ctx.user.phone,
    template: 'test_drive_booked',
    body: `Auto Hub: we received your test drive request for ${fmtDateTime(when)} on the ${car.Brand} ${car.Model}. ${car.BranchName} will confirm it.`,
    relatedType: 'TestDrive',
  });
  ctx.flash('success', `Test drive requested for ${fmtDateTime(when)}. ${car.BranchName} will confirm it.`);
  return ctx.redirect('/account');
}

/* ---------------------------------------------------------------------------
 * Purchase request
 * ------------------------------------------------------------------------- */

function requestPurchase(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const carId = form.int('carId', 'Car', { min: 1 });
  const paymentMethod = form.oneOf('paymentMethod', 'Payment method', ['Cash', 'Card', 'Bank Transfer', 'Installments']);
  const car = carId
    ? db.prepare('SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?').get(carId)
    : null;

  if (!car) {
    ctx.flash('error', 'That car does not exist.');
    return ctx.redirect('/cars');
  }
  if (car.Status !== 'Available') form.fail('carId', `This car is ${car.Status.toLowerCase()} and cannot be bought right now.`);
  const employeeId = employeeForBranch(db, car.BranchID);
  if (!employeeId) form.fail('carId', 'No sales employee is available for this branch.');

  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect(`/cars/${carId}`);
  }

  const created = db
    .prepare(
      `INSERT INTO PurchaseRequest (CarID, CustomerID, EmployeeID, Amount, PaymentMethod, RequestedAt, Status)
       VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
    )
    .run(carId, ctx.user.id, employeeId, car.Price, paymentMethod, nowString());
  const reference = documents.requestNumber({ PurchaseRequestID: Number(created.lastInsertRowid), RequestedAt: nowString() });
  refreshCarStatus(db, carId);
  logActivity(db, {
    actorType: 'customer',
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: 'Purchase requested',
    details: `${car.Brand} ${car.Model} for ${ui.money(car.Price)} (${paymentMethod})`,
  });
  ctx.flash('success', `Purchase request ${reference} sent to ${car.BranchName}. The car is reserved for you until they confirm.`);
  return ctx.redirect('/account');
}

/* ---------------------------------------------------------------------------
 * 451: the digest, as a page.
 *
 * A digest is normally an email sent once a day. The demo sends no mail, so this
 * is the page such an email would link to: the price drops found for the
 * customer's saved searches, grouped by the day they were recorded, newest day
 * first. The line under each day says how many drops it holds and what they came
 * to, because a list of prices is not the same as knowing whether it was worth
 * opening.
 * ------------------------------------------------------------------------- */
function digestPage(ctx) {
  const db = ctx.db;
  const data = savedSearches.digest(db, ctx.user.id);

  const dayBlocks = data.days
    .map((entry) => {
      const rows = entry.hits
        .map(
          (hit) => `<tr>
        <td><a href="/cars/${hit.CarID}">${h(hit.Brand)} ${h(hit.Model)} ${h(hit.Year)}</a></td>
        <td class="num">${money(hit.OldPrice)}</td>
        <td class="num"><strong>${money(hit.NewPrice)}</strong></td>
        <td class="num">${money(hit.drop)}</td>
        <td class="muted small">${h(hit.searchLabel)}</td>
      </tr>`,
        )
        .join('');
      return `<section class="card">
        <div class="card-head"><h2>${h(fmtDate(entry.day))}</h2>
          <span class="muted small">${entry.hits.length} drop${entry.hits.length === 1 ? '' : 's'}, ${money(entry.drop)} off in total</span></div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Car</th><th class="num">Was</th><th class="num">Now</th><th class="num">Off</th><th>The search it matched</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
      </section>`;
    })
    .join('');

  const body = data.days.length
    ? `<div class="page-head"><div><h1>Your digest</h1>
        <p class="muted">${data.total} price drop${data.total === 1 ? '' : 's'} across ${data.days.length} day${data.days.length === 1 ? '' : 's'}, newest first.</p></div>
        <div class="main-actions"><a class="btn btn-ghost" href="/account">Back to my account</a></div></div>
      ${dayBlocks}
      <p class="muted small">Each row is a car that dropped in price while it matched one of your saved searches, recorded on the server when the price changed. A day with no drop is not listed, and nothing is emailed: this page is the digest.</p>`
    : `<div class="page-head"><div><h1>Your digest</h1>
        <p class="muted">The price drops your saved searches found.</p></div>
        <div class="main-actions"><a class="btn btn-ghost" href="/account">Back to my account</a></div></div>
      <section class="card">${ui.emptyState('No digest yet', 'When a car matching one of your saved searches drops in price, it appears here the same day.')}</section>`;

  return ctx.html(ui.layout(ctx, { title: 'Your digest', body }));
}

/* ---------------------------------------------------------------------------
 * Maintenance appointment
 * ------------------------------------------------------------------------- */

/**
 * 202: the one line a customer reads about a car that is due its next service.
 * The rule lives in src/service-due.js; this only asks it and keeps the page free
 * of the arithmetic.
 */
/* 219: the interval this model is serviced on, in the customer's own garage, so the
   reminder above has a number behind it. */
function scheduleLine(db, carId) {
  const interval = modelInterval(db, carId);
  if (!interval) return '';
  return `<p class="muted small">Serviced every ${Number(interval.km).toLocaleString('en-US')} km or ${interval.months} months</p>`;
}

/* ---------------------------------------------------------------------------
 * 458: the customer's documents in one place.
 *
 * The invoice, the contract, the receipt and the tax invoice already existed,
 * one link at a time on the sale that produced them. A folder is the other way
 * round: every document this customer has, oldest to newest, each with the car
 * it belongs to and a way to read it or take the PDF. Nothing is copied - the
 * links point at the same documents the sale row points at, so a document can
 * never exist in the folder and not on its sale.
 * ------------------------------------------------------------------------- */
function documentsFolder(ctx) {
  const db = ctx.db;
  const sales = db
    .prepare(
      `SELECT s.SaleID, s.SaleDate, s.Amount, s.PaymentMethod, c.CarID, c.Brand, c.Model, c.Year,
              b.Name AS BranchName
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE s.CustomerID = ? ORDER BY s.SaleDate DESC`,
    )
    .all(ctx.user.id);

  const DOCS = [
    ['Invoice', 'invoice'],
    ['Contract', 'contract'],
    ['Receipt', 'receipt'],
    ['Tax invoice', 'tax-invoice'],
  ];

  const rows = [];
  for (const sale of sales) {
    for (const [label, slug] of DOCS) {
      rows.push({ sale, label, slug });
    }
  }

  const table = `<div class="table-wrap"><table class="data">
    <thead><tr><th>Document</th><th>Car</th><th>Sold</th><th class="row-actions">Read it</th></tr></thead>
    <tbody>${
      rows.length
        ? rows
            .map(
              ({ sale, label, slug }) => `<tr>
        <td><strong>${h(label)}</strong></td>
        <td><a href="/cars/${sale.CarID}">${h(sale.Brand)} ${h(sale.Model)} ${h(sale.Year)}</a>
          <span class="muted small">AH-${String(sale.CarID).padStart(4, '0')}</span></td>
        <td>${h(fmtWallDate(sale.SaleDate))}</td>
        <td class="row-actions">
          <a class="btn btn-ghost btn-sm" href="/account/sales/${sale.SaleID}/${slug}">View</a>
          <a class="btn btn-ghost btn-sm" href="/account/sales/${sale.SaleID}/${slug}.pdf">PDF</a>
        </td>
      </tr>`,
            )
            .join('')
        : '<tr><td colspan="4">No documents yet. They appear here after a purchase.</td></tr>'
    }</tbody>
  </table></div>`;

  return ctx.html(
    ui.layout(ctx, {
      title: 'My documents',
      body: `<div class="page-head"><div><h1>My documents</h1>
        <p class="muted">Every invoice, contract and receipt in one place.</p></div>
        <div class="main-actions"><a class="btn btn-ghost" href="/account">Back to my account</a></div></div>
      <section class="card"><div class="card-head"><h2>Documents</h2>
        <span class="muted small">${rows.length} document${rows.length === 1 ? '' : 's'} across ${sales.length} purchase${sales.length === 1 ? '' : 's'}</span></div>${table}</section>`,
    }),
  );
}

function serviceDueText(db, carId) {
  return dueNote(serviceDue(db, carId));
}

function bookMaintenance(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const carId = form.int('carId', 'Car', { min: 1 });
  const when = form.dateTime('date', 'time', 'Service', { minDays: 0, maxDays: 90 });
  const description = form.text('description', 'Work needed', { max: 300 });
  const car = carId
    ? db.prepare('SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?').get(carId)
    : null;

  if (!car) {
    ctx.flash('error', 'That car does not exist.');
    return ctx.redirect('/cars');
  }
  const owned = db.prepare('SELECT SaleID FROM LiveSale WHERE CarID = ? AND CustomerID = ?').get(carId, ctx.user.id);
  if (!owned) form.fail('carId', 'You can book a service only for a car you bought from Auto Hub.');
  if (hourOf(ctx.body.time) < 8 || hourOf(ctx.body.time) >= 18) {
    form.fail('time', 'The workshop takes appointments between 8:00 AM and 6:00 PM.');
  }

  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect(`/cars/${carId}`);
  }

  const result = db
    .prepare('INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, 0)')
    .run(carId, ctx.user.id, when, description);
  db.prepare('INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, ?, ?)').run(
    Number(result.lastInsertRowid),
    'Scheduled',
    nowString(),
  );
  refreshCarStatus(db, carId);
  logActivity(db, {
    actorType: 'customer',
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: 'Service booked',
    details: `${car.Brand} ${car.Model} on ${when}: ${description}`,
  });
  ctx.flash('success', `Service booked for ${fmtDateTime(when)} at ${car.BranchName}.`);
  return ctx.redirect('/account');
}

/** The site's own address, so a share link is complete rather than a path. */
function baseUrl(ctx) {
  const forwarded = String(ctx.req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwarded || (ctx.req.socket && ctx.req.socket.encrypted ? 'https' : 'http');
  const host = String(ctx.req.headers['x-forwarded-host'] || ctx.req.headers.host || 'localhost');
  return `${proto}://${host}`;
}

/**
 * 121: save the search the visitor has built, under a name they choose.
 *
 * The name is optional: a customer who types nothing gets the search described
 * back to them ("Toyota · SUV · up to EGP 900,000"), which is what the account
 * list showed before there was a way to save one at all.
 */
function saveSearch(ctx) {
  const body = ctx.body || {};
  const filters = {
    label: String(body.label || '').slice(0, 60),
    brand: body.brand,
    model: body.model,
    bodyType: body.body,
    maxPrice: body.priceMax,
  };
  // A search with nothing in it would watch the whole showroom; that is not a
  // search, and the customer can see every car already.
  if (!filters.brand && !filters.model && !filters.bodyType && !filters.maxPrice) {
    ctx.flash('error', 'Set at least one filter first, then save the search.');
    return ctx.redirect('/cars');
  }
  const { searchId, label } = savedSearches.createSearch(ctx.db, ctx.user.id, filters);
  ctx.flash('success', `Saved "${label}". We will tell you in your account when a matching car drops in price.`, {
    href: '/account#saved-searches',
    csrf: ctx.session.csrf,
    label: 'See my searches',
  });
  return ctx.redirect(Number(searchId) ? '/cars' : '/account');
}

/** 122: make (or refresh) the share link of one search. */
function shareSavedSearch(ctx) {
  const token = savedSearches.shareToken(ctx.db, ctx.user.id, Number(ctx.params.id));
  if (!token) {
    ctx.flash('error', 'That search was not found.');
    return ctx.redirect('/account#saved-searches');
  }
  ctx.flash('success', 'The share link is ready below. Anyone who opens it sees the same search, without seeing your account.');
  return ctx.redirect('/account#saved-searches');
}

/** Stop watching one saved search. Scoped to the signed-in customer. */
function closeSavedSearch(ctx) {
  const closed = savedSearches.closeSearch(ctx.db, ctx.user.id, Number(ctx.params.id));
  ctx.flash(closed ? 'success' : 'error', closed ? 'That search is no longer watched.' : 'That search was not found.');
  return ctx.redirect('/account#saved-searches');
}

/** Move a booked test drive to another slot the customer picks. */
function customerDriveReschedule(ctx) {
  const db = ctx.db;
  const drive = db
    .prepare('SELECT * FROM TestDrive WHERE TestDriveID = ? AND CustomerID = ?')
    .get(Number(ctx.params.id), ctx.user.id);
  if (!drive) return ctx.notFound();
  if (!['Pending', 'Confirmed'].includes(drive.Status)) {
    ctx.flash('error', 'That test drive has already happened, so it cannot be moved.');
    return ctx.redirect('/account');
  }
  const form = new Form(ctx.body);
  const when = form.dateTime('date', 'time', 'Test drive', { minDays: 0, maxDays: 60 });
  const hoursCar = db
    .prepare(
      `SELECT COALESCE(bd.OpensAt, '09:00') AS OpensAt, COALESCE(bd.ClosesAt, '21:00') AS ClosesAt,
              COALESCE(bd.FridayOpensAt, '14:00') AS FridayOpensAt
       FROM Car c LEFT JOIN BranchDetail bd ON bd.BranchID = c.BranchID WHERE c.CarID = ?`,
    )
    .get(drive.CarID) || {};
  const hours = branchHoursFor(hoursCar, ctx.body.date);
  const starts = minutesOf(ctx.body.time);
  if (starts !== null && minutesOf(hours.opens) !== null && minutesOf(hours.closes) !== null
      && (starts < minutesOf(hours.opens) || starts > minutesOf(hours.closes) - 60)) {
    form.fail('time', `This branch takes test drives from ${hours.opens} to ${hours.closes}. Choose a time inside those hours.`);
  }
  // 136: the new slot has to be free too, and this booking is not its own clash.
  const clash = form.valid() ? driveConflict(db, { carId: drive.CarID, customerId: ctx.user.id, when, ignoreDriveId: drive.TestDriveID }) : null;
  if (clash && clash.kind === 'car') {
    form.fail('time', `This car is already booked for a test drive at ${fmtDateTime(clash.when)}. Choose another time.`);
  } else if (clash) {
    form.fail('time', `You already have a test drive at ${fmtDateTime(clash.when)}. Choose another time.`);
  }
  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect('/account');
  }
  // A moved booking goes back to Pending: the branch confirms the new slot.
  db.prepare("UPDATE TestDrive SET DriveDate = ?, Status = 'Pending' WHERE TestDriveID = ?").run(when, drive.TestDriveID);
  logActivity(db, {
    actorType: 'customer',
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: 'Test drive moved',
    details: `Test drive #${drive.TestDriveID} moved to ${when}`,
  });
  ctx.flash('success', 'Test drive moved. The branch will confirm the new slot.');
  return ctx.redirect('/account');
}

/** Drop a booked test drive from the customer side. */
function customerDriveCancel(ctx) {
  const db = ctx.db;
  const drive = db
    .prepare('SELECT * FROM TestDrive WHERE TestDriveID = ? AND CustomerID = ?')
    .get(Number(ctx.params.id), ctx.user.id);
  if (!drive) return ctx.notFound();
  if (!['Pending', 'Confirmed'].includes(drive.Status)) {
    ctx.flash('error', 'That test drive has already happened, so it cannot be cancelled.');
    return ctx.redirect('/account');
  }
  db.prepare("UPDATE TestDrive SET Status = 'Cancelled' WHERE TestDriveID = ?").run(drive.TestDriveID);
  logActivity(db, {
    actorType: 'customer',
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    action: 'Test drive cancelled',
    details: `Test drive #${drive.TestDriveID} on ${drive.DriveDate}`,
  });
  ctx.flash('success', 'Test drive cancelled. You can book another slot from the car page.');
  return ctx.redirect('/account');
}

module.exports = function registerCustomer(app) {
  app.get('/account', requireCustomer(accountPage));
  app.get('/account/digest', requireCustomer(digestPage));
  app.post('/saved-searches', requireCustomer(saveSearch));
  app.post('/saved-searches/:id/share', requireCustomer(shareSavedSearch));
  app.post('/saved-searches/:id/close', requireCustomer(closeSavedSearch));
  app.post('/test-drives', requireCustomer(bookTestDrive));
  app.post('/test-drives/:id/reschedule', requireCustomer(customerDriveReschedule));
  app.post('/test-drives/:id/cancel', requireCustomer(customerDriveCancel));
  app.post('/purchases', requireCustomer(requestPurchase));
  app.post('/account/service-approvals/:id/approve', requireCustomer(serviceApprovalApprove));
  app.post('/account/service-approvals/:id/decline', requireCustomer(serviceApprovalDecline));
  app.post('/maintenance', requireCustomer(bookMaintenance));
  app.get('/account/documents', requireCustomer(documentsFolder));
  app.get('/account/sales/:id/contract', requireCustomer(documents.contract));
  app.get('/account/sales/:id/invoice', requireCustomer(documents.invoice));
  app.get('/account/sales/:id/receipt', requireCustomer(documents.saleReceipt));
  app.get('/account/sales/:id/receipt.pdf', requireCustomer(documents.saleReceiptPdf));
  app.get('/account/sales/:id/contract.pdf', requireCustomer(documents.contractPdf));
  app.get('/account/sales/:id/invoice.pdf', requireCustomer(documents.invoicePdf));
  app.get('/account/sales/:id/tax-invoice', requireCustomer(documents.taxInvoice));
  app.get('/account/sales/:id/tax-invoice.pdf', requireCustomer(documents.taxInvoicePdf));
};
