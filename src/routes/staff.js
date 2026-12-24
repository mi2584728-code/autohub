'use strict';
/**
 * Staff area: dashboard, cars, test drives, sales, maintenance, inventory and
 * management reports.
 *
 * Access control: an Admin sees every branch, a Sales Employee only the branch
 * they belong to (scopeBranch returns their BranchID).
 */
const fs = require('node:fs');
const path = require('node:path');
const time = require('../time');
const { csvCell } = require('../csv');
const barcode = require('../barcode');
const { Form } = require('../validate');
const ui = require('../ui');
const { h, money, fmtDate, fmtDateTime, fmtMonth, statusPill, carArt, icon, csrfField, fmtWallDate, fmtWallDateTime} = ui;
const { CARRIED_OVER, jobLines, recomputeJobCost, setJobLabour, round2 } = require('../job-costs');
const { serviceDue } = require('../service-due');
const { MONTH_NAMES, translateText } = require('../i18n');
const { checkPlate, countries: plateCountries, DEFAULT_COUNTRY } = require('../plate');
const { requireStaff, readNamedPreference, saveNamedPreference } = require('../auth');
const { refreshCarStatus, nowString, releaseExpiredHolds, reservedFor, backFromService } = require('../cars');
const { logUserActivity } = require('../activity');
const documents = require('../documents');
const growth = require('./growth');
const photos = require('../photos');
const savedSearches = require('../saved-searches');
const charts = require('../charts');
const forecast = require('../forecast');
const whatsapp = require('../whatsapp');
const discounts = require('../discounts');
const exportPolicy = require('../exports');

/* 185: a shift starts at a time of day, not a date, so the line reads
   "on duty since 1:05 pm" and not a whole timestamp. */
function fmtTime(value) {
  return time.formatTime(value);
}

const PAYMENT_METHODS = ['Cash', 'Card', 'Bank Transfer', 'Installments'];
const { CAR_STATUSES, DRIVE_STATUSES, driveStatusLabel } = require('../statuses');


/** null = every branch (admin), otherwise the employee's branch. An admin who
 * picked a branch from the console's own switcher (idea 166) sees that branch
 * until they switch back to every branch. */
function scopeBranch(ctx) {
  if (ctx.user.role !== 'admin') return ctx.user.branchId;
  const chosen = ctx.session && ctx.session.staffBranch ? Number(ctx.session.staffBranch) : 0;
  if (!chosen) return null;
  const exists = ctx.db.prepare('SELECT BranchID FROM Branch WHERE BranchID = ?').get(chosen);
  return exists ? chosen : null;
}

function branches(db) {
  return db.prepare('SELECT * FROM Branch ORDER BY Name').all();
}

function customers(db) {
  return db.prepare('SELECT CustomerID, Name, Email FROM Customer ORDER BY Name').all();
}

function firstErrors(errors) {
  return Object.values(errors).join(' ');
}

function findCarInScope(ctx, carId) {
  const branchId = scopeBranch(ctx);
  const car = ctx.db.prepare('SELECT * FROM Car WHERE CarID = ?').get(carId);
  if (!car) return null;
  if (car.DeletedAt) return null;
  if (branchId && car.BranchID !== branchId) return null;
  return car;
}

/* ---------------------------------------------------------------------------
 * Dashboard
 * ------------------------------------------------------------------------- */

function dashboard(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const scope = branchId ? ' AND c.BranchID = ?' : '';
  const params = branchId ? [branchId] : [];
  const thisMonth = time.monthWindow(time.monthOf(new Date()));

  const countCars = (status) =>
    db.prepare(`SELECT COUNT(*) AS n FROM Car c WHERE c.Status = ? AND c.DeletedAt IS NULL${scope}`).get(status, ...params).n;

  const salesThisMonth = db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(s.Amount), 0) AS total
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
    )
    .get(thisMonth.start, thisMonth.end, ...params);

  const pendingRequests = db
    .prepare(
      `SELECT COUNT(*) AS n FROM PurchaseRequest r JOIN Car c ON c.CarID = r.CarID
       WHERE r.Status = 'Pending'${scope}`,
    )
    .get(...params).n;

  const pendingDrives = db
    .prepare(
      `SELECT COUNT(*) AS n FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE t.Status = 'Pending'${scope}`,
    )
    .get(...params).n;

  /* 509: the day's briefing, at the top of the console home. The desk opens the
     console in the morning and wants one line per thing that moved since it last
     looked, not six totals it has to compare from memory. Every number counts one
     Cairo day - midnight to midnight, from src/time.js, because the server runs
     UTC - and every row says what it counts. Nothing here is a second opinion
     about money: the counts are the day's, and the money stays on the reports. */
  const todayKey = time.today();
  const todayWindow = time.dayWindow(todayKey);
  const yesterdayWindow = time.dayWindow(time.lastDays(2)[0]);
  const countBetween = (sql, win) => db.prepare(sql).get(win.start, win.end, ...params).n;
  const briefing = {
    soldToday: countBetween(
      `SELECT COUNT(*) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
      todayWindow,
    ),
    soldYesterday: countBetween(
      `SELECT COUNT(*) AS n FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
      yesterdayWindow,
    ),
    requestsToday: countBetween(
      `SELECT COUNT(*) AS n FROM PurchaseRequest r JOIN Car c ON c.CarID = r.CarID
       WHERE r.RequestedAt >= ? AND r.RequestedAt < ?${scope}`,
      todayWindow,
    ),
    drivesToday: countBetween(
      `SELECT COUNT(*) AS n FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE t.DriveDate >= ? AND t.DriveDate < ?${scope}`,
      todayWindow,
    ),
    // A service date is a wall-clock day a person typed, not a moment, so it is
    // matched on its own date part rather than against the window's timestamps.
    jobsToday: db
      .prepare(
        `SELECT COUNT(*) AS n FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
         WHERE substr(m.ServiceDate, 1, 10) = ?${scope}`,
      )
      .get(todayKey, ...params).n,
    waiting: pendingRequests + pendingDrives,
  };

  const openServices = db
    .prepare(
      `SELECT COUNT(*) AS n FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       WHERE COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress')${scope}`,
    )
    .get(...params).n;

  const upcomingDrives = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model, cu.Name AS CustomerName, b.Name AS BranchName
       FROM TestDrive t
       JOIN Car c ON c.CarID = t.CarID
       JOIN Customer cu ON cu.CustomerID = t.CustomerID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE t.Status IN ('Pending', 'Confirmed')${scope}
       ORDER BY t.DriveDate LIMIT 6`,
    )
    .all(...params);

  const recentSales = db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, cu.Name AS CustomerName, e.Name AS EmployeeName
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID
       JOIN Employee e ON e.EmployeeID = s.EmployeeID
       WHERE 1 = 1${scope}
       ORDER BY s.SaleDate DESC LIMIT 6`,
    )
    .all(...params);

  const openJobs = db
    .prepare(
      `SELECT m.*, COALESCE(s.Status, 'Scheduled') AS ServiceStatus, c.Brand, c.Model, cu.Name AS CustomerName
       FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       JOIN Customer cu ON cu.CustomerID = m.CustomerID
       WHERE COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress')${scope}
       ORDER BY m.ServiceDate LIMIT 6`,
    )
    .all(...params);


  /* -------------------------------------------------------------------------
   * Chart data for the dashboard. Each chart is a list of { label, value }.
   * ---------------------------------------------------------------------- */
  const branchFilter = branchId ? 'WHERE b.BranchID = ?' : '';

  const salesByBranch = db
    .prepare(
      `SELECT b.Name AS label, COUNT(s.SaleID) AS value
       FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN LiveSale s ON s.CarID = c.CarID
       ${branchFilter}
       GROUP BY b.BranchID ORDER BY value DESC`,
    )
    .all(...params);

  /* A month bucket is a Cairo month: the stored value is UTC, so a sale at
     00:30 on the 1st belongs to the new month, not the one before (idea 502). */
  const salesByMonth = time.monthWindows(6).map((window) => ({
    label: window.key,
    value: db
      .prepare(
        `SELECT COUNT(*) AS value
         FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
         WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
      )
      .get(window.start, window.end, ...params).value,
  }));

  const topModels = db
    .prepare(
      `SELECT c.Brand AS brand, c.Model AS model, COUNT(*) AS value
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE 1 = 1${scope}
       GROUP BY c.Brand, c.Model ORDER BY value DESC LIMIT 5`,
    )
    .all(...params)
    .map((row) => ({ label: `${row.brand} ${row.model}`, value: row.value }));

  const maintByBranch = db
    .prepare(
      `SELECT b.Name AS label, COALESCE(SUM(m.Cost), 0) AS value
       FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN Maintenance m ON m.CarID = c.CarID
       ${branchFilter}
       GROUP BY b.BranchID ORDER BY value DESC`,
    )
    .all(...params);

  const maintByMonth = time.monthWindows(6).map((window) => ({
    label: window.key,
    value: db
      .prepare(
        `SELECT COALESCE(SUM(m.Cost), 0) AS value
         FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
         WHERE m.ServiceDate >= ? AND m.ServiceDate < ?${scope}`,
      )
      .get(window.start, window.end, ...params).value,
  }));

  /* A month is a short label in a column of its own; a branch name is not, and a
     cut name cannot be translated, so those two charts turn on their side. */
  const chartOne = branchId
    ? { title: 'Sales by month', rows: salesByMonth, bars: charts.barChart }
    : { title: 'Sales by branch', rows: salesByBranch, bars: charts.hBarChart };
  const chartThree = branchId
    ? { title: 'Maintenance cost by month', rows: maintByMonth, bars: charts.barChart }
    : { title: 'Maintenance cost by branch', rows: maintByBranch, bars: charts.hBarChart };

  const driveRows = upcomingDrives.length
    ? upcomingDrives
        .map(
          (row) => `<tr>
            <td>${h(fmtWallDateTime(row.DriveDate))}</td>
            <td><strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">${h(row.BranchName)}</div></td>
            <td>${h(row.CustomerName)}</td>
            <td>${statusPill(row.Status)}</td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="4" class="muted">No test drives booked.</td></tr>`;

  const saleRows = recentSales.length
    ? recentSales
        .map(
          (row) => `<tr>
            <td>${h(fmtDateTime(row.SaleDate))}</td>
            <td><strong>${h(row.Brand)} ${h(row.Model)}</strong></td>
            <td>${h(row.CustomerName)}</td>
            <td>${h(row.EmployeeName)}</td>
            <td class="num">${money(row.Amount)}</td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="5" class="muted">No sales recorded yet.</td></tr>`;

  const jobRows = openJobs.length
    ? openJobs
        .map(
          (row) => `<tr>
            <td>${h(fmtWallDateTime(row.ServiceDate))}</td>
            <td><strong>${h(row.Brand)} ${h(row.Model)}</strong></td>
            <td>${h(row.CustomerName)}</td>
            <td>${statusPill(row.ServiceStatus)}</td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="4" class="muted">No open service jobs.</td></tr>`;

  /* 23: the three numbers a manager reads as one story - how many people asked,
     how many drove, how many bought - with the two conversion rates between
     them, so a weak step shows up instead of hiding in separate cards. */
  /* 23, corrected 23 Dec: the three steps count customers, not rows. They used
     to count a purchase request, a test drive and a sale from three tables and
     divide one by the other, which read "157% of enquiries" on the dashboard -
     a booking is not a subset of a request, and a buyer need not have asked or
     driven first. Every step is now a count of customers, and the two that
     follow the first are subsets of it, so no step can be larger than the one
     above it and no rate can pass 100%. A buyer who never drove is said out
     loud instead of being folded into a rate that hides him. */
  const countIn = (sql) => db.prepare(sql).get(...params).n;
  const askedSql = `SELECT r.CustomerID FROM PurchaseRequest r JOIN Car c ON c.CarID = r.CarID WHERE 1 = 1${scope}
    UNION SELECT t.CustomerID FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE 1 = 1${scope}
    UNION SELECT s.CustomerID FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE 1 = 1${scope}`;
  const reachedSql = (table, alias) =>
    `SELECT COUNT(DISTINCT ${alias}.CustomerID) AS n FROM ${table} ${alias} JOIN Car c ON c.CarID = ${alias}.CarID WHERE 1 = 1${scope}`;
  const funnel = {
    enquiries: db.prepare(`SELECT COUNT(*) AS n FROM (${askedSql})`).get(...params, ...params, ...params).n,
    drives: countIn(reachedSql('TestDrive', 't')),
    sales: countIn(reachedSql('LiveSale', 's')),
    boughtWithoutDrive: db
      .prepare(
        `SELECT COUNT(*) AS n FROM (
           SELECT s.CustomerID FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE 1 = 1${scope}
           EXCEPT
           SELECT t.CustomerID FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE 1 = 1${scope})`,
      )
      .get(...params, ...params).n,
  };
  const rate = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

  /* 302: a branch that has just opened has nothing to count yet, so the
     dashboard says so and offers the first step instead of six rows of zeros
     over three empty charts. */
  const totalCars = db
    .prepare(`SELECT COUNT(*) AS n FROM Car c WHERE c.DeletedAt IS NULL${scope}`)
    .get(...params).n;
  if (branchId && totalCars === 0) {
    const branch = db.prepare('SELECT Name, Location FROM Branch WHERE BranchID = ?').get(branchId);
    const emptyBody = `
  <section class="card empty-first">
    <p class="empty-kicker">فرع جديد</p>
    <h2>${h(branch ? branch.Name : 'الفرع ده')} لسه مفيش فيه عربيات</h2>
    <p class="muted">لوحة التحكم هتتملى أول ما أول عربية تدخل المخزون. ضيف عربية بإيدك، أو استورد شيت المخزون لو عندك واحد.</p>
    <div class="empty-actions">
      <a class="btn btn-primary" href="/staff/cars/new">${icon('plus')} ضيف أول عربية</a>
      <a class="btn btn-ghost" href="/staff/inventory">المخزون والتحويلات</a>
      <a class="btn btn-ghost" href="/staff/reports">التقارير</a>
    </div>
    <p class="muted small">مفيش حاجة بايظة: الفرع لسه جديد بس.</p>
  </section>`;
    return ctx.html(
      ui.staffLayout(ctx, {
        title: 'Dashboard',
        subtitle: 'A branch with no stock yet',
        body: emptyBody,
        active: '/staff',
      }),
    );
  }

  const notices = growth.notifications(db, branchId);
  /* 183: today's shift note sits at the top of the dashboard, so the person who
     opens the console sees what the last one left for them. */
  const todayNote = branchId
    ? db.prepare('SELECT * FROM ShiftNote WHERE BranchID = ? AND Day = ?').get(branchId, time.today())
    : null;
  const commission = ctx.user.role === 'employee' ? growth.commissionSummary(db, ctx.user.id) : null;
  /* 185: who is on duty. One open row per person, so the line answers "who is
     here now" without anybody having to keep a rota up to date by hand. An
     admin looking at every branch sees the branch name beside the person. */
  const onDuty = db
    .prepare(
      `SELECT d.*, e.Name AS StaffName, b.Name AS BranchName
         FROM ShiftDuty d
         JOIN Employee e ON e.EmployeeID = d.StaffID
         JOIN Branch b ON b.BranchID = d.BranchID
        WHERE d.EndedAt IS NULL${branchId ? ' AND d.BranchID = ?' : ''}
        ORDER BY d.StartedAt`,
    )
    .all(...params);
  const myDuty = onDuty.find((row) => row.StaffID === ctx.user.id);
  const dutyList = onDuty
    .map(
      (row) => `<li class="duty-person"><strong>${h(row.StaffName)}</strong>
        <span class="muted small">on duty since ${h(fmtTime(row.StartedAt))}</span>${
          branchId ? '' : ` <span class="muted small">${h(row.BranchName)}</span>`
        }</li>`,
    )
    .join('');

  /* 195: has anybody walked the floor lately? Each branch carries its own
     interval, so a busy showroom can be counted weekly and a quiet one monthly
     without a deploy. A branch that has never been counted says so: that is a
     different message from "overdue", and on day one it is the useful one. */
  const countDue = db
    .prepare(
      `SELECT b.BranchID, b.Name, b.CountEveryDays,
              (SELECT MAX(c.CountedAt) FROM StockCount c WHERE c.BranchID = b.BranchID) AS LastCount
         FROM Branch b WHERE b.ClosedAt IS NULL${branchId ? ' AND b.BranchID = ?' : ''}
        ORDER BY b.Name`,
    )
    .all(...params)
    .map((row) => {
      const last = row.LastCount ? time.asDate(row.LastCount) : null;
      const days = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
      const every = Number(row.CountEveryDays) > 0 ? Number(row.CountEveryDays) : 7;
      return { ...row, days, every, due: days === null || days >= every };
    })
    .filter((row) => row.due);
  const countNote = countDue.length
    ? `<section class="card count-due">
    <div class="card-head"><h2>The stock count is due</h2><span class="muted small">${countDue.length} to count</span></div>
    <ul class="count-history">
      ${countDue
        .map(
          (row) => `<li><strong>${h(row.Name)}</strong>
        <span class="muted small">${
          row.days === null ? 'This branch has never been counted.' : `${row.days} days since the last count`
        }</span>
        <a class="btn btn-ghost btn-sm" href="/staff/inventory/count?branch=${row.BranchID}">Count it</a></li>`,
        )
        .join('')}
    </ul>
  </section>`
    : '';

  const body = `
  <section class="card duty-card">
    <div class="card-head"><h2>On duty now</h2>
      <form method="post" action="/staff/duty" class="inline">${csrfField(ctx)}<button class="btn ${myDuty ? 'btn-ghost' : 'btn-primary'} btn-sm" type="submit">${myDuty ? 'End my shift' : 'I am on duty'}</button></form>
    </div>
    ${
      onDuty.length
        ? `<ul class="duty-list">${dutyList}</ul>`
        : '<p class="muted">Nobody is on duty right now. The button above puts your name here.</p>'
    }
  </section>
  ${
    todayNote
      ? `<section class="card"><div class="card-head"><h2>Today's shift note</h2><span class="muted small">Left for you</span></div>
           <p>${h(todayNote.Note)}</p>
           <p class="muted small"><a href="/staff/shift-note">Edit today's note</a></p></section>`
      : `<section class="card"><div class="card-head"><h2>Today's shift note</h2><span class="muted small">Nothing written yet</span></div>
           <p class="muted small">Nothing for today. <a href="/staff/shift-note">Write the note the next shift should see</a>.</p></section>`
  }
  ${countNote}
  <section class="card briefing">
    <div class="card-head"><h2>Today so far</h2><span class="muted small">${h(fmtWallDate(todayKey))}</span></div>
    <ul class="briefing-list">
      <li><strong>${briefing.soldToday}</strong><span>Cars sold today<em>${briefing.soldYesterday} sold yesterday</em></span></li>
      <li><strong>${briefing.requestsToday}</strong><span>Purchase requests today<em>asked about a car since midnight</em></span></li>
      <li><strong>${briefing.drivesToday}</strong><span>Test drives booked today<em>on the desk's calendar</em></span></li>
      <li><strong>${briefing.jobsToday}</strong><span>Service jobs on today's sheet<em>cars in the workshop today</em></span></li>
      <li><strong>${briefing.waiting}</strong><span>Waiting on the desk<em>requests and drives to confirm</em></span></li>
    </ul>
    <p class="muted small">Each number counts one Cairo day, midnight to midnight, for the branch you are in.</p>
  </section>

  <div class="stat-row">
    <div class="stat"><span class="stat-label">Available</span><strong>${countCars('Available')}</strong><span class="muted small">cars in stock</span></div>
    <div class="stat"><span class="stat-label">Reserved</span><strong>${countCars('Reserved')}</strong><span class="muted small">held for a customer</span></div>
    <div class="stat"><span class="stat-label">In maintenance</span><strong>${countCars('In Maintenance')}</strong><span class="muted small">in the workshop</span></div>
    <div class="stat"><span class="stat-label">Sold this month</span><strong>${salesThisMonth.n}</strong><span class="muted small">${money(salesThisMonth.total)}</span></div>
    <div class="stat"><span class="stat-label">Purchase requests</span><strong>${pendingRequests}</strong><span class="muted small">waiting for confirmation</span></div>
    <div class="stat"><span class="stat-label">Test drives to confirm</span><strong>${pendingDrives}</strong><span class="muted small">waiting for a slot</span></div>
  </div>

  <section class="card">
    <div class="card-head"><h2>Sales funnel</h2></div>
    <ol class="funnel">
      <li class="funnel-step"><span class="funnel-count">${funnel.enquiries}</span><span class="funnel-label">Asked about a car</span></li>
      <li class="funnel-step"><span class="funnel-count">${funnel.drives}</span><span class="funnel-label">Booked a test drive <em>${rate(funnel.drives, funnel.enquiries)} of the people who asked</em></span></li>
      <li class="funnel-step"><span class="funnel-count">${funnel.sales}</span><span class="funnel-label">Bought <em>${rate(funnel.sales, funnel.enquiries)} of the people who asked</em></span></li>
    </ol>
    <p class="muted small">Each step counts customers, not bookings, so no step can be bigger than the one above it.${funnel.boughtWithoutDrive ? ` ${funnel.boughtWithoutDrive} bought without a test drive.` : ''}</p>
  </section>

  ${(() => {
    /* 29: how much stock sits in each branch, so the dashboard answers the
       question a branch manager asks first. */
    const rows = db
      .prepare(
        `SELECT b.Name AS Branch,
                SUM(CASE WHEN c.Status = 'Available' THEN 1 ELSE 0 END) AS Available,
                SUM(CASE WHEN c.Status = 'Reserved' THEN 1 ELSE 0 END) AS Reserved,
                SUM(CASE WHEN c.Status = 'In Maintenance' THEN 1 ELSE 0 END) AS Workshop,
                COUNT(*) AS Total
         FROM Branch b LEFT JOIN Car c ON c.BranchID = b.BranchID
         ${branchId ? 'WHERE b.BranchID = ?' : ''}
         GROUP BY b.BranchID, b.Name ORDER BY b.Name`,
      )
      .all(...(branchId ? [branchId] : []));
    if (!rows.length) return '';
    return `<section class="card">
    <div class="card-head"><h2>Stock by branch</h2></div>
    <div class="table-wrap">
    <table class="data">
      <thead><tr><th>Branch</th><th>Available</th><th>Reserved</th><th>Workshop</th><th>Total</th></tr></thead>
      <tbody>
        ${rows
          .map(
            (row) => `<tr>
          <td data-label="Branch">${h(row.Branch)}</td>
          <td data-label="Available" class="num">${Number(row.Available || 0).toLocaleString('en-US')}</td>
          <td data-label="Reserved" class="num">${Number(row.Reserved || 0).toLocaleString('en-US')}</td>
          <td data-label="Workshop" class="num">${Number(row.Workshop || 0).toLocaleString('en-US')}</td>
          <td data-label="Total" class="num">${Number(row.Total || 0).toLocaleString('en-US')}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    </div>
  </section>`;
  })()}

  ${notices.length ? `<section class="card">
    <div class="card-head"><h2>Needs attention</h2></div>
    <ul class="notice-list">
      ${notices.map((notice) => `<li><a class="notice notice-${notice.tone}" href="${h(notice.href)}">${h(notice.text)}</a></li>`).join('')}
    </ul>
  </section>` : ''}

  ${commission ? `<section class="card">
    <div class="card-head"><h2>Your month</h2></div>
    <div class="stat-row">
      <div class="stat"><span class="stat-label">Sales this month</span><strong>${commission.sales}</strong><span class="muted small">${money(commission.total)} in total</span></div>
      <div class="stat"><span class="stat-label">Commission so far</span><strong>${money(commission.commission)}</strong><span class="muted small">${(growth.COMMISSION_RATE * 100).toFixed(1)}% of what you sold</span></div>
    </div>
  </section>` : ''}

  <div class="chart-row">
    ${charts.chartCard(chartOne.title, chartOne.bars(chartOne.rows, { format: charts.fullNumber }))}
    ${charts.chartCard('Top models', charts.donutChart(topModels), { note: 'Share of the cars sold, by model.' })}
    ${charts.chartCard(
      chartThree.title,
      chartThree.bars(chartThree.rows, { format: charts.fullNumber }),
    )}
  </div>

  <div class="grid-2">
    <section class="card">
      <div class="card-head"><h2>Upcoming test drives</h2><a class="link" href="/staff/test-drives">Open</a></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>When</th><th>Car</th><th>Customer</th><th>Status</th></tr></thead><tbody>${driveRows}</tbody></table></div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Open service jobs</h2><a class="link" href="/staff/maintenance">Open</a></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>When</th><th>Car</th><th>Customer</th><th>Status</th></tr></thead><tbody>${jobRows}</tbody></table></div>
    </section>
  </div>

  <section class="card">
    <div class="card-head"><h2>Recent sales</h2><a class="link" href="/staff/sales">Open</a></div>
    <div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Car</th><th>Customer</th><th>Sold by</th><th class="num">Amount</th></tr></thead><tbody>${saleRows}</tbody></table></div>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Dashboard',
      subtitle: branchId ? 'Your branch at a glance' : 'All branches at a glance',
      body,
      active: '/staff',
      actions: `<a class="btn btn-primary" href="/staff/sales/new">${icon('plus')} Record a sale</a>
                <a class="btn btn-ghost" href="/staff/cars/new">Add a car</a>`,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * Cars
 * ------------------------------------------------------------------------- */

/**
 * 98: "Reserved" alone does not tell the desk who for, and a car can be held by
 * three different records. The name and the reason come from reservedFor(), so
 * the console shows the person the car is actually held for. The public car page
 * still says only that the car is held.
 */
function reservedNote(db, car, cls = 'muted small') {
  if (!car || car.Status !== 'Reserved') return '';
  const who = reservedFor(db, car.CarID);
  // A car can say Reserved with nothing behind it - a status left over from a
  // cancelled request or a stale row - so the console says the record is missing
  // rather than leaving a blank line that looks like it failed to look. Every
  // reserved car in the demo data does have a record (checked against the live
  // staff list: 3 purchase requests, 2 confirmed test drives), so this is a
  // guard, not a description of today's data.
  if (!who) return `<div class="${cls}"><span>no hold or request on file</span></div>`;
  const detail =
    who.kind === 'hold'
      ? `<span>on hold until</span> <strong>${h(fmtDateTime(who.until))}</strong>`
      : who.kind === 'request'
        ? '<span>asked to buy it</span>'
        : `<span>test drive on</span> <strong>${h(fmtDateTime(who.until))}</strong>`;
  return `<div class="${cls}"><span>Reserved for</span> <strong>${h(who.name)}</strong> ${detail}</div>`;
}

/** How many cars one page of the staff list carries. */
const STOCK_PER_PAGE = 50;

function carList(ctx) {
  const db = ctx.db;
  releaseExpiredHolds(db);
  // 113: the same query answers the list and the CSV download, so the file can
  // never disagree with the screen.
  const { sql, countSql, params, status, search, branchId } = stockQuery(ctx);
  /* 251: the list prints a page, not the whole stock. With six thousand cars the
     old page was 8 MB of HTML built in 683 ms, which is slow by weight rather
     than by query. The total is counted with the same filters, so the number
     above the table is the whole stock and the table below it is a window into
     it: the list never looks shorter than it is. The CSV download still takes
     every matching car. */
  const total = db.prepare(countSql).get(...params).n;
  const pages = Math.max(1, Math.ceil(total / STOCK_PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(ctx.query.page, 10) || 1));
  const cars = db.prepare(`${sql} LIMIT ? OFFSET ?`).all(...params, STOCK_PER_PAGE, (page - 1) * STOCK_PER_PAGE);
  photos.attachPhotos(db, cars);

  /* 464: how many times a customer has opened each of these cars. One query for
     the page rather than one per row, and only for the cars on this page, so the
     list costs the same whether the stock is fifty cars or six thousand. */
  const viewCounts = new Map();
  if (cars.length) {
    const marks = cars.map(() => '?').join(',');
    const counted = db
      .prepare(`SELECT CarID, COUNT(*) AS n FROM CarView WHERE CarID IN (${marks}) GROUP BY CarID`)
      .all(...cars.map((car) => car.CarID));
    for (const row of counted) viewCounts.set(Number(row.CarID), Number(row.n));
  }

  /* 513: how many people are waiting for this model. The waiting list is on the
     car's own page (511), but the desk decides what to order from this list, so
     the count belongs here too - one query for the whole page, not one per row. */
  const waitingByModel = new Map(
    db
      .prepare("SELECT Brand, Model, COUNT(*) AS n FROM StockAlert WHERE Status = 'Waiting' AND Brand IS NOT NULL AND Model IS NOT NULL GROUP BY Brand, Model")
      .all()
      .map((row) => [`${String(row.Brand).toLowerCase()}|${String(row.Model).toLowerCase()}`, row.n]),
  );

  const rows = cars.length
    ? cars
        .map(
          (car) => `<tr>
            <td class="pick-cell"><input type="checkbox" name="ids" value="${car.CarID}" aria-label="Pick ${h(car.Brand)} ${h(car.Model)}" data-bulk-pick></td>
            <td class="thumb-cell">${carArt(car, 'thumb')}</td>
            <td><strong>${h(car.Brand)} ${h(car.Model)}</strong>${car.Featured ? ' <span class="pill pill-featured">Featured</span>' : ''}${
              waitingByModel.get(`${String(car.Brand).toLowerCase()}|${String(car.Model).toLowerCase()}`)
                ? ` <span class="pill pill-pending">${waitingByModel.get(`${String(car.Brand).toLowerCase()}|${String(car.Model).toLowerCase()}`)} waiting</span>`
                : ''
            }<div class="muted small">${ui.stockNo(car.CarID)}</div></td>
            <td>${h(car.Year)}</td>
            <td class="num">${money(car.Price)}</td>
            <td>${statusPill(car.Status)}${reservedNote(db, car)}</td>
            <td>${h(car.BranchName)}</td>
            <td class="num">${viewCounts.get(Number(car.CarID)) || 0}</td>
            <td class="row-actions">
              <a class="btn btn-ghost btn-sm" href="/staff/cars/${car.CarID}/edit">Edit</a>
              <a class="btn btn-ghost btn-sm" href="/staff/cars/${car.CarID}/service-book">Service book</a>
              <form method="post" action="/staff/cars/${car.CarID}/feature" class="inline">
                ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">${car.Featured ? 'Unfeature' : 'Feature'}</button>
              </form>
              <form method="post" action="/staff/cars/${car.CarID}/delete" class="inline" data-confirm="Delete this car?">
                ${csrfField(ctx)}<button class="btn btn-danger btn-sm" type="submit">Delete</button>
              </form>
            </td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="9" class="muted">No cars match. <a class="link" href="/staff/cars">Clear the filters</a>.</td></tr>`;

  // 111: the bulk form offers the branches this person may move cars to.
  const branchChoices = branchId ? branches(db).filter((branch) => branch.BranchID === branchId) : branches(db);

  const body = `
  <form class="toolbar" method="get" action="/staff/cars">
    <input class="input" type="search" name="q" value="${h(search)}" aria-label="Brand, model or plate" placeholder="Brand, model or plate">
    <select class="input" name="status" aria-label="Status">
      <option value="">All statuses</option>
      ${CAR_STATUSES.map((value) => `<option value="${h(value)}"${status === value ? ' selected' : ''}>${h(value)}</option>`).join('')}
    </select>
    <button class="btn btn-ghost" type="submit">Filter</button>
    <a class="btn btn-ghost" href="/staff/cars/export.csv${(() => {
      const query = new URLSearchParams();
      if (search) query.set('q', search);
      if (status) query.set('status', status);
      const text = query.toString();
      return text ? `?${text}` : '';
    })()}">Download these cars (CSV)</a>
    <a class="btn btn-ghost" href="/staff/cars/featured">Order the featured cars</a>
    <span class="toolbar-count">${total.toLocaleString('en-US')} ${total === 1 ? 'car' : 'cars'}</span>
  </form>
  <form method="post" action="/staff/cars/bulk" class="card bulk-card" id="bulk-form">
    ${csrfField(ctx)}
    <h2 class="form-title">Bulk edit</h2>
    <p class="muted small">Tick the cars above, then change their price, their branch, or both. Ticks stay on the page you ticked them on. <strong id="bulk-count">Nothing picked yet</strong></p>
    <div class="bulk-grid">
      ${ui.selectField({
        label: 'Price',
        name: 'priceMode',
        value: 'none',
        options: [
          { value: 'none', label: 'Leave prices alone' },
          { value: 'set', label: 'Set to' },
          { value: 'percent', label: 'Change by %' },
        ],
      })}
      ${ui.textField({ label: 'Amount', name: 'priceValue', value: '', placeholder: '900000', attrs: 'inputmode="decimal" autocomplete="off" dir="ltr"' })}
      ${ui.selectField({
        label: 'Branch',
        name: 'branchId',
        value: '',
        options: [{ value: '', label: 'Leave branches alone' }, ...branchChoices.map((branch) => ({ value: branch.BranchID, label: branch.Name }))],
      })}
    </div>
    <p class="muted small">For a price, type the number. For a percentage, type it with a minus sign for a cut: -10 takes ten percent off.</p>
    <div class="form-actions">
      <button class="btn btn-primary" type="submit">Apply to the ticked cars</button>
    </div>
  </form>
  <div class="card">
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th class="pick-cell"><input type="checkbox" aria-label="Pick every car on this page" data-bulk-all></th><th>Car</th><th>Year</th><th class="num">Price</th><th>Status</th><th>Branch</th><th class="num">Views</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    ${ui.pagination(ctx, { page, pages, total, unit: 'car' })}
    <p class="muted small">Views counts the times a customer opened this car's page, recorded on the server. Staff previews are not counted, so a car nobody has opened reads 0.</p>
  </div>
  <script>
    (function () {
      var form = document.getElementById('bulk-form');
      var count = document.getElementById('bulk-count');
      if (!form || !count) return;
      var picks = document.querySelectorAll('[data-bulk-pick]');
      var all = document.querySelector('[data-bulk-all]');
      function paint() {
        var n = document.querySelectorAll('[data-bulk-pick]:checked').length;
        count.textContent = n === 0 ? (document.documentElement.lang === 'ar' ? 'مفيش عربيات مختارة' : 'Nothing picked yet')
          : n === 1 ? (document.documentElement.lang === 'ar' ? 'عربية واحدة مختارة' : '1 car picked')
          : (n + (document.documentElement.lang === 'ar' ? ' عربيات مختارة' : ' cars picked'));
      }
      picks.forEach(function (box) { box.addEventListener('change', paint); });
      if (all) all.addEventListener('change', function () { picks.forEach(function (box) { box.checked = all.checked; }); paint(); });
      paint();
      /* The ticked rows live in the table, the form that sends them is below it:
         a hidden copy of the ids goes into the form on submit. */
      form.addEventListener('submit', function () {
        var checked = document.querySelectorAll('[data-bulk-pick]:checked');
        form.querySelectorAll('input[data-bulk-ids]').forEach(function (old) { old.remove(); });
        checked.forEach(function (box) {
          var field = document.createElement('input');
          field.type = 'hidden';
          field.name = 'ids';
          field.value = box.value;
          field.setAttribute('data-bulk-ids', '');
          form.appendChild(field);
        });
      });
    })();
  </script>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Cars',
      subtitle: 'Stock of your showroom',
      body,
      active: '/staff/cars',
      actions: `<a class="btn btn-ghost" href="/staff/cars/import">Import a CSV</a><a class="btn btn-ghost" href="/staff/cars/deleted">Deleted cars</a>${ui.printButton()}<a class="btn btn-primary" href="/staff/cars/new">${icon('plus')} Add a car</a>`,
    }),
  );
}

/**
 * Photos of one car inside the staff car form: the current photos with a
 * "make main" / "remove" button, and an upload field for a new one.
 */
function photoManager(ctx, car) {
  const db = ctx.db;
  const list = photos.photosForCar(db, car.CarID);
  const tiles = list.length
    ? list
        .map(
          (photo, index) => `<figure class="photo-tile" draggable="true" data-photo-id="${photo.PhotoID}">
            <img src="${h(photo.Url)}" alt="${h(photo.Caption || `${car.Brand} ${car.Model}`)}">
            <figcaption>
              <span class="muted small">${h(photo.Caption || 'Photo')}</span>
              ${photo.IsPrimary ? '<span class="pill pill-available">Main photo</span>' : ''}
            </figcaption>
            <div class="photo-actions">
              ${index === 0
                ? ''
                : `<form method="post" action="/staff/cars/${car.CarID}/photos/${photo.PhotoID}/move" class="inline">
                     ${csrfField(ctx)}<input type="hidden" name="direction" value="up"><button class="btn btn-ghost btn-sm" type="submit" aria-label="Move this photo earlier">Earlier</button>
                   </form>`}
              ${index === list.length - 1
                ? ''
                : `<form method="post" action="/staff/cars/${car.CarID}/photos/${photo.PhotoID}/move" class="inline">
                     ${csrfField(ctx)}<input type="hidden" name="direction" value="down"><button class="btn btn-ghost btn-sm" type="submit" aria-label="Move this photo later">Later</button>
                   </form>`}
              ${
                photo.IsPrimary
                  ? ''
                  : `<form method="post" action="/staff/cars/${car.CarID}/photos/${photo.PhotoID}/primary" class="inline">
                       ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Make main</button>
                     </form>`
              }
              <form method="post" action="/staff/cars/${car.CarID}/photos/${photo.PhotoID}/delete" class="inline" data-confirm="Remove this photo?">
                ${csrfField(ctx)}<button class="btn btn-danger btn-sm" type="submit">Remove</button>
              </form>
            </div>
          </figure>`,
        )
        .join('')
    : '<p class="muted">No photos yet, so the car uses the showroom artwork. Upload one below.</p>';

  return `
  <section class="card form-card photo-manager">
    <h2>Photos</h2>
    <p class="muted small">The main photo is the one customers see on the car cards and at the top of the car page. Drag a photo to change the order, or use Earlier and Later.</p>
    <form method="post" action="/staff/cars/${car.CarID}/photos/order" class="photo-order-form" id="photo-order-form">
      ${csrfField(ctx)}
      <input type="hidden" name="order" value="${list.map((photo) => photo.PhotoID).join(',')}">
    </form>
    <div class="photo-grid">${tiles}</div>
    <form method="post" action="/staff/cars/${car.CarID}/photos" enctype="multipart/form-data" class="photo-upload">
      ${csrfField(ctx)}
      <div class="field-row">
        <label class="field">
          <span class="field-label">Add a photo</span>
          <input class="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" required>
          <span class="field-hint">JPG, PNG or WebP, up to 6 MB.</span>
        </label>
        ${ui.textField({ label: 'Caption', name: 'caption', value: '', placeholder: 'Front three-quarter' })}
      </div>
      <button class="btn btn-primary" type="submit">Upload photo</button>
    </form>
  </section>`;
}

function carForm(ctx, car, errors = {}, values = {}) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  // The database columns are Brand, Model, ... while the form fields are lower
  // case, so map them explicitly; reading car[field] left every edit form blank.
  const current = car
    ? { brand: car.Brand, model: car.Model, year: car.Year, color: car.Color, price: car.Price, branchId: car.BranchID, vin: car.VIN || '', plate: car.Plate || '', plateCountry: car.PlateCountry || DEFAULT_COUNTRY, mileage: car.Mileage === null || car.Mileage === undefined ? '' : car.Mileage }
    : {};
  const value = (field, fallback) => (values[field] !== undefined ? values[field] : current[field] !== undefined ? current[field] : fallback);
  const branchChoices = branchId ? branches(db).filter((branch) => branch.BranchID === branchId) : branches(db);
  const branchValue = value('branchId', branchId || (branchChoices[0] && branchChoices[0].BranchID) || '');

  const body = `
  <form method="post" action="${car ? `/staff/cars/${car.CarID}` : '/staff/cars'}" class="card form-card">
    ${csrfField(ctx)}
    <div class="form-grid">
      ${ui.textField({ label: 'Brand', name: 'brand', value: value('brand', ''), placeholder: 'Toyota', error: errors.brand })}
      ${ui.textField({ label: 'Model', name: 'model', value: value('model', ''), placeholder: 'Corolla', error: errors.model })}
      ${ui.textField({ label: 'Year', name: 'year', type: 'number', value: value('year', ''), attrs: 'min="1950" max="2100"', error: errors.year })}
      ${ui.textField({ label: 'Colour', name: 'color', value: value('color', ''), placeholder: 'Pearl White', error: errors.color })}
      ${ui.textField({ label: 'Price (EGP)', name: 'price', value: value('price', ''), placeholder: '1150000', error: errors.price })}
      ${ui.textField({ label: 'Mileage (km, optional)', name: 'mileage', type: 'number', value: value('mileage', ''), placeholder: '0', attrs: 'min="0" max="900000" step="1000" dir="ltr"', error: errors.mileage })}
      ${ui.textField({ label: 'Plate', name: 'plate', value: value('plate', ''), placeholder: 'أ ب ج 1234', attrs: 'maxlength="20" autocomplete="off" spellcheck="false"', error: errors.plate })}
      ${ui.selectField({
        label: 'Plate country',
        name: 'plateCountry',
        value: value('plateCountry', DEFAULT_COUNTRY),
        options: plateCountries(),
        error: errors.plateCountry,
        hint: 'The country whose plate shape the number above is checked against.',
      })}
      ${ui.textField({ label: 'VIN (optional)', name: 'vin', value: value('vin', ''), placeholder: '1HGBH41JXMN109186', attrs: 'maxlength="17" autocomplete="off" spellcheck="false"', error: errors.vin })}
      ${ui.selectField({
        label: 'Branch',
        name: 'branchId',
        value: branchValue,
        options: branchChoices.map((branch) => ({ value: branch.BranchID, label: branch.Name })),
        error: errors.branchId,
      })}
    </div>
    <p class="field-hint">Status is not edited by hand: it follows the car's sales, test drives and service jobs.</p>
    ${reservedNote(db, car, 'field-hint reserved-note')}
    <div class="form-actions">
      <button class="btn btn-primary" type="submit">${car ? 'Save changes' : 'Add car'}</button>
      <a class="btn btn-ghost" href="/staff/cars">Cancel</a>
    </div>
  </form>
  ${car ? waitersCard(ctx, car) : ''}
  ${car ? priceWatchCard(ctx, car) : ''}
  ${car ? copyCarCard(ctx, car) : ''}
  ${car ? backFromServiceNote(ctx.db, car) : ''}
  ${car ? ownerHistoryCard(ctx, car) : ''}
  ${car ? photoManager(ctx, car) : ''}`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: car ? `Edit ${car.Brand} ${car.Model}` : 'Add a car',
      subtitle: car ? `Status: ${car.Status}` : 'New stock for the showroom',
      body,
      active: '/staff/cars',
    }),
  );
}

/* 511: who is waiting for this car.
 *
 * A customer can ask to be told when a model arrives (the stock alerts on the
 * notify-me page), and until now nobody ever told them: the wait was collected
 * and never acted on. This card finds the waits that match this car - same make
 * and model, the body type if the alert named one, the branch if the alert named
 * one, and an alert that named nothing matches anything - and one button marks
 * them all told, with the count on the activity log.
 */
function waitingFor(db, car) {
  const spec = db.prepare('SELECT BodyType FROM CarSpec WHERE CarID = ?').get(car.CarID);
  const bodyType = spec && spec.BodyType ? spec.BodyType : null;
  return db
    .prepare(
      `SELECT s.AlertID, s.Name, s.Phone, s.CreatedAt, b.Name AS BranchName
       FROM StockAlert s LEFT JOIN Branch b ON b.BranchID = s.BranchID
       WHERE s.Status = 'Waiting'
         AND (s.Brand IS NULL OR s.Brand = '' OR s.Brand = ? COLLATE NOCASE)
         AND (s.Model IS NULL OR s.Model = '' OR s.Model = ? COLLATE NOCASE)
         AND (s.BodyType IS NULL OR s.BodyType = '' OR s.BodyType = ?)
         AND (s.BranchID IS NULL OR s.BranchID = ?)
       ORDER BY s.AlertID`,
    )
    .all(car.Brand, car.Model, bodyType, car.BranchID);
}

function waitersCard(ctx, car) {
  const waiters = waitingFor(ctx.db, car);
  if (!waiters.length) return '';
  return `
  <section class="card waiters">
    <div class="card-head"><h2>Waiting for this model</h2><span class="muted small">${waiters.length}</span></div>
    <p class="muted small">These customers asked to be told when a ${h(car.Brand)} ${h(car.Model)} arrives. Marking them told moves each one out of the waiting list; it does not send anything by itself.</p>
    <ul class="waiter-list">
      ${waiters
        .map(
          (w) =>
            `<li><strong>${h(w.Name)}</strong> ${ui.phoneText(w.Phone)} <span class="muted small">${h(fmtWallDate(w.CreatedAt))}${w.BranchName ? ` · ${h(w.BranchName)}` : ''}</span></li>`,
        )
        .join('')}
    </ul>
    <form method="post" action="/staff/cars/${car.CarID}/notify-waiters" class="inline">
      ${csrfField(ctx)}
      <button class="btn btn-primary btn-sm" type="submit">Mark them told</button>
    </form>
  </section>`;
}

/* 512: who is watching this car's price.
 *
 * The price alert is the same shape as the stock alert - a customer asks, the
 * wait is collected, and nothing on the car ever says who is waiting. The card
 * lists the watchers with the price each one named, says how many of those the
 * price on this car already meets, and one button marks them told when the desk
 * has changed it.
 */
function priceWatchers(db, car) {
  return db
    .prepare(
      `SELECT PriceAlertID, Phone, TargetPrice, CreatedAt
       FROM PriceAlert WHERE CarID = ? AND Status = 'Watching'
       ORDER BY PriceAlertID`,
    )
    .all(car.CarID);
}

function priceWatchCard(ctx, car) {
  const watchers = priceWatchers(ctx.db, car);
  if (!watchers.length) return '';
  const met = watchers.filter((w) => w.TargetPrice !== null && Number(car.Price) <= Number(w.TargetPrice)).length;
  return `
  <section class="card watchers">
    <div class="card-head"><h2>Watching this car's price</h2><span class="muted small">${watchers.length}</span></div>
    <p class="muted small">These customers asked to hear when the price drops. Marking them told moves each one out of the watching list; it does not send anything by itself.</p>
    ${met ? `<p class="muted small due-note">${met} of their targets are met at the price here.</p>` : ''}
    <ul class="waiter-list">
      ${watchers
        .map(
          (w) =>
            `<li>${ui.phoneText(w.Phone)} <span class="muted small">${w.TargetPrice === null ? 'no target given' : money(w.TargetPrice)} · ${h(fmtWallDate(w.CreatedAt))}</span></li>`,
        )
        .join('')}
    </ul>
    <form method="post" action="/staff/cars/${car.CarID}/notify-watchers" class="inline">
      ${csrfField(ctx)}
      <button class="btn btn-primary btn-sm" type="submit">Mark them told</button>
    </form>
  </section>`;
}

/**
 * 512: the button behind the price card. Each watcher of this car becomes
 * Notified with the moment it happened, and one line says how many.
 */
function notifyWatchers(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  const watchers = priceWatchers(db, car);
  if (!watchers.length) {
    ctx.flash('error', 'Nobody is watching this car.');
    return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
  }
  const mark = db.prepare("UPDATE PriceAlert SET Status = 'Notified', NotifiedAt = ? WHERE PriceAlertID = ?");
  const stamp = nowString();
  for (const watcher of watchers) mark.run(stamp, watcher.PriceAlertID);
  logUserActivity(db, ctx.user, 'Price watchers notified', `${watchers.length} watching car #${car.CarID} marked as told`);
  ctx.flash('success', 'The customers watching this car were marked as told.');
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

/**
 * 511: the button behind the card. Every matching wait becomes Notified, and one
 * line says how many, because the desk asked for it and the log is where a
 * "did anybody call them?" question gets answered.
 */
function notifyWaiters(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  const waiters = waitingFor(db, car);
  if (!waiters.length) {
    ctx.flash('error', 'Nobody is waiting for this model.');
    return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
  }
  const mark = db.prepare("UPDATE StockAlert SET Status = 'Notified' WHERE AlertID = ?");
  for (const waiter of waiters) mark.run(waiter.AlertID);
  logUserActivity(db, ctx.user, 'Stock alerts notified', `${waiters.length} waiting for ${car.Brand} ${car.Model} marked as told`);
  ctx.flash('success', 'The waiting customers were marked as told.');
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

/* 483: the copy button lives in its own form, not inside the edit form - a form
   inside a form is invalid, and a button that posts the half-typed edits to the
   copy route would copy what nobody saved. */
function copyCarCard(ctx, car) {
  return `
  <section class="card copy-car">
    <form method="post" action="/staff/cars/${car.CarID}/copy" class="inline">
      ${csrfField(ctx)}
      <button class="btn btn-ghost" type="submit">Copy this car</button>
    </form>
    <p class="muted small">Adds a second car with the same model, price, branch, specification and photos. The VIN and plate stay empty, because they belong to one car.</p>
  </section>`;
}

/* 225: a car that has just come back from the workshop says so, with the day and
   a link to the sheet, so the desk knows the work is fresh. */
function backFromServiceNote(db, car) {
  const back = backFromService(db, car.CarID);
  if (!back) return '';
  const when = fmtWallDate(back.since);
  return `<p class="due-note">${h(`Back from service on ${when}`)} <a href="/staff/maintenance/${back.jobId}/card">${h('Job card')}</a></p>`;
}

/* 224: who has owned this car, newest first. A car can pass through the showroom
   more than once - bought, traded back in, sold again - and the plate and the
   service book stay with the car, so the desk needs to see everyone it belonged to. */
function ownerHistory(db, carId) {
  return db
    .prepare(
      `SELECT s.SaleID, s.SaleDate, s.Amount, s.VoidedAt,
              cu.Name AS CustomerName, cu.Phone AS CustomerPhone, cu.Email AS CustomerEmail,
              e.Name AS EmployeeName
       FROM Sale s
       JOIN Customer cu ON cu.CustomerID = s.CustomerID
       LEFT JOIN Employee e ON e.EmployeeID = s.EmployeeID
       WHERE s.CarID = ?
       ORDER BY s.SaleDate DESC`,
    )
    .all(carId);
}

function ownerHistoryCard(ctx, car) {
  const rows = ownerHistory(ctx.db, car.CarID);
  const body = rows.length
    ? `<div class="table-wrap"><table class="data">
      <thead><tr><th>Owner</th><th>Phone</th><th>Bought</th><th>Sold by</th></tr></thead>
      <tbody>${rows
        .map(
          (row) => `<tr>
        <td>${h(row.CustomerName)}${row.VoidedAt ? ` <span class="pill">${h('Sale voided')}</span>` : ''}</td>
        <td dir="ltr">${h(row.CustomerPhone || '-')}</td>
        <td>${h(fmtWallDate(row.SaleDate))}</td>
        <td>${h(row.EmployeeName || '-')}</td>
      </tr>`,
        )
        .join('')}</tbody>
    </table></div>`
    : '<p class="muted small">This car has not been sold yet.</p>';
  return `<section class="card"><div class="card-head"><h2>Owners</h2></div>${body}</section>`;
}

function validateCar(ctx, { carId = null } = {}) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const branchId = scopeBranch(ctx);
  const brand = form.text('brand', 'Brand', { max: 60 });
  const model = form.text('model', 'Model', { max: 80 });
  const year = form.int('year', 'Year', { min: 1950, max: new Date().getFullYear() + 1 });
  const color = form.text('color', 'Colour', { max: 40 });
  const price = form.money('price', 'Price', { min: 1, max: 100000000 });
  const vin = form.vin('vin', 'VIN');
  // 120: optional, because a new car has no reading. A blank field clears it.
  const mileageRaw = String(ctx.body.mileage === undefined ? '' : ctx.body.mileage).trim();
  const mileage = mileageRaw === '' ? null : form.int('mileage', 'Mileage', { min: 0, max: 900000 });
  // Two cars cannot share a VIN. Saying which car already holds it turns a
  // refusal into something the person at the desk can act on.
  if (vin) {
    const clash = db
      .prepare('SELECT CarID, Brand, Model FROM Car WHERE VIN = ? AND CarID != ?')
      .get(vin, Number(carId) || 0);
    if (clash) {
      form.fail('vin', `That VIN is already on car #${clash.CarID}, a ${clash.Brand} ${clash.Model}.`);
    }
  }
  // 223: a plate is checked against its country's shape, not just for being there.
  const plateRaw = String(ctx.body.plate === undefined ? '' : ctx.body.plate).trim();
  // The country decides the shape, so it is read before the plate is judged and
  // anything this file does not describe falls back to the default rather than
  // silently skipping the check.
  const askedCountry = String(ctx.body.plateCountry === undefined ? '' : ctx.body.plateCountry).toUpperCase();
  const plateCountry = plateCountries().some((choice) => choice.value === askedCountry) ? askedCountry : DEFAULT_COUNTRY;
  let plate = null;
  if (plateRaw) {
    const checked = checkPlate(plateRaw, plateCountry);
    if (checked.ok) plate = checked.plate;
    else form.fail('plate', checked.reason);
  }
  /* 506: the shape check above says the number is a plate; this says it is not
     somebody else's. Two cars wearing one plate is the same physical car entered
     twice, or a digit typed wrong, and either way the stock list stops being
     trustworthy. The country is part of the key because the country is what the
     shape was judged against. A deleted car keeps its identifiers, exactly as the
     VIN rule beside this one treats them: the plate still exists in the world. */
  if (plate) {
    const clash = db
      .prepare('SELECT CarID, Brand, Model FROM Car WHERE Plate = ? AND PlateCountry = ? AND CarID != ?')
      .get(plate, plateCountry, Number(carId) || 0);
    if (clash) {
      form.fail('plate', `That plate is already on car #${clash.CarID}, a ${clash.Brand} ${clash.Model}.`);
    }
  }
  const chosenBranch = branchId || form.int('branchId', 'Branch', { min: 1 });
  if (chosenBranch && !db.prepare('SELECT BranchID FROM Branch WHERE BranchID = ?').get(chosenBranch)) {
    form.fail('branchId', 'Choose an existing branch.');
  }
  return { form, values: { brand, model, year, color, price, branchId: chosenBranch, vin, plate, plateCountry, mileage } };
}

/**
 * 112: a bulk upload of cars from a CSV, with a preview before it commits.
 *
 * The preview is the point. A file of fifty rows with one bad price is a
 * decision, not a surprise, and the person at the desk should see which rows
 * will be created and which will not before anything is written. Nothing is
 * saved until the preview is confirmed, and the confirm sends the same text back,
 * so what was previewed is what lands.
 */
const CSV_COLUMNS = ['brand', 'model', 'year', 'color', 'price', 'branch', 'vin'];

/** Split one CSV line, honouring quoted values with commas inside them. */
function csvCells(line) {
  const cells = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { value += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else value += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { cells.push(value); value = ''; }
    else value += ch;
  }
  cells.push(value);
  return cells.map((cell) => cell.trim());
}


/**
 * 113: the cars the list is showing, so a download is the same set of cars as
 * the screen - the same branch scope, the same status, the same search.
 */
function stockFilters(ctx) {
  const branchId = scopeBranch(ctx);
  const status = typeof ctx.query.status === 'string' ? ctx.query.status : '';
  const search = typeof ctx.query.q === 'string' ? ctx.query.q.slice(0, 60) : '';

  let where = 'c.DeletedAt IS NULL';
  const params = [];
  if (branchId) {
    where += ' AND c.BranchID = ?';
    params.push(branchId);
  }
  if (status) {
    where += ' AND c.Status = ?';
    params.push(status);
  }
  if (search) {
    // 222: a plate is read out loud and typed with spaces in whatever places the
    // reader puts them, so both sides are compared with their spaces removed.
    where += " AND (c.Brand LIKE ? OR c.Model LIKE ? OR REPLACE(COALESCE(c.Plate, ''), ' ', '') LIKE ?)";
    params.push(`%${search}%`, `%${search}%`, `%${search.replace(/\s+/g, '')}%`);
  }
  return { where, params, status, search, branchId };
}

/**
 * The stock list, and the count of it. Both come from one set of filters, so the
 * number above the table can never disagree with the rows below it, and the CSV
 * download takes the whole list rather than the page on screen.
 */
function stockQuery(ctx) {
  const { where, params, status, search, branchId } = stockFilters(ctx);
  return {
    sql: `SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE ${where} ORDER BY c.CarID DESC`,
    countSql: `SELECT COUNT(*) AS n FROM Car c WHERE ${where}`,
    params,
    status,
    search,
    branchId,
  };
}

/**
 * 113: the stock as a CSV the importer reads back. The first seven columns are
 * exactly the ones the import asks for, so a manager can download the stock,
 * change prices in a spreadsheet and bring the file back.
 */
function carListExport(ctx) {
  /* 188: the stock file is an export like any other. */
  if (!exportPolicy.mayExport(ctx.db, ctx.user)) return ctx.forbidden();
  const { sql, params, status, search } = stockQuery(ctx);
  const cars = ctx.db.prepare(sql).all(...params);

  const lines = [[...CSV_COLUMNS, 'status', 'stock number'].join(',')];
  for (const car of cars) {
    lines.push(
      [
        car.Brand,
        car.Model,
        car.Year,
        car.Color,
        car.Price,
        car.BranchName,
        car.VIN || '',
        car.Status,
        `AH-${String(car.CarID).padStart(4, '0')}`,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  // The BOM makes Excel open the file as UTF-8, so Arabic names survive.
  const body = Buffer.from('\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
  const what = [status || 'all statuses', search ? `search "${search}"` : ''].filter(Boolean).join(', ');
  logUserActivity(ctx.db, ctx.user, 'Stock exported', `${cars.length} car(s), ${what}`);
  exportPolicy.record(ctx.db, ctx.user, { reportKey: 'stock', reportName: 'Stock list', format: 'csv', rows: cars.length });
  return {
    kind: 'binary',
    status: 200,
    body,
    contentType: 'text/csv; charset=utf-8',
    headers: { 'Content-Disposition': `attachment; filename="autohub-stock-${time.today()}.csv"` },
  };
}

/**
 * Read the CSV into rows with a verdict each. No database writes happen here.
 */
function readCarCsv(db, text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  if (!lines.length) return { rows: [], error: 'The file is empty.' };

  const header = csvCells(lines[0]).map((cell) => cell.toLowerCase());
  const missing = ['brand', 'model', 'year', 'color', 'price', 'branch'].filter((name) => !header.includes(name));
  if (missing.length) {
    return { rows: [], error: `The first line has to name the columns. Missing: ${missing.join(', ')}.` };
  }

  const rows = [];
  /* 510: a VIN is one car. The check below already refused a VIN that is on a
     car in the showroom, but a file could carry the same VIN on two lines and
     both would be called ready - the second car would then claim the first
     car's identity. The file's own VINs are remembered here, so a repeat is
     refused at the line that repeats it. */
  const vinLines = new Map();
  for (let i = 1; i < lines.length; i += 1) {
    const cells = csvCells(lines[i]);
    const get = (name) => {
      const at = header.indexOf(name);
      return at === -1 ? '' : String(cells[at] || '').trim();
    };
    const row = {
      line: i + 1,
      brand: get('brand').slice(0, 60),
      model: get('model').slice(0, 80),
      year: get('year'),
      color: get('color').slice(0, 40),
      price: get('price').replace(/[^0-9.]/g, ''),
      branch: get('branch'),
      vin: get('vin').toUpperCase(),
      problems: [],
    };
    if (!row.brand) row.problems.push('no brand');
    if (!row.model) row.problems.push('no model');
    if (!row.color) row.problems.push('no colour');
    const year = Number(row.year);
    if (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 1) row.problems.push('year is not a year');
    const price = Number(row.price);
    if (!isFinite(price) || price <= 0 || price > 100000000) row.problems.push('price is not a price');
    const branch = db.prepare('SELECT BranchID FROM Branch WHERE Name = ? COLLATE NOCASE').get(row.branch);
    if (!branch) row.problems.push(`no branch called ${row.branch || '(blank)'}`);
    else row.branchId = Number(branch.BranchID);
    if (row.vin) {
      if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(row.vin)) {
        row.problems.push('VIN is not 17 letters and digits');
      } else if (vinLines.has(row.vin)) {
        row.problems.push(`VIN is on line ${vinLines.get(row.vin)} of this file`);
      } else {
        vinLines.set(row.vin, row.line);
        const holder = db.prepare('SELECT CarID, Brand, Model FROM Car WHERE VIN = ?').get(row.vin);
        if (holder) row.problems.push(`VIN is already on car #${holder.CarID}, a ${holder.Brand} ${holder.Model}`);
      }
    }
    row.year = year;
    row.price = price;
    rows.push(row);
  }
  return { rows, error: '' };
}

function carImportPage(ctx, { text = '', rows = [], error = '' } = {}) {
  const preview = rows.length
    ? `<div class="card">
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Line</th><th>Car</th><th>Year</th><th class="num">Price</th><th>Branch</th><th>VIN</th><th>Verdict</th></tr></thead>
        <tbody>${rows
          .map(
            (row) => `<tr>
          <td>${row.line}</td>
          <td>${h(row.brand)} ${h(row.model)}<div class="muted small">${h(row.color)}</div></td>
          <td>${h(String(row.year))}</td>
          <td class="num">${row.problems.length && !isFinite(row.price) ? h(row.price) : money(row.price)}</td>
          <td>${h(row.branch)}</td>
          <td dir="ltr">${h(row.vin || '-')}</td>
          <td>${row.problems.length ? `<span class="pill pill-sold">${row.problems.map((problem) => `<span>${h(problem)}</span>`).join(' · ')}</span>` : '<span class="pill pill-available">Ready</span>'}</td>
        </tr>`,
          )
          .join('')}</tbody>
      </table>
    </div>
    <p class="muted small">${rows.filter((row) => !row.problems.length).length} of ${rows.length} rows are ready. Nothing is saved until you confirm.</p>
    <form method="post" action="/staff/cars/import" class="form-actions">
      ${csrfField(ctx)}
      <input type="hidden" name="step" value="commit">
      <input type="hidden" name="csv" value="${h(text)}">
      <button class="btn btn-primary" type="submit">Add the ready rows</button>
      <a class="btn btn-ghost" href="/staff/cars/import">Start over</a>
    </form>
  </div>`
    : '';

  const body = `
  <form method="post" action="/staff/cars/import" class="card form-card" enctype="multipart/form-data">
    ${csrfField(ctx)}
    <input type="hidden" name="step" value="preview">
    <p class="muted"><span>One car per line, with a header line naming the columns:</span> <code>brand,model,year,color,price,branch,vin</code></p>
    <p class="muted small">The branch is the branch's name, and the VIN can be left empty.</p>
    ${error ? `<p class="form-error">${h(error)}</p>` : ''}
    <label class="field"><span class="field-label">The file</span><input class="input" type="file" name="csvfile" accept=".csv,text/csv"></label>
    <label class="field"><span class="field-label">or paste it here</span><textarea class="input" name="csv" rows="10" spellcheck="false" dir="ltr">${h(text)}</textarea></label>
    <div class="form-actions"><button class="btn btn-primary" type="submit">Preview the rows</button></div>
  </form>
  ${preview}`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Import cars from a CSV',
      subtitle: 'Preview first, then commit',
      body,
      active: '/staff/cars',
      actions: '<a class="btn btn-ghost" href="/staff/cars">Back to the cars</a>',
    }),
  );
}

function carImport(ctx) {
  const db = ctx.db;
  const step = String((ctx.body && ctx.body.step) || 'preview');
  const file = (ctx.files || []).find((entry) => entry.field === 'csvfile');
  let text = typeof ctx.body.csv === 'string' ? ctx.body.csv : '';
  if (file && file.data && file.data.length) text = file.data.toString('utf8');

  const { rows, error } = readCarCsv(db, text);
  if (error) return carImportPage(ctx, { text, error });
  if (!rows.length) return carImportPage(ctx, { text, error: 'There is a header but no rows under it.' });

  if (step !== 'commit') return carImportPage(ctx, { text, rows });

  const ready = rows.filter((row) => !row.problems.length);
  if (!ready.length) return carImportPage(ctx, { text, rows, error: 'None of the rows can be added as they are.' });

  const insert = db.prepare(
    "INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID, ArrivalDate, VIN) VALUES (?, ?, ?, ?, ?, 'Available', ?, ?, ?)",
  );
  let added = 0;
  for (const row of ready) {
    const result = insert.run(row.brand, row.model, row.year, row.color, row.price, row.branchId, time.today(), row.vin || null);
    refreshCarStatus(db, Number(result.lastInsertRowid));
    added += 1;
  }
  logUserActivity(db, ctx.user, 'Cars imported', `${added} car(s) from a CSV, ${rows.length - added} row(s) skipped`);
  ctx.flash(
    'success',
    `Added ${added} car${added === 1 ? '' : 's'}${rows.length - added ? `, and left ${rows.length - added} row${rows.length - added === 1 ? '' : 's'} out because of the problems the preview showed` : ''}.`,
  );
  return ctx.redirect('/staff/cars');
}

/**
 * 114: a manager pins a car to the top of the catalogue. The flag is
 * showroom-wide, but the permission is not: an employee can only feature a car
 * in their own branch, and findCarInScope already refuses anyone else's.
 */
function carFeature(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();

  const featured = car.Featured ? 0 : 1;
  // A car that is no longer featured has no place in the featured order.
  db.prepare('UPDATE Car SET Featured = ?, FeaturedRank = ? WHERE CarID = ?').run(featured, featured ? car.FeaturedRank : null, car.CarID);
  logUserActivity(
    db,
    ctx.user,
    featured ? 'Car featured' : 'Car unfeatured',
    `Car #${car.CarID}: ${car.Brand} ${car.Model}`,
  );
  ctx.flash('success', featured ? `${car.Brand} ${car.Model} is now featured at the top of the catalogue.` : `${car.Brand} ${car.Model} is no longer featured.`);
  return ctx.redirect('/staff/cars');
}

/**
 * 115: the order of the featured cars, in one place.
 *
 * The flag itself is showroom-wide, so an admin sees and orders every featured
 * car. An employee sees their own branch's, because that is all they may touch.
 * A blank number means "still featured, but after the numbered ones": a manager
 * who pins three cars should not have to number the other forty.
 */
function featuredCarsPage(ctx, { errors = {} } = {}) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  let sql = 'SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.Featured = 1 AND c.DeletedAt IS NULL';
  const params = [];
  if (branchId) {
    sql += ' AND c.BranchID = ?';
    params.push(branchId);
  }
  sql += ' ORDER BY COALESCE(c.FeaturedRank, 1000000) ASC, c.CarID DESC';
  const cars = db.prepare(sql).all(...params);

  const rows = cars.length
    ? cars
        .map(
          (car, index) => `<tr>
            <td class="num">${index + 1}</td>
            <td><strong>${h(car.Brand)} ${h(car.Model)}</strong><div class="muted small">${ui.stockNo(car.CarID)}</div></td>
            <td>${h(car.Year)}</td>
            <td>${h(car.BranchName)}</td>
            <td>
              <input class="input input-rank" type="text" inputmode="numeric" data-number dir="ltr"
                     name="pos_${car.CarID}" value="${car.FeaturedRank === null || car.FeaturedRank === undefined ? '' : h(car.FeaturedRank)}"
                     aria-label="Position of ${h(car.Brand)} ${h(car.Model)}">
            </td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="5" class="muted">No featured cars yet. Pick one from the stock list and feature it.</td></tr>`;

  const body = `
  <form method="post" action="/staff/cars/featured" class="card">
    ${csrfField(ctx)}
    <h2 class="form-title">The order of the featured cars</h2>
    <p class="muted small">A lower number comes first. Leave a car blank to keep it featured but after the numbered ones.</p>
    ${errors.order ? `<p class="field-error">${h(errors.order)}</p>` : ''}
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th class="num">#</th><th>Car</th><th>Year</th><th>Branch</th><th>Position</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">Save the order</button></div>
  </form>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Featured cars',
      subtitle: 'The cars that head the catalogue',
      body,
      active: '/staff/cars',
      actions: '<a class="btn btn-ghost" href="/staff/cars">Back to the cars</a>',
    }),
  );
}

function featuredCarsSave(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  let sql = 'SELECT CarID FROM Car WHERE Featured = 1 AND DeletedAt IS NULL';
  const params = [];
  if (branchId) {
    sql += ' AND BranchID = ?';
    params.push(branchId);
  }
  const cars = db.prepare(sql).all(...params);

  const wanted = [];
  for (const car of cars) {
    const raw = ctx.body[`pos_${car.CarID}`];
    const text = raw === undefined || raw === null ? '' : String(raw).trim();
    if (!text) {
      wanted.push({ carId: car.CarID, rank: null });
      continue;
    }
    const rank = Number(text);
    if (!Number.isInteger(rank) || rank < 1 || rank > 9999) {
      return featuredCarsPage(ctx, { errors: { order: 'A position has to be a whole number from 1 to 9999, or blank.' } });
    }
    wanted.push({ carId: car.CarID, rank });
  }

  // Two cars cannot hold the same place, or the catalogue would fall back to
  // the car's number and the order the manager set would not be the order shown.
  const taken = new Map();
  for (const row of wanted) {
    if (row.rank === null) continue;
    if (taken.has(row.rank)) {
      return featuredCarsPage(ctx, { errors: { order: `Two cars cannot both be number ${row.rank}.` } });
    }
    taken.set(row.rank, row.carId);
  }

  const update = db.prepare('UPDATE Car SET FeaturedRank = ? WHERE CarID = ?');
  for (const row of wanted) update.run(row.rank, row.carId);
  const numbered = wanted.filter((row) => row.rank !== null).length;
  logUserActivity(db, ctx.user, 'Featured order saved', `${numbered} car(s) numbered of ${wanted.length} featured`);
  ctx.flash('success', `Saved. ${numbered} car${numbered === 1 ? '' : 's'} numbered, ${wanted.length - numbered} left after them.`);
  return ctx.redirect('/staff/cars/featured');
}

/* 514: the add-car form can arrive from an accepted trade-in. The valuation knows
   the make, the model, the year and the mileage, so those are filled in; the
   colour and the asking price are the desk's, and nothing is created until the
   ordinary form is submitted, so the same checks run. */
function carNew(ctx) {
  const fromTradeIn = Number((ctx.query && ctx.query.fromTradeIn) || 0);
  if (fromTradeIn) {
    const trade = ctx.db.prepare('SELECT * FROM TradeIn WHERE TradeInID = ?').get(fromTradeIn);
    if (!trade) return carForm(ctx, null);
    return carForm(ctx, null, {}, {
      brand: trade.Brand,
      model: trade.Model,
      year: trade.ModelYear,
      mileage: trade.Mileage,
    });
  }
  /* 515: an import request the shop ordered, arriving as stock. The request knows
     the make, the model and the year the customer asked for; the price and the
     branch are the desk's, and the ordinary form still does the creating. */
  const fromImport = Number((ctx.query && ctx.query.fromImport) || 0);
  if (fromImport) {
    const request = ctx.db.prepare('SELECT * FROM ImportRequest WHERE ImportRequestID = ?').get(fromImport);
    if (!request) return carForm(ctx, null);
    return carForm(ctx, null, {}, {
      brand: request.Brand,
      model: request.Model,
      year: request.ModelYear || '',
    });
  }
  return carForm(ctx, null);
}

function carCreate(ctx) {
  const db = ctx.db;
  const { form, values } = validateCar(ctx);
  if (!form.valid()) return carForm(ctx, null, form.errors, form.values);

  const result = db
    .prepare(
      "INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID, ArrivalDate, VIN, Plate, PlateCountry, Mileage) VALUES (?, ?, ?, ?, ?, 'Available', ?, ?, ?, ?, ?, ?)",
    )
    .run(values.brand, values.model, values.year, values.color, values.price, values.branchId, time.today(), values.vin, values.plate, values.plateCountry, values.mileage);
  const carId = Number(result.lastInsertRowid);
  refreshCarStatus(db, carId);
  logUserActivity(db, ctx.user, 'Car added', `${values.brand} ${values.model} ${values.year} at branch #${values.branchId}`);
  ctx.flash('success', `${values.brand} ${values.model} was added to the stock.`);
  return ctx.redirect('/staff/cars');
}

/** What a staff edit actually changed, in the words a manager would use. */
function carChanges(before, after) {
  const money = (value) => Number(value).toLocaleString('en-US');
  const pairs = [
    ['Brand', 'brand', before.Brand, after.brand],
    ['Model', 'model', before.Model, after.model],
    ['Year', 'year', before.Year, after.year],
    ['Color', 'color', before.Color, after.color],
    ['Price', 'price', before.Price, after.price],
    ['Branch', 'branch', before.BranchID, after.branchId],
    ['VIN', 'vin', before.VIN || '', after.vin || ''],
  ];
  const changes = [];
  for (const [label, , was, now] of pairs) {
    if (String(was) === String(now)) continue;
    changes.push(label === 'Price' ? `price ${money(was)} -> ${money(now)}` : `${label.toLowerCase()} ${was} -> ${now}`);
  }
  return changes;
}

/**
 * 446: the console on a wall screen.
 *
 * The workshop wall wants the day at a glance, from across the room, and it
 * wants it to stay current without anybody touching it. This is that page: the
 * branch's counts in large type on a dark ground, the branch name, the time the
 * page was drawn, and a meta refresh so the browser asks again every minute. It
 * carries no money - a figure somebody is reading from three metres away should
 * be a count, not a total that changes under them.
 */
function wallScreen(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const scope = branchId ? ' AND c.BranchID = ?' : '';
  const params = branchId ? [branchId] : [];
  const branch = branchId ? db.prepare('SELECT Name FROM Branch WHERE BranchID = ?').get(branchId) : null;

  const available = db
    .prepare(`SELECT COUNT(*) AS n FROM Car c WHERE c.DeletedAt IS NULL AND c.Status = 'Available'${scope}`)
    .get(...params).n;
  const inWorkshop = db
    .prepare(`SELECT COUNT(*) AS n FROM Car c WHERE c.DeletedAt IS NULL AND c.Status = 'In Maintenance'${scope}`)
    .get(...params).n;
  const drivesWaiting = db
    .prepare(`SELECT COUNT(*) AS n FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE t.Status = 'Pending'${scope}`)
    .get(...params).n;
  const jobsOpen = db
    .prepare(
      `SELECT COUNT(*) AS n FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       WHERE COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress')${scope}`,
    )
    .get(...params).n;
  const requestsWaiting = db
    .prepare(`SELECT COUNT(*) AS n FROM PurchaseRequest r JOIN Car c ON c.CarID = r.CarID WHERE r.Status = 'Pending'${scope}`)
    .get(...params).n;

  const stat = (label, value) =>
    `<div class="wall-stat"><p class="wall-label">${h(label)}</p><p class="wall-value">${Number(value).toLocaleString('en-US')}</p></div>`;

  const body = `
  <header class="wall-head">
    <h1>${h(branch ? branch.Name : 'All branches')}</h1>
    <p class="wall-when">${h(time.formatDateTime(new Date().toISOString()))}</p>
  </header>
  <main class="wall-main">
  <div class="wall-grid">
    ${stat('Cars available', available)}
    ${stat('In the workshop', inWorkshop)}
    ${stat('Test drives waiting', drivesWaiting)}
    ${stat('Jobs open', jobsOpen)}
    ${stat('Requests waiting', requestsWaiting)}
  </div>
  </main>
  <footer class="wall-foot"><p>Refreshes every minute. Nothing on this screen can be changed.</p></footer>`;

  return ctx.html(ui.wallLayout(ctx, { title: branch ? branch.Name : 'All branches', body }));
}

function carEdit(ctx) {
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  return carForm(ctx, car);
}

/**
 * 483: a second car of the same model, without retyping the listing.
 *
 * A delivery often brings two of the same model, colour and price, and the desk
 * types the same car twice - then uploads the same photos again. This copies
 * the listing: the model details, the price, the branch, the spec row and the
 * photos. The identifiers are deliberately not copied. A VIN and a plate belong
 * to one car; copying them would make two cars claim one identity, which is the
 * one thing a stock list must never allow. The copy starts with them empty and
 * the desk fills them from the paperwork. Mileage comes across, because two cars
 * of the same age on one delivery read the same.
 */
function carCopy(ctx) {
  const db = ctx.db;
  const source = findCarInScope(ctx, Number(ctx.params.id));
  if (!source) return ctx.notFound();

  const result = db
    .prepare(
      "INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID, ArrivalDate, Mileage) VALUES (?, ?, ?, ?, ?, 'Available', ?, ?, ?)",
    )
    .run(
      source.Brand,
      source.Model,
      source.Year,
      source.Color,
      source.Price,
      source.BranchID,
      time.today(),
      source.Mileage === undefined ? null : source.Mileage,
    );
  const carId = Number(result.lastInsertRowid);

  db.prepare(
    `INSERT INTO CarSpec (CarID, BodyType, Fuel, Transmission, Seats, EngineCC, Power, Origin, SafetyRating, WarrantyMonths)
     SELECT ?, BodyType, Fuel, Transmission, Seats, EngineCC, Power, Origin, SafetyRating, WarrantyMonths
     FROM CarSpec WHERE CarID = ?`,
  ).run(carId, source.CarID);
  db.prepare(
    `INSERT INTO CarPhoto (CarID, Url, FileName, Caption, IsPrimary, SortOrder, UploadedAt)
     SELECT ?, Url, FileName, Caption, IsPrimary, SortOrder, UploadedAt FROM CarPhoto WHERE CarID = ?`,
  ).run(carId, source.CarID);

  refreshCarStatus(db, carId);
  logUserActivity(db, ctx.user, 'Car copied', `${source.Brand} ${source.Model} copied from car #${source.CarID} as #${carId}`);
  ctx.flash('success', 'A copy of the car was added. Its VIN and plate are empty for the paperwork.');
  return ctx.redirect(`/staff/cars/${carId}/edit`);
}

/**
 * 111: change the price or the branch of several cars at once.
 *
 * The desk does this in batches - a model gets a price cut across three
 * branches, or a delivery moves five cars to one showroom - and doing it one
 * form at a time is how a price ends up changed on two cars out of three. Every
 * price change writes its own history row, so the car's own page still explains
 * where the number came from, and the whole batch leaves one audit line.
 */
/**
 * 482: the plan behind a bulk price change, worked out and shown before
 * anything is written.
 *
 * The preview and the apply step run the same function over the same inputs, so
 * what a person approves is what the database gets - the numbers are never
 * carried in the form and trusted on the way back.
 */
function bulkEditPlan(ctx) {
  const db = ctx.db;
  const branchId = ctx.user && ctx.user.role === 'sales' ? ctx.user.branchId : null;
  const raw = ctx.body && ctx.body.ids;
  const ids = (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
  if (!ids.length) return { error: 'Pick at least one car first.' };

  const priceMode = String((ctx.body && ctx.body.priceMode) || 'none');
  const branchTarget = Number((ctx.body && ctx.body.branchId) || 0);
  if (priceMode === 'none' && !branchTarget) return { error: 'Choose a price change or a branch to move the cars to.' };

  let amount = 0;
  if (priceMode !== 'none') {
    amount = Number(String((ctx.body && ctx.body.priceValue) || '').replace(/[^0-9.+-]/g, ''));
    if (!isFinite(amount) || amount === 0) return { error: 'That price amount is not a number.' };
    if (priceMode === 'set' && amount < 0) return { error: 'A price cannot be below zero.' };
    if (priceMode === 'percent' && (amount <= -100 || amount > 200)) return { error: 'A percentage change has to be between -99% and +200%.' };
  }
  const targetBranch = branchTarget ? db.prepare('SELECT BranchID, Name FROM Branch WHERE BranchID = ?').get(branchTarget) : null;
  if (branchTarget && !targetBranch) return { error: 'That branch does not exist.' };

  const placeholders = ids.map(() => '?').join(',');
  const cars = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Price, c.BranchID, b.Name AS BranchName
         FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
        WHERE c.CarID IN (${placeholders}) AND c.DeletedAt IS NULL
        ORDER BY c.Brand, c.Model, c.CarID`,
    )
    .all(...ids)
    .filter((car) => !branchId || Number(car.BranchID) === Number(branchId));
  if (!cars.length) return { error: 'None of the ticked cars are yours to change.' };

  const rows = cars.map((car) => {
    const next = priceMode === 'none' ? Number(car.Price) : priceMode === 'set' ? Math.round(amount) : Math.round(Number(car.Price) * (1 + amount / 100));
    return {
      car,
      oldPrice: Number(car.Price),
      newPrice: next,
      priceChanged: priceMode !== 'none' && next !== Number(car.Price) && next >= 0,
      moveTo: branchTarget && Number(car.BranchID) !== branchTarget ? targetBranch : null,
    };
  });
  const priceChanges = rows.filter((row) => row.priceChanged);
  const moves = rows.filter((row) => row.moveTo);
  if (!priceChanges.length && !moves.length) {
    return { error: 'Nothing to change: those cars already have that price and that branch.' };
  }
  return { priceMode, amount, rows, priceChanges, moves, targetBranch, ids };
}

/** The preview: what will change, car by car, with nothing written yet. */
function carBulkPreview(ctx) {
  const plan = bulkEditPlan(ctx);
  if (plan.error) {
    ctx.flash('error', plan.error);
    return ctx.redirect('/staff/cars');
  }
  const hidden = `
    ${csrfField(ctx)}
    <input type="hidden" name="priceMode" value="${h(plan.priceMode)}">
    <input type="hidden" name="priceValue" value="${h(String(plan.amount))}">
    <input type="hidden" name="branchId" value="${h(String(plan.targetBranch ? plan.targetBranch.BranchID : ''))}">
    ${plan.ids.map((id) => `<input type="hidden" name="ids" value="${h(String(id))}">`).join('')}`;
  /* The change reads as a word and a number rather than a sign in front of the
     money: on a right-to-left page a leading minus jumps to the end of the run,
     and "Down EGP 105,000" is what a person says out loud anyway. */
  const delta = (row) => {
    const diff = row.newPrice - row.oldPrice;
    return `${diff > 0 ? 'Up' : 'Down'} ${money(Math.abs(diff))}`;
  };
  const body = `
  <section class="card">
    <div class="card-head"><h2>Check the new prices before they are saved</h2></div>
    <p class="muted small">Nothing has been written yet. This is what the database will hold if you press Apply.</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th class="num">Price now</th><th class="num">Price after</th><th class="num">Change</th><th>Branch</th></tr></thead>
        <tbody>
          ${plan.rows
            .map(
              (row) => `<tr>
            <td>${h(row.car.Brand)} ${h(row.car.Model)} <span class="muted small">${ui.stockNo(row.car.CarID)}</span></td>
            <td class="num">${money(row.oldPrice)}</td>
            <td class="num">${row.priceChanged ? money(row.newPrice) : `<span class="muted">${money(row.oldPrice)}</span>`}</td>
            <td class="num">${row.priceChanged ? delta(row) : '<span class="muted">-</span>'}</td>
            <td>${row.moveTo ? `${h(row.car.BranchName)} &rarr; ${h(row.moveTo.Name)}` : h(row.car.BranchName)}</td>
          </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>
    <p class="muted small">${plan.priceChanges.length} price${plan.priceChanges.length === 1 ? '' : 's'} will change${plan.moves.length ? `, and ${plan.moves.length} car${plan.moves.length === 1 ? '' : 's'} will move branch` : ''}.</p>
    <form method="post" action="/staff/cars/bulk/apply">
      ${hidden}
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">Apply these changes</button>
        <a class="btn btn-ghost" href="/staff/cars">Cancel</a>
      </div>
    </form>
  </section>`;
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Bulk edit',
      subtitle: 'Check before saving',
      body,
      active: '/staff/cars',
    }),
  );
}

/** The write step: the same plan, worked out again, then saved. */
function carBulkApply(ctx) {
  const db = ctx.db;
  const plan = bulkEditPlan(ctx);
  if (plan.error) {
    ctx.flash('error', plan.error);
    return ctx.redirect('/staff/cars');
  }

  const changedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
  let priced = 0;
  let moved = 0;
  for (const row of plan.rows) {
    if (row.priceChanged) {
      db.prepare(
        'INSERT INTO CarPriceHistory (CarID, OldPrice, NewPrice, Reason, ChangedBy, ChangedAt) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(row.car.CarID, row.oldPrice, row.newPrice, plan.priceMode === 'set' ? 'Bulk edit' : `Bulk edit, ${plan.amount > 0 ? '+' : ''}${plan.amount}%`, ctx.user.id, changedAt);
      db.prepare('UPDATE Car SET Price = ? WHERE CarID = ?').run(row.newPrice, row.car.CarID);
      priced += 1;
    }
    if (row.moveTo) {
      db.prepare('UPDATE Car SET BranchID = ? WHERE CarID = ?').run(row.moveTo.BranchID, row.car.CarID);
      moved += 1;
    }
  }

  const parts = [];
  if (priced) parts.push(`${priced} price${priced === 1 ? '' : 's'} changed`);
  if (moved) parts.push(`${moved} car${moved === 1 ? '' : 's'} moved to ${plan.targetBranch.Name}`);
  logUserActivity(db, ctx.user, 'Cars edited in bulk', `${plan.rows.length} car(s) ticked: ${parts.join(', ')}`);
  ctx.flash('success', `Bulk edit done: ${parts.join(', ')}.`);
  return ctx.redirect('/staff/cars');
}

function carUpdate(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  const { form, values } = validateCar(ctx, { carId: car.CarID });
  if (!form.valid()) return carForm(ctx, car, form.errors, form.values);

  if (Number(car.Price) !== Number(values.price)) {
    db.prepare(
      'INSERT INTO CarPriceHistory (CarID, OldPrice, NewPrice, Reason, ChangedBy, ChangedAt) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(car.CarID, car.Price, values.price, 'Edited on the car form', ctx.user.id, new Date().toISOString().slice(0, 16).replace('T', ' '));
  }
  db.prepare('UPDATE Car SET Brand = ?, Model = ?, Year = ?, Color = ?, Price = ?, BranchID = ?, VIN = ?, Plate = ?, PlateCountry = ?, Mileage = ? WHERE CarID = ?').run(
    values.brand,
    values.model,
    values.year,
    values.color,
    values.price,
    values.branchId,
    values.vin,
    values.plate,
    values.plateCountry,
    values.mileage,
    car.CarID,
  );
  refreshCarStatus(db, car.CarID);
  // A lower price can answer a search a customer asked us to remember: the
  // alert lands in their account, and the flash tells staff it happened.
  const priceDrops = savedSearches.onPriceDrop(
    db,
    { ...car, Brand: values.brand, Model: values.model, Price: values.price },
    car.Price,
    values.price,
  );
  // The audit line says what changed, not just that something did: "price
  // 1,250,000 -> 1,190,000" is what a manager asks about a week later.
  const changes = carChanges(car, values);
  logUserActivity(
    db,
    ctx.user,
    'Car updated',
    `Car #${car.CarID} ${values.brand} ${values.model}${changes.length ? ` - ${changes.join(', ')}` : ' (no field changed)'}`,
  );
  ctx.flash(
    'success',
    priceDrops
      ? `Car updated. The lower price matches ${priceDrops} saved search${priceDrops === 1 ? '' : 'es'}, so those customers see the drop in their account.`
      : 'Car updated.',
  );
  return ctx.redirect('/staff/cars');
}

function carDelete(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();

  const used =
    db.prepare('SELECT 1 FROM LiveSale WHERE CarID = ?').get(car.CarID) ||
    db.prepare('SELECT 1 FROM TestDrive WHERE CarID = ?').get(car.CarID) ||
    db.prepare('SELECT 1 FROM Maintenance WHERE CarID = ?').get(car.CarID) ||
    db.prepare('SELECT 1 FROM PurchaseRequest WHERE CarID = ?').get(car.CarID);
  if (used) {
    ctx.flash('error', 'This car has sales, test drives or service records, so it cannot be deleted. Edit it instead.');
    return ctx.redirect('/staff/cars');
  }

  // 33: the row stays, marked with the moment it was removed. A car that left
  // the inventory by mistake comes back with its photos and its number intact.
  db.prepare("UPDATE Car SET DeletedAt = datetime('now') WHERE CarID = ?").run(car.CarID);
  logUserActivity(db, ctx.user, 'Car deleted', `Car #${car.CarID}: ${car.Brand} ${car.Model}`);
  ctx.flash('success', `${car.Brand} ${car.Model} moved to deleted cars.`, {
    href: `/staff/cars/${car.CarID}/restore`,
    label: 'Undo',
    csrf: ctx.csrf,
  });
  return ctx.redirect('/staff/cars');
}

/** The cars that were removed, so a mistake is one click from being undone. */
function deletedCars(ctx) {
  const db = ctx.db;
  const arabic = ctx.session && ctx.session.lang === 'ar';
  const branchId = scopeBranch(ctx);
  const rows = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.DeletedAt IS NOT NULL${branchId ? ' AND c.BranchID = ?' : ''}
       ORDER BY c.DeletedAt DESC, c.CarID DESC`,
    )
    .all(...(branchId ? [branchId] : []));
  photos.attachPhotos(db, rows);

  const body = rows.length
    ? `<section class="card">
    <div class="card-head"><h2>${rows.length} deleted car${rows.length === 1 ? '' : 's'}</h2></div>
    <p class="muted small">A deleted car is out of the catalogue, the reports and the API. Restoring it puts it back exactly as it was.</p>
    <div class="table-wrap">
    <table class="data">
      <thead><tr><th></th><th>Car</th><th>Branch</th><th>Year</th><th class="num">Price</th><th>Deleted</th><th></th></tr></thead>
      <tbody>
      ${rows
        .map(
          (car) => `<tr>
        <td class="thumb-cell">${carArt(car, 'thumb')}</td>
        <td><strong>${h(car.Brand)} ${h(car.Model)}</strong><div class="muted small">${ui.stockNo(car.CarID)}</div></td>
        <td>${h(car.BranchName)}</td>
        <td>${h(car.Year)}</td>
        <td class="num">${money(car.Price)}</td>
        <td class="muted small">${h(fmtDateTime(car.DeletedAt))}</td>
        <td>
          <form method="post" action="/staff/cars/${car.CarID}/restore" class="inline">
            ${csrfField({ csrf: ctx.csrf })}
            <button class="btn btn-ghost btn-sm" type="submit">Restore</button>
          </form>
        </td>
      </tr>`,
        )
        .join('')}
      </tbody>
    </table>
    </div>
  </section>`
    : ui.emptyState('No deleted cars', 'A car you remove from the inventory waits here until you restore it or the demo data is reset.');

  return ctx.html(
    ui.staffLayout(ctx, {
      // The page title and the meta description are written before the
      // translation pass runs, so they are picked here in the reader's language.
      title: arabic ? 'السيارات المحذوفة' : 'Deleted cars',
      subtitle: arabic ? 'استرجاع عربية اتشالت بالغلط' : 'Restore a car that was removed by mistake',
      body,
      active: '/staff/cars',
      actions: `<a class="btn btn-ghost" href="/staff/cars">${arabic ? 'رجوع للسيارات' : 'Back to cars'}</a>`,
    }),
  );
}

function carRestore(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const car = db.prepare('SELECT * FROM Car WHERE CarID = ?').get(Number(ctx.params.id));
  if (!car || !car.DeletedAt) return ctx.notFound();
  if (branchId && car.BranchID !== branchId) return ctx.notFound();
  db.prepare('UPDATE Car SET DeletedAt = NULL WHERE CarID = ?').run(car.CarID);
  logUserActivity(db, ctx.user, 'Car restored', `Car #${car.CarID}: ${car.Brand} ${car.Model}`);
  ctx.flash('success', `${car.Brand} ${car.Model} is back in the inventory.`);
  return ctx.redirect('/staff/cars/deleted');
}

/* ---------------------------------------------------------------------------
 * Test drives
 * ------------------------------------------------------------------------- */

const DRIVE_TRANSITIONS = {
  // A customer who never turns up is a no-show whether the desk had confirmed
  // the booking or not, so both open states lead to it.
  Pending: ['Confirmed', 'NoShow', 'Cancelled'],
  Confirmed: ['Completed', 'NoShow', 'Cancelled'],
  Completed: [],
  NoShow: [],
  Cancelled: [],
};

/**
 * 135: the day's test drives, in the order they happen.
 *
 * A flat list of every booking ever made answers "what has happened"; the
 * question a branch asks in the morning is "who is coming in today, and when".
 * The page shows one day at a time, earliest first, with the day before and the
 * day after a click away.
 */
function dayString(offset = 0) {
  const at = new Date();
  at.setDate(at.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/* ---------------------------------------------------------------------------
 * 455: the month, with the slots that are taken.
 *
 * The list answers "what is happening today". A customer on the phone asks
 * "what have you got on Saturday", and that needs the month: a grid with each
 * booking on its day, so a taken slot is visible before somebody is promised it.
 * The week starts on Saturday, which is how the showroom reads a calendar.
 * ------------------------------------------------------------------------- */
function testDriveCalendar(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const asked = typeof ctx.query.month === 'string' && /^\d{4}-\d{2}$/.test(ctx.query.month) ? ctx.query.month : '';
  /* The month and the day ring come from the Cairo calendar, not the UTC one:
     a showroom open at 00:30 is already in the new month. */
  const todayKey = time.today();
  const month = asked || todayKey.slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number);
  const first = new Date(year, monthNumber - 1, 1);
  const daysInMonth = new Date(year, monthNumber, 0).getDate();

  const rows = db
    .prepare(
      `SELECT t.TestDriveID, t.DriveDate, t.Status, c.Brand, c.Model, cu.Name AS CustomerName, b.Name AS BranchName
       FROM TestDrive t
       JOIN Car c ON c.CarID = t.CarID
       JOIN Customer cu ON cu.CustomerID = t.CustomerID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE substr(t.DriveDate, 1, 7) = ? AND t.Status <> 'Cancelled'${branchId ? ' AND c.BranchID = ?' : ''}
       ORDER BY t.DriveDate`,
    )
    .all(...(branchId ? [month, branchId] : [month]));

  const byDay = new Map();
  for (const row of rows) {
    const day = Number(String(row.DriveDate).slice(8, 10));
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(row);
  }

  const pad = (n) => String(n).padStart(2, '0');
  const previous = new Date(year, monthNumber - 2, 1);
  const next = new Date(year, monthNumber, 1);
  // 455: the month's name comes from the dictionary's own list, not from a
  // locale call - the Arabic pattern matches "December 2026" and nothing else.
  const monthName = `${MONTH_NAMES[monthNumber - 1]} ${year}`;
  // Saturday first: getDay() is Sunday-first, so shift by one.
  const lead = (first.getDay() + 1) % 7;

  // One array per week, so a cell can never land in the wrong column: the row
  // break is the array boundary, not a string pushed into the same list.
  const weeks = [[]];
  for (let i = 0; i < lead; i += 1) weeks[0].push('<div class="cal-empty"></div>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${pad(monthNumber)}-${pad(day)}`;
    const slots = byDay.get(day) || [];
    const shown = slots.slice(0, 3);
    if (weeks[weeks.length - 1].length === 7) weeks.push([]);
    weeks[weeks.length - 1].push(`<div class="cal-day${key === todayKey ? ' cal-today' : ''}">
      <a class="cal-date" href="/staff/test-drives?day=${key}">${day}</a>
      ${shown
        .map(
          (slot) => `<a class="cal-slot" href="/staff/test-drives/${slot.TestDriveID}">
            <span dir="ltr">${h(String(slot.DriveDate).slice(11, 16))}</span> ${h(slot.Brand)} ${h(slot.Model)}
            <bdi class="muted small">${h(slot.CustomerName)}</bdi>
          </a>`,
        )
        .join('')}
      ${slots.length > shown.length ? `<p class="muted small">+${slots.length - shown.length} more</p>` : ''}
      ${slots.length ? `<span class="cal-count">${slots.length}</span>` : ''}
    </div>`);
  }
  while (weeks[weeks.length - 1].length < 7) weeks[weeks.length - 1].push('<div class="cal-empty"></div>');

  const grid = `<div class="cal-month">
    ${['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((day) => `<p class="cal-head">${h(day)}</p>`).join('')}
    ${weeks.map((week) => week.join('')).join('')}
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Test drive calendar',
      subtitle: `${rows.length} booking${rows.length === 1 ? '' : 's'} in ${monthName}`,
      body: `<section class="card"><div class="card-head"><h2>${h(monthName)}</h2>
        <span class="cal-nav">
          <a class="btn btn-ghost btn-sm" href="/staff/test-drives/calendar?month=${previous.getFullYear()}-${pad(previous.getMonth() + 1)}">Previous month</a>
          <a class="btn btn-ghost btn-sm" href="/staff/test-drives/calendar">This month</a>
          <a class="btn btn-ghost btn-sm" href="/staff/test-drives/calendar?month=${next.getFullYear()}-${pad(next.getMonth() + 1)}">Next month</a>
        </span></div>${grid}</section>`,
      active: '/staff/test-drives',
      actions: '<a class="btn btn-ghost" href="/staff/test-drives">Today\'s list</a>',
    }),
  );
}

function testDriveList(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const status = typeof ctx.query.status === 'string' && DRIVE_STATUSES.includes(ctx.query.status) ? ctx.query.status : '';
  const askedDay = typeof ctx.query.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.day) ? ctx.query.day : '';
  // No day in the address means today, so the page opens on the useful view.
  const day = askedDay || dayString(0);
  let sql = `SELECT t.*, c.Brand, c.Model, c.Status AS CarStatus, cu.Name AS CustomerName, cu.Phone AS CustomerPhone, b.Name AS BranchName,
                    (SELECT COUNT(*) FROM TestDriveNote n WHERE n.TestDriveID = t.TestDriveID) AS NoteCount
             FROM TestDrive t
             JOIN Car c ON c.CarID = t.CarID
             JOIN Customer cu ON cu.CustomerID = t.CustomerID
             JOIN Branch b ON b.BranchID = c.BranchID
             WHERE substr(t.DriveDate, 1, 10) = ?`;
  const params = [day];
  if (branchId) {
    sql += ' AND c.BranchID = ?';
    params.push(branchId);
  }
  if (status) {
    sql += ' AND t.Status = ?';
    params.push(status);
  }
  sql += ' ORDER BY t.DriveDate ASC';
  const drives = db.prepare(sql).all(...params);
  const prevDay = dayString(-1) === day ? day : (() => {
    const at = new Date(`${day}T00:00:00`);
    at.setDate(at.getDate() - 1);
    const pad = (n) => String(n).padStart(2, '0');
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  })();
  const nextDay = (() => {
    const at = new Date(`${day}T00:00:00`);
    at.setDate(at.getDate() + 1);
    const pad = (n) => String(n).padStart(2, '0');
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  })();
  const dayHref = (value) => `/staff/test-drives?day=${value}${status ? `&status=${encodeURIComponent(status)}` : ''}`;
  const isToday = day === dayString(0);

  const rows = drives.length
    ? drives
        .map((drive) => {
          /* 443: the confirmation, ready to send. The link opens WhatsApp on the
             desk's own phone with the message written; this app never sends it. */
          const confirm = whatsapp.confirmLink(
            {
              phone: drive.CustomerPhone,
              customer: drive.CustomerName,
              brand: drive.Brand,
              model: drive.Model,
              when: fmtWallDateTime(drive.DriveDate),
              branch: drive.BranchName,
            },
            ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en',
          );
          const confirmAction = confirm
            ? `<a class="btn btn-ghost btn-sm" href="${h(confirm)}" target="_blank" rel="noopener">Confirm on WhatsApp</a>`
            : '';
          const actions = DRIVE_TRANSITIONS[drive.Status]
            .map(
              (next) => `<form method="post" action="/staff/test-drives/${drive.TestDriveID}/status" class="inline">
                ${csrfField(ctx)}
                <input type="hidden" name="status" value="${h(next)}">
                <button class="btn ${next === 'Cancelled' ? 'btn-danger' : 'btn-ghost'} btn-sm" type="submit">${h(driveStatusLabel(next))}</button>
              </form>`,
            )
            .join('');
          return `<tr>
            <td><a href="/staff/test-drives/${drive.TestDriveID}">${h(fmtWallDateTime(drive.DriveDate))}</a></td>
            <td><strong>${h(drive.Brand)} ${h(drive.Model)}</strong><div class="muted small">${statusPill(drive.CarStatus)}</div></td>
            <td>${h(drive.CustomerName)}<div class="muted small">${ui.phoneText(drive.CustomerPhone)}</div></td>
            <td>${h(drive.BranchName)}</td>
            <td>${statusPill(driveStatusLabel(drive.Status))}${drive.NoteCount ? '<div class="muted small">Note</div>' : ''}</td>
            <td class="row-actions">${confirmAction}${actions || (confirmAction ? '' : '<span class="muted small">No action</span>')}</td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="6" class="muted">Nothing booked for this day.${(() => {
        // An empty today is normal; an empty today with nothing to say is not.
        // Name the next day that has a drive, so the page always leads somewhere.
        const next = db
          .prepare(
            `SELECT substr(t.DriveDate, 1, 10) AS d FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
             WHERE substr(t.DriveDate, 1, 10) > ? ${branchId ? 'AND c.BranchID = ?' : ''}
             ORDER BY t.DriveDate ASC LIMIT 1`,
          )
          .get(day, ...(branchId ? [branchId] : []));
        if (!next) return '';
        // The sentence and the link are separate nodes: a sentence built around
        // a link is a sentence the Arabic dictionary never sees whole.
        const said = next.d === dayString(1) ? 'The next one is tomorrow,' : `The next one is on ${fmtDate(next.d)},`;
        return ` <span>${h(said)}</span> <a href="${h(dayHref(next.d))}">Show that day</a>`;
      })()}</td></tr>`;

  const body = `
  <form class="toolbar" method="get" action="/staff/test-drives">
    <a class="btn btn-ghost" href="${h(dayHref(prevDay))}" aria-label="The day before">&lsaquo;</a>
    <input class="input" type="date" name="day" value="${h(day)}" aria-label="The day" data-when>
    <a class="btn btn-ghost" href="${h(dayHref(nextDay))}" aria-label="The day after">&rsaquo;</a>
    <select class="input" name="status" aria-label="Status">
      <option value="">All statuses</option>
      ${DRIVE_STATUSES.map((value) => `<option value="${h(value)}"${status === value ? ' selected' : ''}>${h(driveStatusLabel(value))}</option>`).join('')}
    </select>
    <button class="btn btn-ghost" type="submit">Show this day</button>
    ${isToday ? '<span class="pill pill-available">Today</span>' : `<a class="btn btn-ghost" href="${h(dayHref(dayString(0)))}">Today</a>`}
    <span class="muted small">${drives.length} booking${drives.length === 1 ? '' : 's'} on ${h(fmtDate(day))}</span>
  </form>
  <div class="card">
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>When</th><th>Car</th><th>Customer</th><th>Branch</th><th>Status</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
  <p class="muted small">Confirming a test drive reserves the car until the drive is completed or cancelled.</p>
  <p class="muted small">Confirm on WhatsApp opens WhatsApp on your own phone with the message written for this customer: the car, the branch and the time, read from the booking. Nothing is sent from this app, and a customer with no number on file gets no button.</p>`;

  return ctx.html(
    ui.staffLayout(ctx, { title: 'Test drives', subtitle: `The drives of ${fmtDate(day)}, earliest first`, body, active: '/staff/test-drives', actions: '<a class="btn btn-ghost" href="/staff/test-drives/calendar">The month</a>' }),
  );
}

function testDriveStatus(ctx) {
  const db = ctx.db;
  const drive = db.prepare('SELECT * FROM TestDrive WHERE TestDriveID = ?').get(Number(ctx.params.id));
  if (!drive) return ctx.notFound();
  const car = findCarInScope(ctx, drive.CarID);
  if (!car) return ctx.forbidden();

  const next = String(ctx.body.status || '');
  const allowed = DRIVE_TRANSITIONS[drive.Status] || [];
  if (!allowed.includes(next)) {
    ctx.flash('error', `A ${driveStatusLabel(drive.Status).toLowerCase()} test drive cannot be changed to ${driveStatusLabel(next).toLowerCase()}.`);
    return ctx.redirect('/staff/test-drives');
  }
  if (next === 'Confirmed' && car.Status !== 'Available' && car.Status !== 'Reserved') {
    ctx.flash('error', `This car is ${car.Status.toLowerCase()} and cannot be reserved for a test drive.`);
    return ctx.redirect('/staff/test-drives');
  }

  db.prepare('UPDATE TestDrive SET Status = ? WHERE TestDriveID = ?').run(next, drive.TestDriveID);
  refreshCarStatus(db, drive.CarID);
  logUserActivity(db, ctx.user, `Test drive ${next.toLowerCase()}`, `Booking #${drive.TestDriveID} for car #${drive.CarID}`);
  ctx.flash('success', `Test drive marked as ${driveStatusLabel(next).toLowerCase()}.`);
  return ctx.redirect('/staff/test-drives');
}

/**
 * 137: the drive on its own page, with what the salesperson wrote afterwards.
 *
 * The day's list answers "who is coming in, and when"; this page answers "what
 * happened at that drive". The note is what the branch needs a week later, when
 * the customer rings back and nobody remembers which car he liked.
 */
function testDrivePage(ctx) {
  const db = ctx.db;
  const drive = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model, c.Year, c.Status AS CarStatus, cu.Name AS CustomerName,
              cu.Phone AS CustomerPhone, cu.Email AS CustomerEmail, b.Name AS BranchName
       FROM TestDrive t
       JOIN Car c ON c.CarID = t.CarID
       JOIN Customer cu ON cu.CustomerID = t.CustomerID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE t.TestDriveID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!drive) return ctx.notFound();
  if (!findCarInScope(ctx, drive.CarID)) return ctx.forbidden();

  const notes = db
    .prepare(
      `SELECT n.*, e.Name AS EmployeeName FROM TestDriveNote n
       LEFT JOIN Employee e ON e.EmployeeID = n.EmployeeID
       WHERE n.TestDriveID = ? ORDER BY n.CreatedAt DESC, n.NoteID DESC`,
    )
    .all(drive.TestDriveID);

  const noteRows = notes
    .map(
      (note) => `<li>
        <div class="muted small"><span>${h(fmtDateTime(note.CreatedAt))}</span>${note.EmployeeName ? ` <span>${h(note.EmployeeName)}</span>` : ''}</div>
        <div>${h(note.Note)}</div>
      </li>`,
    )
    .join('');

  const actions = (DRIVE_TRANSITIONS[drive.Status] || [])
    .map(
      (next) => `<form method="post" action="/staff/test-drives/${drive.TestDriveID}/status" class="inline">
        ${csrfField(ctx)}
        <input type="hidden" name="status" value="${h(next)}">
        <button class="btn ${next === 'Cancelled' ? 'btn-danger' : 'btn-ghost'} btn-sm" type="submit">${h(driveStatusLabel(next))}</button>
      </form>`,
    )
    .join('');

  const body = `
  <section class="card">
    <dl class="detail-list">
      <div><dt>Car</dt><dd><a href="/cars/${h(String(drive.CarID))}">${h(drive.Brand)} ${h(drive.Model)} ${h(String(drive.Year))}</a> ${statusPill(drive.CarStatus)}</dd></div>
      <div><dt>Customer</dt><dd>${h(drive.CustomerName)}<div class="muted small">${ui.phoneText(drive.CustomerPhone)}</div><div class="muted small">${h(drive.CustomerEmail)}</div></dd></div>
      <div><dt>Branch</dt><dd>${h(drive.BranchName)}</dd></div>
      <div><dt>When</dt><dd>${h(fmtWallDateTime(drive.DriveDate))}</dd></div>
      <div><dt>Status</dt><dd>${statusPill(driveStatusLabel(drive.Status))}</dd></div>
    </dl>
    ${actions ? `<div class="row-actions">${actions}</div>` : ''}
  </section>
  <section class="card">
    <div class="card-head"><h2>What the salesperson wrote</h2></div>
    ${notes.length ? `<ul class="timeline">${noteRows}</ul>` : '<p class="muted">No notes yet.</p>'}
    <form method="post" action="/staff/test-drives/${drive.TestDriveID}/note" class="stack">
      ${csrfField(ctx)}
      ${ui.textArea({ label: 'Add a note', name: 'note', value: '', rows: 3 })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Save note</button></div>
    </form>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Test drive',
      subtitle: `${drive.Brand} ${drive.Model} - ${drive.CustomerName}`,
      body,
      active: '/staff/test-drives',
      actions: `<a class="btn btn-ghost" href="/staff/test-drives?day=${h(time.wallDay(drive.DriveDate))}">Back to the day</a>`,
    }),
  );
}

/** 137: the note itself. Empty notes are refused, and a drive outside the
 * employee's branch is not theirs to write on. */
function addDriveNote(ctx) {
  const db = ctx.db;
  const drive = db.prepare('SELECT * FROM TestDrive WHERE TestDriveID = ?').get(Number(ctx.params.id));
  if (!drive) return ctx.notFound();
  if (!findCarInScope(ctx, drive.CarID)) return ctx.forbidden();

  const form = new Form(ctx.body);
  const note = form.text('note', 'Note', { max: 400 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/test-drives/${drive.TestDriveID}`);
  }
  db.prepare('INSERT INTO TestDriveNote (TestDriveID, EmployeeID, Note, CreatedAt) VALUES (?, ?, ?, ?)').run(
    drive.TestDriveID,
    ctx.user.id,
    note,
    nowString(),
  );
  logUserActivity(db, ctx.user, 'Test drive note', `Booking #${drive.TestDriveID}: ${note.slice(0, 120)}`);
  ctx.flash('success', 'Note saved.');
  return ctx.redirect(`/staff/test-drives/${drive.TestDriveID}`);
}

/* ---------------------------------------------------------------------------
 * Sales and purchase requests
 * ------------------------------------------------------------------------- */

/* 164: how far under the asking price a sale went. The price on the car is what
 * the shop asked; the amount on the sale is what the customer paid, so the gap
 * between them is the discount the shop gave, and it is the number a manager
 * wants to see next to the money. */
function belowAsking(sale) {
  return Number(sale.AskingPrice || 0) - Number(sale.Amount || 0);
}

/* ---------------------------------------------------------------------------
 * 166: the branch the console is looking at
 *
 * The public site already keeps a visitor's branch in the session; the console
 * keeps its own, so an admin can look at Giza without a visitor's browsing
 * changing what the books show.
 * ------------------------------------------------------------------------- */
function staffBranchSwitch(ctx) {
  if (ctx.user.role !== 'admin') return ctx.forbidden();
  const value = Number(ctx.query.branch);
  ctx.session.staffBranch = Number.isFinite(value) && value > 0 ? value : null;
  const next = typeof ctx.query.next === 'string' && ctx.query.next.startsWith('/staff') && !ctx.query.next.startsWith('//')
    ? ctx.query.next
    : '/staff';
  return ctx.redirect(next);
}

function saleList(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);

  let salesSql = `SELECT s.*, c.Brand, c.Model, c.Year, c.Price AS AskingPrice, cu.Name AS CustomerName, e.Name AS EmployeeName, b.Name AS BranchName,
                         t.Brand AS TradeBrand, t.Model AS TradeModel, t.ModelYear AS TradeYear, t.Value AS TradeValue
                  FROM Sale s
                  JOIN Car c ON c.CarID = s.CarID
                  JOIN Customer cu ON cu.CustomerID = s.CustomerID
                  JOIN Employee e ON e.EmployeeID = s.EmployeeID
                  JOIN Branch b ON b.BranchID = c.BranchID
                  LEFT JOIN SaleTradeIn t ON t.SaleID = s.SaleID
                  WHERE 1 = 1`;
  const salesParams = [];
  if (branchId) {
    salesSql += ' AND c.BranchID = ?';
    salesParams.push(branchId);
  }
  salesSql += ' ORDER BY s.SaleDate DESC';
  const sales = db.prepare(salesSql).all(...salesParams);

  let requestSql = `SELECT r.*, c.Brand, c.Model, c.Year, cu.Name AS CustomerName, b.Name AS BranchName
                    FROM PurchaseRequest r
                    JOIN Car c ON c.CarID = r.CarID
                    JOIN Customer cu ON cu.CustomerID = r.CustomerID
                    JOIN Branch b ON b.BranchID = c.BranchID
                    WHERE r.Status = 'Pending'`;
  const requestParams = [];
  if (branchId) {
    requestSql += ' AND c.BranchID = ?';
    requestParams.push(branchId);
  }
  requestSql += ' ORDER BY r.RequestedAt';
  const requests = db.prepare(requestSql).all(...requestParams);

  const requestRows = requests
    .map(
      (request) => `<tr>
        <td><strong>${h(documents.requestNumber(request))}</strong><div class="muted small">${h(fmtDateTime(request.RequestedAt))}</div></td>
        <td><strong>${h(request.Brand)} ${h(request.Model)}</strong><div class="muted small">${ui.stockNo(request.CarID)}</div></td>
        <td>${h(request.CustomerName)}</td>
        <td>${h(request.BranchName)}</td>
        <td>${h(request.PaymentMethod)}</td>
        <td class="num">${money(request.Amount)}</td>
        <td class="row-actions">
          <form method="post" action="/staff/requests/${request.PurchaseRequestID}/status" class="inline">
            ${csrfField(ctx)}
            <input type="hidden" name="status" value="Confirmed">
            <button class="btn btn-primary btn-sm" type="submit">Confirm sale</button>
          </form>
          <form method="post" action="/staff/requests/${request.PurchaseRequestID}/status" class="inline">
            ${csrfField(ctx)}
            <input type="hidden" name="status" value="Cancelled">
            <button class="btn btn-danger btn-sm" type="submit">Cancel</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');

  // 149: commission is pay, so the column only appears for the owner and for
  // the salesperson whose own line it is. Everyone else gets a dash, and a
  // branch with nothing to show gets no column at all.
  const seesEveryCommission = ctx.user.role === 'admin';
  const myEmployeeId = Number(ctx.user.id) || 0;
  const showsCommission = (sale) => !sale.VoidedAt && (seesEveryCommission || Number(sale.EmployeeID) === myEmployeeId);
  const commissionColumn = sales.some(showsCommission);

  const saleRows = sales.length
    ? sales
        .map(
          (sale) => `<tr>
            <td>${h(fmtDateTime(sale.SaleDate))}</td>
            <td><a href="/staff/sales/${sale.SaleID}"><strong>${h(sale.Brand)} ${h(sale.Model)}</strong></a><div class="muted small">${ui.stockNo(sale.CarID)}${sale.VoidedAt ? ' &middot; <span class="pill pill-cancelled">Voided</span>' : ''}</div></td>
            <td>${h(sale.CustomerName)}${sale.TradeBrand ? `<div class="muted small">Trade-in: ${h(sale.TradeBrand)} ${h(sale.TradeModel)} ${h(String(sale.TradeYear))}</div>` : ''}</td>
            <td>${h(sale.EmployeeName)}<div class="muted small">${h(sale.BranchName)}</div></td>
            <td>${h(sale.PaymentMethod)}</td>
            <td class="num amount-cell">${money(sale.Amount)}${
              !sale.VoidedAt && belowAsking(sale) > 0.5
                ? `<div class="below-note">Below asking price by ${money(belowAsking(sale))}</div>`
                : ''
            }</td>
            ${
              commissionColumn
                ? `<td class="num commission">${showsCommission(sale) ? money(growth.commissionFor(sale.Amount)) : '<span class="muted">-</span>'}</td>`
                : ''
            }
            <td class="row-actions">
              <a class="btn btn-ghost btn-sm" href="/staff/sales/${sale.SaleID}/contract">Contract</a>
              <a class="btn btn-ghost btn-sm" href="/staff/sales/${sale.SaleID}/invoice">Invoice</a>
            </td>
          </tr>`,
        )
        .join('')
    : `<tr><td colspan="${commissionColumn ? 8 : 7}" class="muted">No sales recorded.</td></tr>`;

  /* 165: the manager's queue, on the page where sales happen. 507 opened it to a
     manager too, because a manager can now say yes - and a control nobody can
     see is not a control, so the card carries the decisions already taken with
     the name of the person who took them. */
  const seesApprovals = ctx.user.role === 'admin' || ctx.user.role === 'manager';
  const approvals =
    seesApprovals
      ? db
          .prepare(
            `SELECT a.*, c.Brand, c.Model, cu.Name AS CustomerName, e.Name AS EmployeeName
             FROM DiscountApproval a
             JOIN Car c ON c.CarID = a.CarID
             JOIN Customer cu ON cu.CustomerID = a.CustomerID
             JOIN Employee e ON e.EmployeeID = a.EmployeeID
             WHERE a.Status = 'Pending' ORDER BY a.RequestedAt`,
          )
          .all()
      : [];
  const decided = seesApprovals
    ? db
        .prepare(
          `SELECT a.*, c.Brand, c.Model, cu.Name AS CustomerName, e.Name AS EmployeeName,
                  d.Name AS DecidedByName
           FROM DiscountApproval a
           JOIN Car c ON c.CarID = a.CarID
           JOIN Customer cu ON cu.CustomerID = a.CustomerID
           JOIN Employee e ON e.EmployeeID = a.EmployeeID
           LEFT JOIN Employee d ON d.EmployeeID = a.DecidedBy
           WHERE a.Status != 'Pending' ORDER BY a.DecidedAt DESC LIMIT 10`,
        )
        .all()
    : [];
  const approvalRows = approvals
    .map(
      (row) => `<tr>
        <td><strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">${ui.stockNo(row.CarID)}</div></td>
        <td>${h(row.CustomerName)}</td>
        <td>${h(row.EmployeeName)}</td>
        <td class="num">${money(row.AskingPrice)}</td>
        <td class="num">${money(row.Amount)}</td>
        <td class="num">${money(Number(row.AskingPrice) - Number(row.Amount))}</td>
        <td class="row-actions">
          <form method="post" action="/staff/approvals/${row.ApprovalID}/approve" class="inline">
            ${csrfField(ctx)}
            <input type="hidden" name="decision" value="approve">
            <button class="btn btn-primary btn-sm" type="submit">Approve</button>
          </form>
          <form method="post" action="/staff/approvals/${row.ApprovalID}/reject" class="inline">
            ${csrfField(ctx)}
            <input type="hidden" name="decision" value="reject">
            <button class="btn btn-danger btn-sm" type="submit">Reject</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');
  const decidedRows = (seesApprovals ? decided : [])
    .map(
      (row) => `<tr>
        <td><strong>${h(row.Brand)} ${h(row.Model)}</strong><div class="muted small">${ui.stockNo(row.CarID)}</div></td>
        <td>${h(row.CustomerName)}</td>
        <td>${h(row.EmployeeName)}</td>
        <td class="num">${money(row.Amount)}</td>
        <td>${row.Status === 'Approved' ? '<span class="pill pill-available">Approved</span>' : '<span class="pill pill-cancelled">Rejected</span>'}</td>
        <td>${h(row.DecidedByName || '—')}</td>
        <td class="muted small">${h(fmtWallDateTime(row.DecidedAt))}</td>
      </tr>`,
    )
    .join('');

  const approvalCard = approvals.length
    ? `<section class="card">
        <div class="card-head"><h2>Discounts waiting for you</h2><span class="muted small">${approvals.length}</span></div>
        <p class="muted small">A sale whose discount went past the limit waits here. Approving writes the sale with the numbers the salesperson offered.</p>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Car</th><th>Customer</th><th>Salesperson</th><th class="num">Asking price</th><th class="num">Offered</th><th class="num">Discount</th><th></th></tr></thead>
            <tbody>${approvalRows}</tbody>
          </table>
        </div>
        ${
          decidedRows
            ? `<h3 class="sub-head">Discounts already decided</h3>
        <p class="muted small">Who said yes or no, and when. The same line is in the activity log.</p>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Car</th><th>Customer</th><th>Salesperson</th><th class="num">Offered</th><th>Decision</th><th>Decided by</th><th>When</th></tr></thead>
            <tbody>${decidedRows}</tbody>
          </table>
        </div>`
            : ''
        }
      </section>`
    : decidedRows
      ? `<section class="card">
        <div class="card-head"><h2>Discounts already decided</h2><span class="muted small">${decided.length}</span></div>
        <p class="muted small">Who said yes or no, and when. The same line is in the activity log.</p>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Car</th><th>Customer</th><th>Salesperson</th><th class="num">Offered</th><th>Decision</th><th>Decided by</th><th>When</th></tr></thead>
            <tbody>${decidedRows}</tbody>
          </table>
        </div>
      </section>`
      : '';

  const body = `
  ${approvalCard}
  ${
    requests.length
      ? `<section class="card">
          <div class="card-head"><h2>Purchase requests waiting for confirmation</h2><span class="muted small">${requests.length}</span></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Requested</th><th>Car</th><th>Customer</th><th>Branch</th><th>Payment</th><th class="num">Amount</th><th></th></tr></thead>
              <tbody>${requestRows}</tbody>
            </table>
          </div>
          <p class="field-hint">Confirming a request records the sale, creates the contract and the invoice, and marks the car as sold.</p>
        </section>`
      : ''
  }
  <div class="card">
    <div class="card-head"><h2>Sales</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Date</th><th>Car</th><th>Customer</th><th>Sold by</th><th>Payment</th><th class="num">Amount</th>${commissionColumn ? '<th class="num">Commission</th>' : ''}<th></th></tr></thead>
        <tbody>${saleRows}</tbody>
      </table>
    </div>
    ${
      commissionColumn
        ? `<p class="field-hint">Commission is 1.5% of the sale value. The owner sees every line; a salesperson sees only their own.</p>`
        : ''
    }
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Sales',
      subtitle: 'Contracts, invoices and purchase requests',
      body,
      active: '/staff/sales',
      actions: `<a class="btn btn-primary" href="/staff/sales/new">${icon('plus')} Record a sale</a>`,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * 153: the sale timeline
 *
 * Every step of one sale in the order it happened - the test drive, the
 * request, the sale itself, the car taken in, the money - each with the person
 * whose name is on that row, not a guess from a log line.
 * ------------------------------------------------------------------------- */

function salePage(ctx) {
  const db = ctx.db;
  const sale = db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, c.Year, c.Color, c.VIN, c.Price AS AskingPrice, b.Name AS BranchName,
              cu.Name AS CustomerName, cu.Phone AS CustomerPhone, cu.Email AS CustomerEmail,
              e.Name AS EmployeeName, t.Brand AS TradeBrand, t.Model AS TradeModel,
              t.ModelYear AS TradeYear, t.Value AS TradeValue, t.Plate AS TradePlate,
              v.Name AS VoidedByName
       FROM Sale s
       LEFT JOIN Employee v ON v.EmployeeID = s.VoidedBy
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID
       JOIN Employee e ON e.EmployeeID = s.EmployeeID
       LEFT JOIN SaleTradeIn t ON t.SaleID = s.SaleID
       WHERE s.SaleID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!findCarInScope(ctx, sale.CarID)) return ctx.forbidden();

  const steps = [];
  const add = (at, title, who, parts) => {
    if (at) steps.push({ at: String(at), title, who: who || '', parts: (parts || []).filter(Boolean) });
  };

  const drives = db
    .prepare(
      `SELECT * FROM TestDrive WHERE CarID = ? AND CustomerID = ? ORDER BY DriveDate`,
    )
    .all(sale.CarID, sale.CustomerID);
  for (const drive of drives) {
    add(drive.DriveDate, 'Test drive', sale.CustomerName, [driveStatusLabel(drive.Status)]);
  }

  const requests = db
    .prepare(
      `SELECT r.*, e.Name AS EmployeeName FROM PurchaseRequest r
       LEFT JOIN Employee e ON e.EmployeeID = r.EmployeeID
       WHERE r.CarID = ? AND r.CustomerID = ? ORDER BY r.RequestedAt`,
    )
    .all(sale.CarID, sale.CustomerID);
  for (const request of requests) {
    add(request.RequestedAt, 'Purchase request', request.EmployeeName, [request.Status, money(request.Amount)]);
  }

  add(sale.SaleDate, 'Sale recorded', sale.EmployeeName, [money(sale.Amount), sale.PaymentMethod]);

  if (sale.TradeBrand) {
    add(sale.SaleDate, 'Trade-in received', sale.EmployeeName, [
      `${sale.TradeBrand} ${sale.TradeModel} ${sale.TradeYear}`,
      sale.TradePlate,
      money(sale.TradeValue),
    ]);
  }

  const payments = db
    .prepare(
      `SELECT p.*, e.Name AS ReviewerName FROM Payment p
       LEFT JOIN Employee e ON e.EmployeeID = p.ReviewedBy
       WHERE p.SaleID = ? ORDER BY p.CreatedAt`,
    )
    .all(sale.SaleID);
  for (const payment of payments) {
    add(payment.CreatedAt, 'Payment', payment.ReviewerName, [payment.Method, money(payment.Amount), payment.Status]);
  }

  const cancelled = db
    .prepare(
      `SELECT c.*, e.Name AS CancelledByName FROM SaleCancellation c
       LEFT JOIN Employee e ON e.EmployeeID = c.CancelledBy
       WHERE c.CarID = ? AND c.CustomerID = ? ORDER BY c.CancelledAt DESC LIMIT 1`,
    )
    .get(sale.CarID, sale.CustomerID);
  if (cancelled) {
    add(cancelled.CancelledAt, 'Sale cancelled', cancelled.CancelledByName, [cancelled.Reason, cancelled.Note]);
  }

  steps.sort((a, b) => a.at.localeCompare(b.at));
  const items = steps
    .map(
      (step) => `<li class="timeline-item">
        <span class="timeline-dot"></span>
        <div>
          <p><strong>${h(step.title)}</strong> <span class="muted small">${fmtDateTime(step.at)}${step.who ? ` &middot; ${h(step.who)}` : ''}</span></p>
          ${step.parts.length ? `<p class="muted">${step.parts.map((part) => `<span>${h(part)}</span>`).join(' &middot; ')}</p>` : ''}
        </div>
      </li>`,
    )
    .join('');

  const voidNotice = sale.VoidedAt
    ? `<div class="card">
        <div class="card-head"><h2>This sale is voided</h2></div>
        <p><strong>${h(sale.VoidReason || '')}</strong></p>
        ${sale.VoidNote ? `<p class="muted">${h(sale.VoidNote)}</p>` : ''}
        <p class="muted small">${fmtDateTime(sale.VoidedAt)}${sale.VoidedByName ? ` &middot; ${h(sale.VoidedByName)}` : ''}</p>
      </div>`
    : '';

  /* 164: a sale under the asking price says so, with the difference in money
     and as a share, so a discount is visible on the sale itself and not only
     in someone's memory of the negotiation. */
  const asking = Number(sale.AskingPrice || 0);
  const gap = belowAsking(sale);
  const belowNotice =
    !sale.VoidedAt && asking > 0 && gap > 0.5
      ? `<div class="card below-asking">
        <div class="card-head"><h2>Sold below the asking price</h2><span class="pill pill-reserved">${h(`${Math.round((gap / asking) * 100)}% off`)}</span></div>
        <p>Sold ${money(gap)} below the asking price of ${money(asking)}</p>
        <p class="muted small">That is ${Math.round((gap / asking) * 100)}% off the asking price</p>
      </div>`
      : '';

  const body = `
  ${voidNotice}
  ${belowNotice}
  <div class="stat-row">
    <div class="stat"><span class="stat-label">Amount</span><strong>${money(sale.Amount)}</strong></div>
    <div class="stat"><span class="stat-label">Sold by</span><strong>${h(sale.EmployeeName)}</strong></div>
    <div class="stat"><span class="stat-label">Branch</span><strong>${h(sale.BranchName)}</strong></div>
  </div>
  <div class="card">
    <div class="card-head"><h2>${h(sale.Brand)} ${h(sale.Model)} ${sale.Year}</h2></div>
    <p class="muted">${h(sale.Color)} &middot; ${ui.stockNo(sale.CarID)}${sale.VIN ? ` &middot; ${h(sale.VIN)}` : ''}</p>
    <p>${h(sale.CustomerName)} &middot; ${ui.phoneText(sale.CustomerPhone)} &middot; ${h(sale.CustomerEmail)}</p>
  </div>
  <div class="card">
    <div class="card-head"><h2>Every step</h2></div>
    <p class="muted small">What happened on this sale, in order, and whose name is on each step.</p>
    <ul class="timeline">${items || '<li class="muted">Nothing recorded yet.</li>'}</ul>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: `Sale #${sale.SaleID}`,
      subtitle: `${sale.Brand} ${sale.Model} - ${sale.CustomerName}`,
      body,
      active: '/staff/sales',
      actions: sale.VoidedAt
        ? '<a class="btn btn-ghost" href="/staff/sales">All sales</a>'
        : `<a class="btn btn-ghost" href="/staff/sales/${sale.SaleID}/contract">Contract</a>
        <a class="btn btn-ghost" href="/staff/sales/${sale.SaleID}/invoice">Invoice</a>
        <a class="btn btn-ghost" href="/staff/sales/${sale.SaleID}/receipt">Receipt</a>
        <a class="btn btn-ghost" href="/staff/sales">All sales</a>`,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * 25: one car, one sale
 *
 * Two staff members can open the sale form for the same car at the same time.
 * A short claim, kept in memory for ten minutes, shows the second one who is
 * already selling it, and the insert itself only lands if the car is still
 * sellable, so even a race that slips past the claim cannot write two sales.
 * ------------------------------------------------------------------------- */

const SALE_CLAIMS = new Map();
const CLAIM_MINUTES = 10;

function claimCar(carId, user) {
  const now = Date.now();
  const existing = SALE_CLAIMS.get(carId);
  if (existing && existing.until > now && existing.employeeId !== Number(user.id)) {
    return { mine: false, ...existing };
  }
  const claim = { employeeId: Number(user.id), name: user.name, until: now + CLAIM_MINUTES * 60 * 1000 };
  SALE_CLAIMS.set(carId, claim);
  return { mine: true, ...claim };
}

function activeClaim(carId) {
  const claim = SALE_CLAIMS.get(carId);
  if (!claim) return null;
  if (claim.until <= Date.now()) {
    SALE_CLAIMS.delete(carId);
    return null;
  }
  return claim;
}

function saleNew(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const preselected = Number(ctx.query.car) || '';
  let sql = "SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.Status = 'Available'";
  const params = [];
  if (branchId) {
    sql += ' AND c.BranchID = ?';
    params.push(branchId);
  }
  sql += ' ORDER BY c.Brand, c.Model';
  const cars = db.prepare(sql).all(...params);
  const preselectedCar = cars.find((car) => car.CarID === preselected);
  const claim = preselectedCar ? claimCar(preselectedCar.CarID, ctx.user) : null;

  const carOptions = cars.map((car) => ({
    value: car.CarID,
    label: `${car.Brand} ${car.Model} ${car.Year} - ${money(car.Price)} (${car.BranchName})`,
    price: car.Price,
  }));

  const body = `
  ${claim && !claim.mine ? `<section class="card claim-warning">
    <p class="claim-title">الموظف ${h(claim.name)} بيبيع العربية دي دلوقتي</p>
    <p class="muted small">الحجز بيخلص بعد ${CLAIM_MINUTES} دقايق. لو خلص، اختار العربية تاني بعد شوية؛ ولو البيع تم خلاص مش هتلاقيها في القايمة.</p>
  </section>` : ''}
  <form method="post" action="/staff/sales" class="card form-card">
    ${csrfField(ctx)}
    ${cars.length ? '' : '<p class="field-error">There are no available cars to sell right now.</p>'}
    <div class="form-grid">
      <label class="field">
        <span class="field-label">Car</span>
        <select class="input" name="carId" data-car-select>
          ${carOptions
            .map(
              (option) =>
                `<option value="${option.value}" data-price="${option.price}"${preselectedCar && preselectedCar.CarID === option.value ? ' selected' : ''}>${h(option.label)}</option>`,
            )
            .join('')}
        </select>
      </label>
      ${ui.selectField({
        label: 'Customer',
        name: 'customerId',
        value: '',
        options: customers(db).map((customer) => ({ value: customer.CustomerID, label: `${customer.Name} - ${customer.Email}` })),
      })}
      ${ui.textField({
        label: 'Amount (EGP)',
        name: 'amount',
        value: preselectedCar ? preselectedCar.Price : carOptions.length ? carOptions[0].price : '',
        placeholder: '1150000',
        attrs: 'data-amount-input',
      })}
      ${ui.selectField({ label: 'Payment method', name: 'paymentMethod', value: 'Bank Transfer', options: PAYMENT_METHODS })}
    </div>
    <p class="field-hint">The amount starts at the list price and can be changed to record a discount.</p>
    <fieldset class="form-grid trade-in-block">
      <legend>Trade-in (optional)</legend>
      <p class="field-hint">A car the customer hands in as part of the deal. Leave the brand empty if there is none.</p>
      ${ui.textField({ label: 'Trade-in brand', name: 'tradeBrand', value: '' })}
      ${ui.textField({ label: 'Trade-in model', name: 'tradeModel', value: '' })}
      ${ui.textField({ label: 'Trade-in year', name: 'tradeYear', value: '', type: 'number', attrs: 'min="1990" max="2027"' })}
      ${ui.textField({ label: 'Plate', name: 'tradePlate', value: '' })}
      ${ui.textField({ label: 'Mileage (km)', name: 'tradeMileage', value: '', type: 'number', attrs: 'min="0"' })}
      ${ui.textField({ label: 'Agreed trade-in value (EGP)', name: 'tradeValue', value: '', type: 'number', attrs: 'min="0"' })}
    </fieldset>
    <div class="form-actions">
      <button class="btn btn-primary" type="submit" ${cars.length ? '' : 'disabled'}>Record sale</button>
      <a class="btn btn-ghost" href="/staff/sales">Cancel</a>
    </div>
  </form>
  <script>
    // Fill the amount with the list price of the chosen car.
    document.addEventListener('change', function (event) {
      if (!event.target.matches('[data-car-select]')) return;
      var option = event.target.options[event.target.selectedIndex];
      var price = option ? option.getAttribute('data-price') : null;
      var input = document.querySelector('[data-amount-input]');
      if (price && input) input.value = price;
    });
  </script>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Record a sale',
      subtitle: 'Creates the contract and the invoice and marks the car as sold',
      body,
      active: '/staff/sales',
    }),
  );
}

function saleCreate(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const carId = form.int('carId', 'Car', { min: 1 });
  const customerId = form.int('customerId', 'Customer', { min: 1 });
  const amount = form.money('amount', 'Amount', { min: 1, max: 100000000 });
  const paymentMethod = form.oneOf('paymentMethod', 'Payment method', PAYMENT_METHODS);

  const car = carId ? findCarInScope(ctx, carId) : null;
  const customer = customerId ? db.prepare('SELECT * FROM Customer WHERE CustomerID = ?').get(customerId) : null;
  if (!car) form.fail('carId', 'Choose a car from your branch.');
  if (!customer) form.fail('customerId', 'Choose a customer.');
  if (car && !['Available', 'Reserved'].includes(car.Status)) {
    form.fail('carId', `This car is ${car.Status.toLowerCase()} and cannot be sold.`);
  }
  const claim = carId ? activeClaim(carId) : null;
  if (claim && claim.employeeId !== Number(ctx.user.id)) {
    form.fail('carId', `الموظف ${claim.name} بيبيع العربية دي دلوقتي.`);
  }

  /* 148: a trade-in is all or nothing. A brand with no value, or a value with
     no car to go with it, is a half-filled form, not a deal. */
  const tradeBrand = form.text('tradeBrand', 'Trade-in brand', { required: false, max: 60 });
  const tradeModel = form.text('tradeModel', 'Trade-in model', { required: false, max: 80 });
  const tradeYear = form.int('tradeYear', 'Trade-in year', { required: false, min: 1990, max: 2027 });
  const tradePlate = form.text('tradePlate', 'Plate', { required: false, max: 30 });
  const tradeMileage = form.int('tradeMileage', 'Mileage', { required: false, min: 0, max: 900000 });
  const tradeValue = form.money('tradeValue', 'Agreed trade-in value', { required: false, min: 0, max: 100000000 });
  let tradeIn = null;
  if (tradeBrand || tradeModel || tradeValue) {
    if (!tradeBrand) form.fail('tradeBrand', 'A trade-in needs the car’s brand.');
    if (!tradeModel) form.fail('tradeModel', 'A trade-in needs the car’s model.');
    if (tradeYear === null) form.fail('tradeYear', 'A trade-in needs its model year.');
    if (tradeValue === null || !tradeValue) form.fail('tradeValue', 'A trade-in needs the agreed value.');
    if (tradeValue && amount && tradeValue > amount) {
      form.fail('tradeValue', 'The trade-in cannot be worth more than the car being sold.');
    }
    tradeIn = {
      brand: tradeBrand,
      model: tradeModel,
      modelYear: tradeYear,
      plate: tradePlate || null,
      mileage: tradeMileage || 0,
      value: tradeValue,
      note: null,
    };
  }

  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect('/staff/sales/new');
  }

  /* 165: a discount past the shop's limit is not the salesperson's to give. The
     manager decides, on the numbers that were actually offered, so the deal is
     stored as proposed and only becomes a sale when someone approves it. The
     owner does not need to approve his own sale. */
  const discount = discounts.checkDiscount(db, car.Price, amount);
  /* 507: the owner does not approve his own sale; everybody else's over-limit
     deal queues, a manager's included, because the queue is the control. */
  if (discount.over && ctx.user.role !== 'admin') {
    if (discount.mode === 'refuse') {
      ctx.flash(
        'error',
        `The discount is above the limit (${money(discount.limit)}). Lower it, or have the owner record the sale themselves.`,
      );
      return ctx.redirect(`/staff/sales/new?car=${carId}`);
    }
    const approval = db
      .prepare(
        `INSERT INTO DiscountApproval (CarID, CustomerID, EmployeeID, AskingPrice, Amount, PaymentMethod, TradeIn, Status, RequestedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
      )
      .run(carId, customerId, ctx.user.id, Number(car.Price), amount, paymentMethod, tradeIn ? JSON.stringify(tradeIn) : null, nowString());
    logUserActivity(
      db,
      ctx.user,
      'Discount sent for approval',
      `Car #${carId} at ${money(amount)} against a price of ${money(car.Price)}`,
    );
    ctx.flash(
      'success',
      `The sale went to the owner for approval (a discount of ${money(discount.gap)}). It does not count as a sale until the owner approves it.`,
    );
    void approval;
    return ctx.redirect('/staff/sales');
  }

  // Take the car before writing the sale: the update only lands while the car
  // is still sellable, so a second submit for the same car changes nothing.
  const taken = db
    .prepare("UPDATE Car SET Status = 'Sold' WHERE CarID = ? AND Status IN ('Available', 'Reserved')")
    .run(carId);
  if (taken.changes !== 1) {
    ctx.flash('error', 'العربية دي اتباعت من موظف تاني قبل لحظة. اختار عربية غيرها.');
    return ctx.redirect('/staff/sales');
  }

  const result = db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)')
    .run(carId, customerId, ctx.user.id, nowString(), amount, paymentMethod);
  SALE_CLAIMS.delete(carId);

  // 148: the car handed in as part of the deal, recorded beside the sale.
  if (tradeIn) {
    db.prepare(
      'INSERT INTO SaleTradeIn (SaleID, Brand, Model, ModelYear, Plate, Mileage, Value, Note, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(Number(result.lastInsertRowid), tradeIn.brand, tradeIn.model, tradeIn.modelYear, tradeIn.plate, tradeIn.mileage, tradeIn.value, tradeIn.note, nowString());
  }

  // A sold car cannot keep a test drive booking or a pending request.
  db.prepare("UPDATE TestDrive SET Status = 'Cancelled' WHERE CarID = ? AND Status IN ('Pending', 'Confirmed')").run(carId);
  db.prepare("UPDATE PurchaseRequest SET Status = 'Cancelled' WHERE CarID = ? AND Status = 'Pending'").run(carId);
  db.prepare('UPDATE Car SET HoldUntil = NULL, HoldCustomerID = NULL WHERE CarID = ?').run(carId);
  refreshCarStatus(db, carId);
  logUserActivity(
    db,
    ctx.user,
    'Sale recorded',
    `Sale #${Number(result.lastInsertRowid)}: ${car.Brand} ${car.Model} to ${customer.Name} for EGP ${Number(amount).toLocaleString('en-US')}`,
  );
  ctx.flash('success', 'Sale recorded. The contract and the invoice are ready.');
  return ctx.redirect('/staff/sales');
}

/* ---------------------------------------------------------------------------
 * 165: the manager's yes
 *
 * A sale whose discount went past the shop's limit waits here. Approving writes
 * the sale with the numbers that were proposed, so nothing is retyped; rejecting
 * leaves the car where it is and keeps the reason on the record.
 * ------------------------------------------------------------------------- */
function approvalDecide(ctx) {
  const db = ctx.db;
  /* 507: the owner's call, 23 Dec - a manager approves too, and the yes is
     written to the activity log with their name on it. */
  if (ctx.user.role !== 'admin' && ctx.user.role !== 'manager') {
    ctx.flash('error', 'الموافقة على الخصم شغل صاحب المعرض أو المدير.');
    return ctx.redirect('/staff/sales');
  }
  const approval = db.prepare('SELECT * FROM DiscountApproval WHERE ApprovalID = ?').get(Number(ctx.params.id));
  if (!approval) return ctx.notFound();
  /* 507: nobody approves their own discount. A manager can say yes to the
     desk's deals, and their own goes to the owner - otherwise the queue is a
     formality and the trail says nothing. */
  if (ctx.user.role === 'manager' && Number(approval.EmployeeID) === Number(ctx.user.id)) {
    ctx.flash('error', 'مينفعش توافق على خصم انت اللي طلبته. صاحب المعرض هو اللي يوافق عليه.');
    return ctx.redirect('/staff/sales');
  }
  if (approval.Status !== 'Pending') {
    ctx.flash('error', 'الطلب ده اتحسم قبل كده.');
    return ctx.redirect('/staff/sales');
  }
  const decision = String((ctx.body && ctx.body.decision) || '').toLowerCase() === 'reject' ? 'reject' : 'approve';
  const note = String((ctx.body && ctx.body.note) || '').slice(0, 300);

  if (decision === 'reject') {
    db.prepare("UPDATE DiscountApproval SET Status = 'Rejected', DecidedBy = ?, DecidedAt = ?, Note = ? WHERE ApprovalID = ?").run(
      ctx.user.id,
      nowString(),
      note || null,
      approval.ApprovalID,
    );
    logUserActivity(db, ctx.user, 'Discount rejected', `Approval #${approval.ApprovalID}, car #${approval.CarID}`);
    ctx.flash('success', 'الخصم اترفض، والعربية رجعت متاحة زي ما كانت.');
    return ctx.redirect('/staff/sales');
  }

  // The car has to still be sellable: someone else may have sold it while the
  // manager was thinking, and an approved discount is not a claim on a car.
  const taken = db
    .prepare("UPDATE Car SET Status = 'Sold' WHERE CarID = ? AND Status IN ('Available', 'Reserved')")
    .run(approval.CarID);
  if (taken.changes !== 1) {
    ctx.flash('error', 'العربية دي مش متاحة للبيع دلوقتي، فمينفعش نوافق على الخصم.');
    return ctx.redirect('/staff/sales');
  }

  const sale = db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)')
    .run(approval.CarID, approval.CustomerID, approval.EmployeeID, nowString(), approval.Amount, approval.PaymentMethod);
  const saleId = Number(sale.lastInsertRowid);

  if (approval.TradeIn) {
    let tradeIn = null;
    try {
      tradeIn = JSON.parse(approval.TradeIn);
    } catch {
      tradeIn = null;
    }
    if (tradeIn && tradeIn.brand) {
      db.prepare(
        'INSERT INTO SaleTradeIn (SaleID, Brand, Model, ModelYear, Plate, Mileage, Value, Note, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(saleId, tradeIn.brand, tradeIn.model, tradeIn.modelYear, tradeIn.plate || null, tradeIn.mileage || 0, tradeIn.value, tradeIn.note || null, nowString());
    }
  }

  db.prepare("UPDATE TestDrive SET Status = 'Cancelled' WHERE CarID = ? AND Status IN ('Pending', 'Confirmed')").run(approval.CarID);
  db.prepare("UPDATE PurchaseRequest SET Status = 'Cancelled' WHERE CarID = ? AND Status = 'Pending'").run(approval.CarID);
  db.prepare('UPDATE Car SET HoldUntil = NULL, HoldCustomerID = NULL WHERE CarID = ?').run(approval.CarID);
  refreshCarStatus(db, approval.CarID);
  db.prepare("UPDATE DiscountApproval SET Status = 'Approved', DecidedBy = ?, DecidedAt = ?, Note = ?, SaleID = ? WHERE ApprovalID = ?").run(
    ctx.user.id,
    nowString(),
    note || null,
    saleId,
    approval.ApprovalID,
  );
  logUserActivity(db, ctx.user, 'Discount approved', `Approval #${approval.ApprovalID} became sale #${saleId}`);
  ctx.flash('success', 'الموافقة اتسجلت، والبيعة اتحولت لعقد وفاتورة.');
  return ctx.redirect(`/staff/sales/${saleId}`);
}

function requestStatus(ctx) {
  const db = ctx.db;
  const request = db.prepare('SELECT * FROM PurchaseRequest WHERE PurchaseRequestID = ?').get(Number(ctx.params.id));
  if (!request) return ctx.notFound();
  const car = findCarInScope(ctx, request.CarID);
  if (!car) return ctx.forbidden();

  const next = String(ctx.body.status || '');
  if (request.Status !== 'Pending' || !['Confirmed', 'Cancelled'].includes(next)) {
    ctx.flash('error', 'Only a pending purchase request can be confirmed or cancelled.');
    return ctx.redirect('/staff/sales');
  }

  if (next === 'Cancelled') {
    db.prepare("UPDATE PurchaseRequest SET Status = 'Cancelled' WHERE PurchaseRequestID = ?").run(request.PurchaseRequestID);
    refreshCarStatus(db, request.CarID);
    logUserActivity(db, ctx.user, 'Purchase request cancelled', `Request #${request.PurchaseRequestID} for car #${request.CarID}`);
    ctx.flash('success', 'Purchase request cancelled. The car is available again.');
    return ctx.redirect('/staff/sales');
  }

  if (car.Status !== 'Reserved') {
    ctx.flash('error', 'This car cannot be sold right now.');
    return ctx.redirect('/staff/sales');
  }

  // Confirming the request turns it into a real sale.
  const sale = db
    .prepare('INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)')
    .run(request.CarID, request.CustomerID, ctx.user.id, nowString(), request.Amount, request.PaymentMethod);
  db.prepare("UPDATE PurchaseRequest SET Status = 'Confirmed', SaleID = ? WHERE PurchaseRequestID = ?").run(
    Number(sale.lastInsertRowid),
    request.PurchaseRequestID,
  );
  db.prepare("UPDATE TestDrive SET Status = 'Cancelled' WHERE CarID = ? AND Status IN ('Pending', 'Confirmed')").run(request.CarID);
  refreshCarStatus(db, request.CarID);
  logUserActivity(db, ctx.user, 'Purchase request confirmed', `Sale #${Number(sale.lastInsertRowid)} for car #${request.CarID}`);
  ctx.flash('success', 'Purchase confirmed. The car is sold and the contract is ready.');
  return ctx.redirect('/staff/sales');
}

/* ---------------------------------------------------------------------------
 * Maintenance
 * ------------------------------------------------------------------------- */

/* 207: a job moves through the shop, and one of the places it sits is waiting for
   parts. From there it goes back to the bay or straight to done, and a finished
   job does not move again. */
const JOB_TRANSITIONS = {
  Scheduled: ['In Progress', 'Waiting for parts', 'Completed', 'Cancelled'],
  'In Progress': ['Waiting for parts', 'Completed', 'Cancelled'],
  'Waiting for parts': ['In Progress', 'Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

/* 217: the warranty a job carries, worked out from the day it was finished. A job
   that is not finished yet has nothing to warrant. */
function warrantyRow(job) {
  const until = warrantyUntil(job);
  if (!until) return null;
  const months = Number(job.WarrantyMonths);
  return `${months} ${months === 1 ? 'month' : 'months'} - until ${time.formatDate(until)}`;
}

function warrantyUntil(job) {
  const months = Number(job.WarrantyMonths || 0);
  if (!months || job.ServiceStatus !== 'Completed' || !job.StatusUpdatedAt) return null;
  const finished = new Date(String(job.StatusUpdatedAt).replace(' ', 'T'));
  if (Number.isNaN(finished.getTime())) return null;
  const until = new Date(finished.getTime());
  until.setMonth(until.getMonth() + months);
  return until;
}

/* 215: how long a job has sat in the state it is in now. The wording matches the
   "12 min ago" family the activity log already uses, so the dictionary covers it. */
const OPEN_JOB_STATUSES = ['Scheduled', 'In Progress', 'Waiting for parts'];

function elapsedSince(stamp, now = Date.now()) {
  const then = Date.parse(stamp);
  if (!Number.isFinite(then)) return null;
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

/* 220: the cars that will want servicing in the next month, so the workshop can
   ring them before they ring us. A car is on the list when its interval runs out
   inside the window, or when it is already due. */
/* 221: the car's service book, printed for the glovebox. Every finished visit,
   oldest first, with what was done, what was fitted, who did it and the warranty
   that visit carries. */
function carServiceBook(ctx) {
  const db = ctx.db;
  const car = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ? AND c.DeletedAt IS NULL`,
    )
    .get(Number(ctx.params.id));
  if (!car) return ctx.notFound();
  const branchId = scopeBranch(ctx);
  if (branchId && Number(branchId) !== Number(car.BranchID)) return ctx.notFound();

  const visits = db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.ServiceDate, m.Mileage, m.Description, m.Cost,
              m.WarrantyMonths, m.WarrantyRepair, COALESCE(st.Status, 'Completed') AS Status,
              tech.Name AS TechnicianName
       FROM Maintenance m
       LEFT JOIN ServiceStatus st ON st.MaintenanceID = m.MaintenanceID
       LEFT JOIN Technician tech ON tech.TechnicianID = m.TechnicianID
       WHERE m.CarID = ? AND COALESCE(st.Status, 'Completed') = 'Completed'
       ORDER BY m.ServiceDate ASC`,
    )
    .all(car.CarID);

  const entries = visits
    .map((visit) => {
      const parts = db
        .prepare('SELECT Description, Quantity FROM JobPart WHERE MaintenanceID = ? ORDER BY PartID')
        .all(visit.id);
      const warranty = warrantyUntil({ ...visit, ServiceStatus: 'Completed', StatusUpdatedAt: visit.ServiceDate });
      return `<div class="book-entry">
        <h3>${h(fmtWallDate(visit.ServiceDate))}${visit.Mileage ? ` &middot; <span dir="ltr">${h(Number(visit.Mileage).toLocaleString('en-US'))} km</span>` : ''}</h3>
        <p>${h(visit.Description)}</p>
        ${parts.length ? `<p class="muted small">${parts.map((part) => `${h(part.Description)} × ${h(String(part.Quantity))}`).join(' &middot; ')}</p>` : ''}
        <p class="muted small">${
          visit.TechnicianName ? `<span>Technician</span> <span>${h(visit.TechnicianName)}</span>` : ''
        }${
          warranty ? ` &middot; <span>${h(`${visit.WarrantyMonths} months - until ${time.formatDate(warranty)}`)}</span>` : ''
        }</p>
      </div>`;
    })
    .join('');

  const body = `
  <div class="sheet book">
    <header class="sheet-head">
      <div>
        <p class="sheet-brand">Auto Hub</p>
        <p class="muted small"><span>${h(car.BranchName)}</span> &middot; <span dir="ltr">${h(car.BranchPhone)}</span></p>
      </div>
      <div class="sheet-stock"><span>Service book</span> <strong dir="ltr">${ui.stockNo(car.CarID)}</strong></div>
    </header>
    <h1 class="sheet-title">${h(car.Brand)} ${h(car.Model)} ${h(car.Year)}</h1>
    <dl class="sheet-grid">
      <div><dt>Stock number</dt><dd>${ui.stockNo(car.CarID)}</dd></div>
      ${car.VIN ? `<div><dt>VIN</dt><dd dir="ltr">${h(car.VIN)}</dd></div>` : ''}
      <div><dt>Colour</dt><dd>${h(car.Color || '-')}</dd></div>
      <div><dt>Odometer</dt><dd>${car.Mileage ? `${h(Number(car.Mileage).toLocaleString('en-US'))} km` : '-'}</dd></div>
    </dl>
    <h2 class="sheet-job-title">Visits</h2>
    <div class="book-visits">${entries || '<p class="muted small">No completed visit on this car yet.</p>'}</div>
    <footer class="sheet-foot">
      <p><span>Address</span> <bdi class="sheet-address">${h(car.BranchLocation)}</bdi></p>
      <p class="muted small"><span>Printed on</span> <span class="sheet-date">${h(fmtDate(new Date()))}</span></p>
    </footer>
    <p class="sheet-actions"><button class="btn btn-primary" type="button" data-print>Print this service book</button></p>
  </div>`;

  // The book prints on its own page, the way the job card does: a sheet inside
  // the staff layout drags the navigation and the branch picker onto the paper.
  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  return ctx.html(`<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${h(`${lang === 'ar' ? translateText('Service book') : 'Service book'} \u00b7 ${car.Brand} ${car.Model}`)} &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css?v=${ui.assetVersion}">
</head>
<body class="sheet-page">${body}
<p class="sheet-actions no-print"><a class="btn btn-ghost" href="/staff/cars/${car.CarID}/edit">Back to the car</a></p>
<script src="/assets/app.js?v=${ui.assetVersion}" defer></script>
</body>
</html>`);
}

/* 228: the parts shelf. A workshop counts what it has before it promises a repair,
   so the count is a page of its own, per branch, with a way to correct it. */
function partsStock(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const rows = db
    .prepare(
      `SELECT p.PartID, p.Name, p.Stock, p.UnitPrice, p.ReorderLevel, b.Name AS BranchName
       FROM Part p JOIN Branch b ON b.BranchID = p.BranchID
       ${branchId ? 'WHERE p.BranchID = ?' : ''}
       ORDER BY (p.Stock <= p.ReorderLevel) DESC, p.Stock ASC, p.Name`,
    )
    .all(...(branchId ? [branchId] : []));
  const total = rows.reduce((sum, row) => sum + Number(row.Stock), 0);
  /* 229: a part at or under its reorder level is a part somebody has to order. The
     list puts them first, and the count of them sits above the table so the page
     answers "is anything short?" before it answers anything else. */
  const low = rows.filter((row) => Number(row.Stock) <= Number(row.ReorderLevel));
  const lowNote = low.length
    ? `<p class="due-note">${h(`${low.length} part${low.length === 1 ? '' : 's'} at or below the reorder level`)}</p>`
    : '';
  const table = `<div class="table-wrap"><table class="data">
    <thead><tr><th>Part</th><th>Branch</th><th class="num">In stock</th><th class="num">Reorder at</th><th class="num">Unit price</th><th></th></tr></thead>
    <tbody>${
      rows.length
        ? rows
            .map(
              (row) => `<tr>
        <td>${h(row.Name)}${Number(row.Stock) <= Number(row.ReorderLevel) ? ` <span class="pill">${h('Low')}</span>` : ''}</td>
        <td>${h(row.BranchName)}</td>
        <td class="num">${row.Stock}</td>
        <td class="num">${row.ReorderLevel}</td>
        <td class="num">${money(row.UnitPrice)}</td>
        <td class="row-actions"><form method="post" action="/staff/parts/${row.PartID}/stock" class="inline">
          ${csrfField(ctx)}
          <input class="input input-sm" type="text" inputmode="numeric" data-number name="stock" value="${row.Stock}" aria-label="Count" style="width:80px">
          <button class="btn btn-ghost btn-sm" type="submit">Save count</button>
        </form></td>
      </tr>`,
            )
            .join('')
        : '<tr><td colspan="6">No parts on the shelf yet.</td></tr>'
    }</tbody>
    ${rows.length ? `<tfoot><tr><td colspan="2">Parts on the shelf</td><td class="num"><strong>${total}</strong></td><td colspan="3"></td></tr></tfoot>` : ''}
  </table></div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Parts stock',
      subtitle: 'What the shelf holds, and what it is worth',
      body: `<section class="card"><div class="card-head"><h2>Parts</h2>${lowNote}</div>${table}</section>
      <section class="card"><div class="card-head"><h2>Add a part</h2></div>
        <form method="post" action="/staff/parts" class="form-row">
          ${csrfField(ctx)}
          <label class="field"><span>Part</span><input class="input" type="text" name="name" maxlength="120" required></label>
          <label class="field"><span>In stock</span><input class="input" type="text" inputmode="numeric" data-number name="stock" value="0" required></label>
          <label class="field"><span>Unit price</span><input class="input" type="text" inputmode="numeric" data-number name="unitPrice" value="0" required></label>
          <label class="field"><span>Reorder at</span><input class="input" type="text" inputmode="numeric" data-number name="reorderLevel" value="3" required></label>
          <button class="btn btn-primary" type="submit">Add the part</button>
        </form>
      </section>`,
      active: '/staff/parts',
      actions: '<a class="btn btn-ghost" href="/staff/scan">Scan a job card</a>',
    }),
  );
}

/** The count on the shelf, corrected by hand: a workshop counts stock, it does not infer it. */
function partStockSave(ctx) {
  const db = ctx.db;
  const part = db.prepare('SELECT * FROM Part WHERE PartID = ?').get(Number(ctx.params.id));
  if (!part) return ctx.notFound();
  const branchId = scopeBranch(ctx);
  if (branchId && Number(branchId) !== Number(part.BranchID)) return ctx.notFound();
  const stock = Number(String(ctx.body.stock || '').trim());
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
    ctx.flash('error', 'A stock count is a whole number, zero or more.');
    return ctx.redirect('/staff/parts');
  }
  db.prepare('UPDATE Part SET Stock = ? WHERE PartID = ?').run(stock, part.PartID);
  logUserActivity(db, ctx.user, 'Parts count corrected', `${part.Name}: ${part.Stock} -> ${stock}`);
  ctx.flash('success', 'The count was saved.');
  return ctx.redirect('/staff/parts');
}

function partAdd(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const branch = branchId || Number(ctx.body.branchId || 1);
  const name = String(ctx.body.name || '').trim().slice(0, 120);
  const stock = Number(String(ctx.body.stock || '0').trim());
  const unitPrice = Number(String(ctx.body.unitPrice || '0').trim());
  if (!name || !Number.isInteger(stock) || stock < 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
    ctx.flash('error', 'A part needs a name, a whole count and a price.');
    return ctx.redirect('/staff/parts');
  }
  const reorderLevel = Number(String(ctx.body.reorderLevel || '3').trim());
  db.prepare(
    'INSERT INTO Part (BranchID, Name, Stock, UnitPrice, ReorderLevel) VALUES (?, ?, ?, ?, ?) ON CONFLICT (BranchID, Name) DO UPDATE SET Stock = excluded.Stock, UnitPrice = excluded.UnitPrice, ReorderLevel = excluded.ReorderLevel',
  ).run(branch, name, stock, unitPrice, Number.isInteger(reorderLevel) && reorderLevel >= 0 ? reorderLevel : 3);
  logUserActivity(db, ctx.user, 'Part added to the shelf', `${name}: ${stock} at branch #${branch}`);
  ctx.flash('success', 'The part is on the shelf.');
  return ctx.redirect('/staff/parts');
}

function serviceReminders(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const days = 30;
  const now = new Date();
  const cars = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Mileage, c.BranchID, b.Name AS BranchName,
              cu.Name AS CustomerName, cu.Phone AS CustomerPhone
       FROM Car c
       JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN LiveSale s ON s.CarID = c.CarID
       LEFT JOIN Customer cu ON cu.CustomerID = s.CustomerID
       WHERE c.DeletedAt IS NULL AND cu.CustomerID IS NOT NULL${branchId ? ' AND c.BranchID = ?' : ''}
       GROUP BY c.CarID`,
    )
    .all(...(branchId ? [branchId] : []));

  const rows = [];
  for (const car of cars) {
    const due = serviceDue(db, car.CarID, now);
    if (!due || !due.since) continue;
    const dueOn = due.dueOn;
    const windowEnd = new Date(now.getTime() + days * 24 * 3600 * 1000);
    const insideWindow = dueOn ? dueOn <= windowEnd : false;
    if (!due.due && !insideWindow) continue;
    const daysLeft = dueOn ? Math.round((dueOn.getTime() - now.getTime()) / (24 * 3600 * 1000)) : null;
    rows.push({
      ...car,
      DueOn: dueOn,
      DaysLeft: daysLeft,
      Due: due.due,
      ByMileage: due.byMileage,
      IntervalKm: due.interval.km,
      IntervalMonths: due.interval.months,
    });
  }
  rows.sort((a, b) => (a.DueOn ? a.DueOn.getTime() : 0) - (b.DueOn ? b.DueOn.getTime() : 0));

  const table = `<div class="table-wrap">
    <table class="data">
      <thead><tr><th>Car</th><th>Customer</th><th>Phone</th><th>Branch</th><th>Due</th><th>Interval</th></tr></thead>
      <tbody>${
        rows.length
          ? rows
              .map(
                (row) => `<tr>
          <td><a href="/staff/cars/${row.CarID}/edit">${h(row.Brand)} ${h(row.Model)} ${h(row.Year)}</a> <span class="muted small">${ui.stockNo(row.CarID)}</span></td>
          <td>${h(row.CustomerName || '-')}</td>
          <td dir="ltr">${h(row.CustomerPhone || '-')}</td>
          <td>${h(row.BranchName)}</td>
          <td>${dueCell(row)}</td>
          <td>${h(`${Number(row.IntervalKm).toLocaleString('en-US')} km / ${row.IntervalMonths} months`)}</td>
        </tr>`,
              )
              .join('')
          : '<tr><td colspan="6">No car is due in the next month.</td></tr>'
      }</tbody>
    </table>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Service reminders',
      subtitle: `Cars due in the next ${days} days`,
      body: `<section class="card"><div class="card-head"><h2>Due in the next ${days} days</h2></div>${table}</section>`,
      active: '/staff/reminders',
      actions: '<a class="btn btn-ghost" href="/staff/maintenance">Service jobs</a>',
    }),
  );
}

/* ---------------------------------------------------------------------------
 * 445: the parts counter scans a job card.
 *
 * A hand scanner is a keyboard that types the code and presses Enter, so the
 * page is a form with one field: it works with the scanner, with a phone's
 * camera where the browser can read a barcode, and with somebody typing the
 * number off a soggy card. The code on the card is the job's own number, so a
 * scan lands on the job card the number belongs to - and a number from another
 * branch is refused exactly like a job that does not exist, because a manager's
 * scope applies to the paperwork as much as to the list.
 * ------------------------------------------------------------------------- */
function scanPage(ctx) {
  const raw = typeof ctx.query.code === 'string' ? ctx.query.code.trim() : '';
  let problem = '';
  if (raw) {
    const digits = (raw.match(/\d+/) || [''])[0];
    const id = digits ? Number(digits) : NaN;
    const job = Number.isFinite(id)
      ? ctx.db
          .prepare(
            `SELECT m.MaintenanceID, c.BranchID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID WHERE m.MaintenanceID = ?`,
          )
          .get(id)
      : null;
    const branchId = scopeBranch(ctx);
    if (job && (!branchId || Number(branchId) === Number(job.BranchID))) {
      return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
    }
    problem = `No job with the number "${raw}" in this branch.`;
  }

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Scan a job card',
      subtitle: 'The barcode on the card, straight to the job',
      body: `<section class="card scan-card" data-scan>
        <div class="card-head"><h2>Scan a job card</h2></div>
        <p class="muted">Point the scanner at the barcode and it lands here by itself, or type the number from the card.</p>
        ${problem ? `<p class="action-note action-note-warn" role="alert">${h(problem)}</p>` : ''}
        <form method="get" action="/staff/scan" class="form-row">
          <label class="field"><span>Job number</span>
            <input class="input" type="text" name="code" value="${h(raw)}" dir="ltr" autocomplete="off" autofocus required placeholder="JOB-00001">
          </label>
          <button class="btn btn-primary" type="submit">Open the job</button>
        </form>
        <p class="scan-camera" hidden><button class="btn btn-ghost" type="button" data-scan-camera>Use the camera</button>
          <span class="muted small" data-scan-note></span></p>
      </section>`,
      active: '/staff/parts',
      actions: '<a class="btn btn-ghost" href="/staff/parts">Parts stock</a>',
    }),
  );
}

/** A due date, or the word for a car already past it. */
function dueCell(row) {
  if (row.Due && row.ByMileage) return `${h(time.formatDate(row.DueOn))} <span class="pill">${h('Due now')}</span>`;
  if (row.Due) return `${h(time.formatDate(row.DueOn))} <span class="pill">${h('Due now')}</span>`;
  return h(time.formatDate(row.DueOn));
}

function maintenanceList(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const status = typeof ctx.query.status === 'string' ? ctx.query.status : '';
  let sql = `SELECT m.*, COALESCE(s.Status, 'Scheduled') AS ServiceStatus, c.Brand, c.Model, c.Year,
                    cu.Name AS CustomerName, b.Name AS BranchName
             FROM Maintenance m
             LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
             JOIN Car c ON c.CarID = m.CarID
             JOIN Customer cu ON cu.CustomerID = m.CustomerID
             JOIN Branch b ON b.BranchID = c.BranchID
             WHERE 1 = 1`;
  const params = [];
  if (branchId) {
    sql += ' AND c.BranchID = ?';
    params.push(branchId);
  }
  if (status) {
    sql += " AND COALESCE(s.Status, 'Scheduled') = ?";
    params.push(status);
  }
  sql += ' ORDER BY m.ServiceDate DESC';
  const jobs = db.prepare(sql).all(...params);

  const rows = jobs.length
    ? jobs
        .map((job) => {
          const actions = (JOB_TRANSITIONS[job.ServiceStatus] || [])
            .map((next) => {
              if (next === 'Completed') {
                return `<form method="post" action="/staff/maintenance/${job.MaintenanceID}/status" class="inline">
                  ${csrfField(ctx)}
                  <input type="hidden" name="status" value="Completed">
                  <input class="input input-sm" type="text" inputmode="numeric" data-number name="cost" value="${Math.round(job.Cost)}" aria-label="Total cost (parts included)" title="Total cost (parts included)" style="width:110px">
                  <input class="input input-sm" type="text" inputmode="numeric" data-number name="mileage" value="${job.Mileage || ''}" placeholder="km" aria-label="Odometer" style="width:96px">
                  <input class="input input-sm" type="text" name="closingNote" maxlength="600" placeholder="What was done" aria-label="What was done" required style="width:200px">
                  <button class="btn btn-primary btn-sm" type="submit">Complete</button>
                </form>`;
              }
              return `<form method="post" action="/staff/maintenance/${job.MaintenanceID}/status" class="inline">
                ${csrfField(ctx)}
                <input type="hidden" name="status" value="${h(next)}">
                <button class="btn ${next === 'Cancelled' ? 'btn-danger' : 'btn-ghost'} btn-sm" type="submit">${h(next)}</button>
              </form>`;
            })
            .join('');
          return `<tr>
            <td>${h(fmtWallDateTime(job.ServiceDate))}</td>
            <td><strong>${h(job.Brand)} ${h(job.Model)}</strong><div class="muted small">${ui.stockNo(job.CarID)}</div></td>
            <td>${h(job.CustomerName)}</td>
            <td>${h(job.Description)}</td>
            <td>${h(job.BranchName)}</td>
            <td>${statusPill(job.ServiceStatus)}</td>
            <td class="num">${money(job.Cost)}</td>
            <td class="row-actions"><a class="btn btn-ghost btn-sm" href="/staff/maintenance/${job.MaintenanceID}/card">Job card</a>${actions || '<span class="muted small">No action</span>'}</td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="8" class="muted">No service jobs.</td></tr>`;

  const body = `
  <form class="toolbar" method="get" action="/staff/maintenance">
    <select class="input" name="status" aria-label="Status">
      <option value="">All statuses</option>
      ${['Scheduled', 'In Progress', 'Completed', 'Cancelled'].map((value) => `<option value="${h(value)}"${status === value ? ' selected' : ''}>${h(value)}</option>`).join('')}
    </select>
    <button class="btn btn-ghost" type="submit">Filter</button>
    <span class="muted small">${jobs.length} jobs</span>
  </form>
  <div class="card">
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>When</th><th>Car</th><th>Customer</th><th>Work</th><th>Branch</th><th>Status</th><th class="num">Cost</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
  <p class="muted small">A car is "In Maintenance" while a job is scheduled or in progress, and goes back to its previous status when the job is completed.</p>`;

  return ctx.html(
    ui.staffLayout(ctx, { title: 'Maintenance', subtitle: 'Workshop jobs and service history', body, active: '/staff/maintenance' }),
  );
}

/**
 * 203: the job card a technician carries to the car.
 *
 * The maintenance list is a screen. A workshop runs on paper clipped to a
 * clipboard: which car, whose it is, what was asked for, what it will cost and
 * two lines to sign when the work is done. It prints on one side of A4 with no
 * navigation, like the car's spec sheet.
 */
function jobCard(ctx) {
  const db = ctx.db;
  const job = db
    .prepare(
      `SELECT m.*, COALESCE(s.Status, 'Scheduled') AS ServiceStatus, s.UpdatedAt AS StatusUpdatedAt,
              c.Brand, c.Model, c.Year, c.VIN, c.BranchID,
              cu.Name AS CustomerName, cu.Phone AS CustomerPhone,
              b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
              bay.Name AS BayName, tech.Name AS TechnicianName
       FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       JOIN Customer cu ON cu.CustomerID = m.CustomerID
       JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN ServiceBay bay ON bay.BayID = m.BayID
       LEFT JOIN Technician tech ON tech.TechnicianID = m.TechnicianID
       WHERE m.MaintenanceID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!job) return ctx.notFound();
  // A manager's branch scope applies here too: a job card is the branch's own
  // paperwork, and a manager of another branch has no business reading it.
  const branchId = scopeBranch(ctx);
  if (branchId && Number(branchId) !== Number(job.BranchID)) return ctx.notFound();

  const lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  const number = `JOB-${String(job.MaintenanceID).padStart(5, '0')}`;
  // 205: the adjustments are part of what the sheet prints, so the card reads
  // them once and the rows and the form both use that list.
  // 212: the photographs of the fault, taken by the workshop.
  job.jobPhotos = db
    .prepare('SELECT JobPhotoID, Url, Caption FROM JobPhoto WHERE MaintenanceID = ? ORDER BY JobPhotoID')
    .all(job.MaintenanceID);
  job.adjustments = db
    .prepare('SELECT AdjustmentID, Amount, Reason, ApprovedAt FROM JobAdjustment WHERE MaintenanceID = ? ORDER BY AdjustmentID')
    .all(job.MaintenanceID);
  const rows = [
    ['Stock number', `${ui.stockNo(job.CarID)}`],
    ['Job number', number],
    ['Customer', h(job.CustomerName)],
    ['Phone', `<span dir="ltr">${h(job.CustomerPhone || '-')}</span>`],
    // A car does not have zero kilometres. The seed writes 0 where nobody recorded
    // one, and a printed zero is a claim, so an unknown odometer has no row.
    ['Odometer', job.Mileage ? `${h(Number(job.Mileage).toLocaleString('en-US'))} km` : null],
    ['Status', statusPill(job.ServiceStatus)],
    // 215: an open job says how long it has been waiting; a finished one has
    // nothing waiting on it.
    ['Waiting since', OPEN_JOB_STATUSES.includes(job.ServiceStatus) ? elapsedSince(job.StatusUpdatedAt) : null],
    // 217: a finished job the workshop stands behind says so, with the date the
    // cover runs to. A job with no warranty recorded has no row.
    ['Warranty', warrantyRow(job)],
    // 208: which bay the car is in, when it is in one. A car waiting for parts may
    // have given its bay up, so the row is absent rather than printed empty.
    ['Bay', job.BayName ? h(job.BayName) : null],
    // 213: a sheet clipped to a clipboard is read by the next person who touches
    // the car, so it says who worked on it and what they found.
    ['Technician', job.TechnicianName ? h(job.TechnicianName) : null],
    // The header already says which branch this came from; on one side of A4 the
    // row was saying it twice and taking space from the parts list.
    /* 205: the sheet prints what makes up the total, then the total itself. A
       customer signing the sheet can add up the lines and get the figure, which
       is the whole reason the figure stopped being typed. The parts are itemised
       in their own table above, so their total is not repeated here. */
    // 218: work done under a warranty the workshop already gave is free to the
    // customer, so the sheet they sign carries no prices at all - not a zero, which
    // would read as "we did the work for nothing".
    ...(job.WarrantyRepair
      ? [['Warranty work', 'Covered by the warranty - no charge']]
      : [
          ['Labour', labourLine(job)],
          ...adjustmentRows(job),
          ...pendingRows(job),
          // A cancelled job that was never charged prints «بدون تكلفة», not «٠ ج.م»:
          // a printed zero reads as "we did the work for nothing" and the customer signs it.
          ['Total', !Number(job.Cost) && job.ServiceStatus === 'Cancelled' ? 'No charge' : money(job.Cost)],
        ]),
  ]
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join('');

  const body = `
  <div class="sheet">
    <header class="sheet-head">
      <div>
        <p class="sheet-brand">Auto Hub</p>
        <p class="muted small"><span>${h(job.BranchName)}</span> &middot; <span dir="ltr">${h(job.BranchPhone)}</span></p>
      </div>
      <div class="sheet-stock">
        <span>Job number</span> <strong dir="ltr">${h(number)}</strong>
        ${barcode.svg(number, { label: false })}
      </div>
    </header>
    <h1 class="sheet-title">${h(job.Brand)} ${h(job.Model)}</h1>
    <p class="sheet-when">${h(fmtWallDateTime(job.ServiceDate))}</p>
    <div class="sheet-job">
      <h2 class="sheet-job-title">Work to be done</h2>
      <p class="sheet-job-text">${h(job.Description)}</p>
    </div>
    ${
      job.TechnicianNote
        ? `<div class="sheet-job">
      <h2 class="sheet-job-title">Technician's note</h2>
      <p class="sheet-job-text">${h(job.TechnicianNote)}</p>
    </div>`
        : ''
    }
    ${
      // 227: what was done, as the person who closed the job wrote it.
      job.ClosingNote
        ? `<div class="sheet-job">
      <h2 class="sheet-job-title">What was done</h2>
      <p class="sheet-job-text">${h(job.ClosingNote)}</p>
    </div>`
        : ''
    }
    <dl class="sheet-grid">${rows}</dl>
    ${partsTable(ctx, job.MaintenanceID, job.ServiceStatus, job.WarrantyRepair)}
    <div class="sheet-sign">
      <div>Technician</div>
      <div>Customer signature</div>
    </div>
    <footer class="sheet-foot">
      <p><span>Address</span> <bdi class="sheet-address">${h(job.BranchLocation)}</bdi></p>
      <p class="muted small"><span>Printed on</span> <span class="sheet-date">${h(fmtDate(new Date()))}</span></p>
    </footer>
    <p class="sheet-actions"><button class="btn btn-primary" type="button" data-print>Print this job card</button></p>
  </div>
  ${partsForm(ctx, job.MaintenanceID)}
  ${reopenForm(ctx, job)}
  ${warrantyForm(ctx, job)}
  ${technicianForm(ctx, job)}
  ${jobPhotoBlock(ctx, job)}
  ${bayForm(ctx, job)}
  ${labourForm(ctx, job)}
  ${adjustmentForm(ctx, job)}`;

  return ctx.html(`<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${h(`${lang === 'ar' ? translateText('Job card') : 'Job card'} \u00b7 ${number}`)} &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css?v=${ui.assetVersion}">
</head>
<body class="sheet-page"><div class="no-print">${ui.flashBlock(ctx.takeFlash())}</div>${body}
<script src="/assets/app.js?v=${ui.assetVersion}" defer></script>
</body>
</html>`);
}

/** The parts a job used, as a table on the card, with the line totals and the sum. */
/** The labour line: hours at a rate, then what that comes to. Null when none. */
function labourLine(job) {
  const hours = Number(job.LabourHours || 0);
  const rate = Number(job.LabourRate || 0);
  if (!hours || !rate) return null;
  const amount = Math.round(hours * rate * 100) / 100;
  // Each figure is its own element: a number glued to a separator is a number
  // the dictionary never sees, and «×» between two translated numbers is not.
  return `<span dir="ltr">${h(String(hours))}</span> &times; <span dir="ltr">${money(rate)}</span> = <strong dir="ltr">${money(amount)}</strong>`;
}

/**
 * Extra work the customer has not agreed to yet: one row each, with its own
 * reason, and none of it in the total. Printing the same amount twice - once as a
 * line and once as a sum waiting - is how a sheet starts an argument.
 */
function pendingRows(job) {
  return job.adjustments
    .filter((row) => !row.ApprovedAt)
    .map((row) => {
      const amount = Number(row.Amount);
      return [
        'Waiting for approval',
        `<span class="small">${h(row.Reason)}</span> <span dir="ltr">${amount < 0 ? '&minus;' : '+'}</span> <span dir="ltr">${money(Math.abs(amount))}</span>`,
      ];
    });
}

/**
 * One sheet row per adjustment, with the reason that justifies it. The sign is
 * its own element and the amount is printed without it: money() writes an
 * English figure, and «EGP -300» is the one line on an Arabic sheet nobody
 * translates, because a negative amount is not a phrase the dictionary knows.
 */
function adjustmentRows(job) {
  // 211: only the lines the customer has agreed to are part of the total.
  return job.adjustments.filter((row) => row.ApprovedAt).map((row) => {
    const amount = Number(row.Amount);
    return [
      // 217: a discount names itself in the row's own label, and the amount is
      // printed the way accounting prints one - in parentheses. A bare sign at the
      // other end of a right-to-left number is a figure the reader has to reassemble.
      amount < 0 ? 'Discount' : 'Adjustment',
      `<span class="small">${h(row.Reason)}</span> ${
        amount < 0 ? '' : '<span dir="ltr">+</span> '
      }<span dir="ltr">${money(amount < 0 ? `-${Math.abs(amount)}` : Math.abs(amount))}</span>`,
    ];
  });
}

/** Whether a job can still have parts fitted: only one that is not finished. */
function canStillBeWorkedOn(status) {
  return !status || status === 'Scheduled' || status === 'In Progress';
}

function partsTable(ctx, jobId, status, warrantyRepair = false) {
  const db = ctx.db;
  const parts = db.prepare('SELECT * FROM JobPart WHERE MaintenanceID = ? ORDER BY PartID').all(jobId);
  const total = parts.reduce((sum, part) => sum + Number(part.Quantity) * Number(part.UnitPrice), 0);
  // 218: on warranty work the sheet still lists what was fitted - the customer is
  // entitled to know - but no price is printed anywhere on it.
  const rows = parts
    .map(
      (part) => `<tr>
        <td>${h(part.Description)}</td>
        <td class="num">${h(String(part.Quantity))}</td>
        ${warrantyRepair ? '' : `<td class="num">${money(part.UnitPrice)}</td>
        <td class="num">${money(Number(part.Quantity) * Number(part.UnitPrice))}</td>`}
        <td class="no-print"><form method="post" action="/staff/maintenance/${jobId}/parts/${part.PartID}/remove" class="inline">
          ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Remove</button>
        </form></td>
      </tr>`,
    )
    .join('');
  return `<div class="sheet-parts">
    <h2 class="sheet-job-title">Parts</h2>
    ${
      parts.length
        ? `<table class="sheet-parts-table">
      <thead><tr><th>Part</th><th class="num">Quantity</th>${warrantyRepair ? '' : '<th class="num">Unit price</th><th class="num">Line total</th>'}<th class="no-print"></th></tr></thead>
      <tbody>${rows}</tbody>
      ${warrantyRepair ? '' : `<tfoot><tr><td colspan="3">Parts total (within the cost)</td><td class="num">${money(total)}</td><td class="no-print"></td></tr></tfoot>`}
    </table>`
        // «لسه» means "not yet", which promises parts will be fitted. That is true of a
        // job still open and false of one that is finished either way - a completed job
        // and a cancelled one will never have parts fitted.
        : `<p class="muted small">${canStillBeWorkedOn(status) ? 'No parts on this job yet.' : 'No parts on this job.'}</p>`
    }
  </div>`;
}

/** The form that adds a part. It is on screen only: a printed card cannot be typed on. */
function partsForm(ctx, jobId) {
  return `<div class="card no-print sheet-add-part">
    <h2 class="card-title">Add part</h2>
    <form method="post" action="/staff/maintenance/${jobId}/parts" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Part</span><input class="input" type="text" name="description" maxlength="200" required></label>
      <label class="field"><span>Quantity</span><input class="input" type="text" inputmode="numeric" data-number name="quantity" value="1" required></label>
      <label class="field"><span>Unit price (EGP)</span><input class="input" type="text" inputmode="numeric" data-number name="unitPrice" required></label>
      <button class="btn btn-primary" type="submit">Add part</button>
    </form>
  </div>`;
}

/** The job holding a bay, if one is: a bay holds one car at a time. */
function bayOccupant(db, bayId, exceptJobId) {
  if (!bayId) return null;
  return db
    .prepare(
      `SELECT m.MaintenanceID AS id, c.Brand, c.Model, c.CarID
       FROM Maintenance m
       JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.BayID = ? AND m.MaintenanceID <> ?
         AND COALESCE(s.Status, 'Scheduled') NOT IN ('Completed', 'Cancelled')
       ORDER BY m.MaintenanceID LIMIT 1`,
    )
    .get(bayId, Number(exceptJobId || 0));
}

/** 226: opening a finished job again, with a reason that stays on the record. */
function reopenForm(ctx, job) {
  const finished = job.ServiceStatus === 'Completed' || job.ServiceStatus === 'Cancelled';
  const history = ctx.db
    .prepare(
      `SELECT r.Reason, r.ReopenedAt, e.Name AS Who FROM JobReopen r
       LEFT JOIN Employee e ON e.EmployeeID = r.ReopenedBy
       WHERE r.MaintenanceID = ? ORDER BY r.ReopenID DESC`,
    )
    .all(job.MaintenanceID);
  const list = history.length
    ? `<ul class="plain-list">${history
        .map((row) => `<li><span class="small">${h(fmtWallDate(row.ReopenedAt))}</span> ${h(row.Reason)}${row.Who ? ` <span class="muted small">${h(row.Who)}</span>` : ''}</li>`)
        .join('')}</ul>`
    : '';
  // The history stays on the card even after the job is open again: the reason a
  // finished job was reopened is part of what happened to the car.
  if (!finished && !history.length) return '';
  return `<div class="card no-print">
    <h2 class="card-title">Reopen</h2>
    ${
      finished
        ? '<p class="muted small">A finished job can be opened again if the car came back or the work was not right. The reason stays on the job.</p>'
        : ''
    }
    ${list}
    ${
      finished
        ? `<form method="post" action="/staff/maintenance/${job.MaintenanceID}/reopen" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Reason</span><input class="input" type="text" name="reason" maxlength="400" required></label>
      <button class="btn btn-ghost" type="submit">Reopen the job</button>
    </form>`
        : ''
    }
  </div>`;
}

/** 217: how long the workshop stands behind this job. */
function warrantyForm(ctx, job) {
  const options = ['', '0', '3', '6', '12', '24']
    .map(
      (value) =>
        `<option value="${value}"${String(job.WarrantyMonths ?? '') === value ? ' selected' : ''}>${
          value === '' ? 'Not recorded' : value === '0' ? 'No warranty' : `${value} months`
        }</option>`,
    )
    .join('');
  const until = warrantyUntil(job);
  return `<div class="card no-print">
    <h2 class="card-title">Warranty</h2>
    ${
      until
        ? `<p class="muted small">Covered until ${h(time.formatDate(until))}.</p>`
        : '<p class="muted small">No warranty cover recorded on this job.</p>'
    }
    <form method="post" action="/staff/maintenance/${job.MaintenanceID}/warranty" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Warranty</span><select class="input" name="months">${options}</select></label>
      <label class="field field-check"><input type="checkbox" name="warrantyRepair" value="1"${job.WarrantyRepair ? ' checked' : ''}> <span>Work done under warranty</span></label>
      <button class="btn btn-primary" type="submit">Save warranty</button>
    </form>
  </div>`;
}

/** 213: who did the work, and the note they leave for the next person. */
function technicianForm(ctx, job) {
  const technicians = ctx.db
    .prepare('SELECT TechnicianID, Name FROM Technician WHERE BranchID = ? AND Active = 1 ORDER BY Name')
    .all(job.BranchID);
  if (!technicians.length) return '';
  const options = technicians
    .map(
      (tech) =>
        `<option value="${tech.TechnicianID}"${Number(job.TechnicianID) === Number(tech.TechnicianID) ? ' selected' : ''}>${h(tech.Name)}</option>`,
    )
    .join('');
  return `<div class="card no-print sheet-add-part">
    <h2 class="card-title">Technician</h2>
    <form method="post" action="/staff/maintenance/${job.MaintenanceID}/technician" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Technician</span>
        <select class="input" name="technicianId">
          <option value="">Not recorded</option>
          ${options}
        </select>
      </label>
      <label class="field"><span>Technician's note</span><input class="input" type="text" name="note" maxlength="400" value="${h(job.TechnicianNote || '')}"></label>
      <button class="btn btn-primary" type="submit">Save technician</button>
    </form>
  </div>`;
}

/**
 * 212: the photographs of the fault. On screen only - a printed sheet carries the
 * words and the figures, and a thumbnail on it would be a smudge.
 */
function jobPhotoBlock(ctx, job) {
  const photos = job.jobPhotos
    .map(
      (photo) => `<figure class="job-photo">
        <a href="${h(photo.Url)}" target="_blank" rel="noopener"><img src="${h(photo.Url)}" alt="${h(photo.Caption || 'Photo of the fault')}" loading="lazy"></a>
        ${photo.Caption ? `<figcaption class="muted small">${h(photo.Caption)}</figcaption>` : ''}
        <form method="post" action="/staff/maintenance/${job.MaintenanceID}/photos/${photo.JobPhotoID}/remove" class="inline">
          ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Remove</button>
        </form>
      </figure>`,
    )
    .join('');
  return `<div class="card no-print sheet-add-part">
    <h2 class="card-title">Photos of the fault</h2>
    ${photos ? `<div class="job-photos">${photos}</div>` : '<p class="muted small">No photos on this job yet.</p>'}
    <form method="post" action="/staff/maintenance/${job.MaintenanceID}/photos" enctype="multipart/form-data" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Photo</span><input class="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label>
      <label class="field"><span>Caption</span><input class="input" type="text" name="caption" maxlength="200" placeholder="Worn pad, front left"></label>
      <button class="btn btn-primary" type="submit">Attach photo</button>
    </form>
  </div>`;
}

/** The bay the car is worked in: one of this branch's own, or none. */
function bayForm(ctx, job) {
  const bays = ctx.db
    .prepare('SELECT BayID, Name FROM ServiceBay WHERE BranchID = ? AND Active = 1 ORDER BY Name')
    .all(job.BranchID);
  if (!bays.length) return '';
  const options = bays
    .map((bay) => {
      const taken = Number(job.BayID) === Number(bay.BayID) ? null : bayOccupant(ctx.db, bay.BayID, job.MaintenanceID);
      // A bay with a car in it is offered, disabled, with the car named: hiding it
      // would leave a manager wondering where it went.
      // The car is named in the option, and the whole line is one phrase the
      // dictionary knows: an <option> holds a single string, so a template here
      // would print «Bay 2» in Latin in the middle of an Arabic form.
      const label = taken ? `${h(bay.Name)} - holding ${h(taken.Brand)} ${h(taken.Model)}` : h(bay.Name);
      return `<option value="${bay.BayID}"${Number(job.BayID) === Number(bay.BayID) ? ' selected' : ''}${taken ? ' disabled' : ''}>${label}</option>`;
    })
    .join('');
  return `<div class="card no-print sheet-add-part">
    <h2 class="card-title">Bay</h2>
    <form method="post" action="/staff/maintenance/${job.MaintenanceID}/bay" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Bay</span>
        <select class="input" name="bayId">
          <option value="">Not in a bay</option>
          ${options}
        </select>
      </label>
      <button class="btn btn-primary" type="submit">Save bay</button>
    </form>
  </div>`;
}

/** Hours and a rate, which is how a workshop actually charges for its time. */
function labourForm(ctx, job) {
  const hours = Number(job.LabourHours || 0);
  const rate = Number(job.LabourRate || 0);
  return `<div class="card no-print sheet-add-part">
    <h2 class="card-title">Labour</h2>
    <form method="post" action="/staff/maintenance/${job.MaintenanceID}/labour" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Hours worked</span><input class="input" type="text" inputmode="decimal" data-number name="hours" value="${hours ? h(String(hours)) : ''}" placeholder="1.5" required></label>
      <label class="field"><span>Rate per hour (EGP)</span><input class="input" type="text" inputmode="numeric" data-number name="rate" value="${rate ? h(String(rate)) : ''}" required></label>
      <button class="btn btn-primary" type="submit">Save labour</button>
    </form>
  </div>`;
}

/**
 * The third line: a charge that is neither hours nor parts. The amount is signed
 * and the reason is required, so it cannot become a free-text way to type any
 * total the manager likes.
 */
function adjustmentForm(ctx, job) {
  const rows = job.adjustments.length
    ? `<table class="sheet-parts-table">
      <thead><tr><th>Reason</th><th class="num">Amount</th><th></th></tr></thead>
      <tbody>${job.adjustments
        .map(
          (row) => `<tr>
        <td>${h(row.Reason)}</td>
        <td class="num">${money(row.Amount)}</td>
        <td><form method="post" action="/staff/maintenance/${job.MaintenanceID}/adjustments/${row.AdjustmentID}/remove" class="inline">
          ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Remove</button>
        </form></td>
      </tr>`,
        )
        .join('')}</tbody>
    </table>`
    : '';
  return `<div class="card no-print sheet-add-part">
    <h2 class="card-title">Adjustment</h2>
    ${rows}
    <form method="post" action="/staff/maintenance/${job.MaintenanceID}/adjustments" class="form-row">
      ${csrfField(ctx)}
      <label class="field"><span>Amount (EGP)</span><input class="input" type="text" inputmode="text" data-number name="amount" placeholder="-500" required></label>
      <label class="field"><span>Reason</span><input class="input" type="text" name="reason" maxlength="200" required></label>
      <button class="btn btn-primary" type="submit">Add adjustment</button>
    </form>
  </div>`;
}

function jobPartAdd(ctx) {
  const db = ctx.db;
  const job = db
    .prepare('SELECT m.MaintenanceID, c.BranchID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID WHERE m.MaintenanceID = ?')
    .get(Number(ctx.params.id));
  if (!job) return ctx.notFound();
  const branchId = scopeBranch(ctx);
  if (branchId && Number(branchId) !== Number(job.BranchID)) return ctx.notFound();

  const form = new Form(ctx.body);
  const description = form.text('description', 'Part', { max: 200 });
  const quantity = form.int('quantity', 'Quantity', { min: 1, max: 100 });
  const unitPrice = form.money('unitPrice', 'Unit price', { min: 0 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
  }
  db.prepare('INSERT INTO JobPart (MaintenanceID, Description, Quantity, UnitPrice) VALUES (?, ?, ?, ?)').run(
    job.MaintenanceID,
    description,
    quantity,
    unitPrice,
  );
  /* 228: a part fitted to a car comes off the shelf. Only a part the shelf already
     knows is counted: a one-off description typed at the desk is not stock, and
     inventing a row for it would make the count a guess. */
  const onShelf = db.prepare('SELECT PartID, Stock FROM Part WHERE BranchID = ? AND Name = ?').get(job.BranchID, description);
  if (onShelf) {
    db.prepare('UPDATE Part SET Stock = MAX(Stock - ?, 0) WHERE PartID = ?').run(quantity, onShelf.PartID);
  }
  logUserActivity(db, ctx.user, 'Job part added', `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${description}`);
  // 205: the job's total is its lines added up, so a part changes it.
  recomputeJobCost(db, job.MaintenanceID);
  ctx.flash('success', `Part added to JOB-${String(job.MaintenanceID).padStart(5, '0')}.`);
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

/** The job a request is about, with the branch scope applied. */
function jobInScope(ctx) {
  const db = ctx.db;
  const job = db
    .prepare(
      `SELECT m.*, c.BranchID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID WHERE m.MaintenanceID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!job) return null;
  const branchId = scopeBranch(ctx);
  if (branchId && Number(branchId) !== Number(job.BranchID)) return null;
  return job;
}

function jobBay(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  const wanted = String(ctx.body.bayId || '').trim();
  let bay = null;
  if (wanted) {
    // Only a bay of this job's own branch: a job cannot be parked in another
    // branch's workshop, whatever the form is made to say.
    bay = db
      .prepare('SELECT BayID, Name FROM ServiceBay WHERE BayID = ? AND BranchID = ?')
      .get(Number(wanted), job.BranchID);
    if (!bay) {
      ctx.flash('error', 'That bay is not in this job\'s branch.');
      return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
    }
    // 209: one car to a bay. The form disables a taken bay, and the route refuses
    // it as well, because a form is not a rule.
    const occupant = bayOccupant(db, bay.BayID, job.MaintenanceID);
    if (occupant) {
      ctx.flash('error', `That bay is holding ${occupant.Brand} ${occupant.Model}.`);
      return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
    }
  }
  db.prepare('UPDATE Maintenance SET BayID = ? WHERE MaintenanceID = ?').run(bay ? bay.BayID : null, job.MaintenanceID);
  logUserActivity(
    db,
    ctx.user,
    'Job bay changed',
    `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${bay ? bay.Name : 'no bay'}`,
  );
  ctx.flash('success', bay ? 'The job is in a bay.' : 'The job is not in a bay.');
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobReopen(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  // jobInScope() carries the job row, not its status: the status lives in its own
  // table and a job with no row is a booked one.
  const statusRow = ctx.db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.MaintenanceID);
  const status = statusRow ? statusRow.Status : 'Scheduled';
  if (status !== 'Completed' && status !== 'Cancelled') {
    ctx.flash('error', 'Only a finished job can be reopened.');
    return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
  }
  const reason = String(ctx.body.reason || '').trim().slice(0, 400);
  if (!reason) {
    ctx.flash('error', 'A job cannot be reopened without a reason.');
    return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
  }
  db.prepare('INSERT INTO JobReopen (MaintenanceID, Reason, ReopenedBy, ReopenedAt) VALUES (?, ?, ?, ?)').run(
    job.MaintenanceID,
    reason,
    ctx.user.id,
    nowString(),
  );
  // Back to the bay it was in, which is where a returning car goes.
  const existing = db.prepare('SELECT MaintenanceID FROM ServiceStatus WHERE MaintenanceID = ?').get(job.MaintenanceID);
  if (existing) {
    db.prepare("UPDATE ServiceStatus SET Status = 'In Progress', UpdatedAt = ? WHERE MaintenanceID = ?").run(nowString(), job.MaintenanceID);
  } else {
    db.prepare("INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, 'In Progress', ?)").run(job.MaintenanceID, nowString());
  }
  refreshCarStatus(db, job.CarID);
  logUserActivity(
    db,
    ctx.user,
    'Service job reopened',
    `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${reason.slice(0, 120)}`,
  );
  ctx.flash('success', `JOB-${String(job.MaintenanceID).padStart(5, '0')} is open again.`);
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobWarranty(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  const raw = String(ctx.body.months || '').trim();
  let months = null;
  if (raw !== '') {
    months = Number(raw);
    if (!Number.isInteger(months) || months < 0 || months > 60) {
      ctx.flash('error', 'A warranty runs between 0 and 60 months.');
      return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
    }
  }
  const warrantyRepair = String(ctx.body.warrantyRepair || '') === '1' ? 1 : 0;
  db.prepare('UPDATE Maintenance SET WarrantyMonths = ?, WarrantyRepair = ? WHERE MaintenanceID = ?').run(
    months,
    warrantyRepair,
    job.MaintenanceID,
  );
  logUserActivity(
    db,
    ctx.user,
    'Job warranty recorded',
    `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${months === null ? 'not recorded' : `${months} months`}`,
  );
  /* 277: the toast names the card it changed. A manager working through a row
     of job cards should not have to go back and check which one took the edit. */
  ctx.flash('success', `Warranty recorded on JOB-${String(job.MaintenanceID).padStart(5, '0')}.`);
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobTechnician(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  const wanted = String(ctx.body.technicianId || '').trim();
  let tech = null;
  if (wanted) {
    // Only this job's branch: a technician works in their own workshop.
    tech = db
      .prepare('SELECT TechnicianID, Name FROM Technician WHERE TechnicianID = ? AND BranchID = ?')
      .get(Number(wanted), job.BranchID);
    if (!tech) {
      ctx.flash('error', 'That technician is not in this job\'s branch.');
      return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
    }
  }
  const note = String(ctx.body.note || '').trim().slice(0, 400);
  db.prepare('UPDATE Maintenance SET TechnicianID = ?, TechnicianNote = ? WHERE MaintenanceID = ?').run(
    tech ? tech.TechnicianID : null,
    note || null,
    job.MaintenanceID,
  );
  logUserActivity(
    db,
    ctx.user,
    'Job technician recorded',
    `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${tech ? tech.Name : 'none'}`,
  );
  ctx.flash('success', `Technician recorded on JOB-${String(job.MaintenanceID).padStart(5, '0')}.`);
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobPhotoAdd(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  const file = (ctx.files || []).find((entry) => entry.field === 'photo');
  const caption = typeof ctx.body.caption === 'string' ? ctx.body.caption.trim().slice(0, 200) : '';
  try {
    const saved = photos.saveUploadedPhoto(file);
    db.prepare('INSERT INTO JobPhoto (MaintenanceID, Url, FileName, Caption, UploadedAt) VALUES (?, ?, ?, ?, ?)').run(
      job.MaintenanceID,
      saved.url,
      saved.fileName,
      caption || null,
      nowString(),
    );
    logUserActivity(db, ctx.user, 'Job photo attached', `JOB-${String(job.MaintenanceID).padStart(5, '0')}`);
    ctx.flash('success', 'Photo attached to the job.');
  } catch (err) {
    ctx.flash('error', err.message);
  }
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobPhotoRemove(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  const photo = db
    .prepare('SELECT * FROM JobPhoto WHERE JobPhotoID = ? AND MaintenanceID = ?')
    .get(Number(ctx.params.photoId), job.MaintenanceID);
  if (!photo) return ctx.notFound();
  db.prepare('DELETE FROM JobPhoto WHERE JobPhotoID = ?').run(photo.JobPhotoID);
  photos.deleteFile(photo.FileName);
  logUserActivity(db, ctx.user, 'Job photo removed', `JOB-${String(job.MaintenanceID).padStart(5, '0')}`);
  ctx.flash('success', 'Photo removed from the job.');
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobLabour(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();

  const form = new Form(ctx.body);
  const hours = form.decimal('hours', 'Hours worked', { min: 0, max: 1000 });
  const rate = form.money('rate', 'Rate per hour', { min: 0, max: 100000 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
  }
  // setJobLabour also drops a carried-over line: a job must never show both the
  // line that came from its old typed total and real hours for the same work.
  setJobLabour(db, job.MaintenanceID, hours, rate);
  logUserActivity(db, ctx.user, 'Job labour recorded', `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${hours} h at ${rate}`);
  ctx.flash('success', `Labour recorded on JOB-${String(job.MaintenanceID).padStart(5, '0')}.`);
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobAdjustmentAdd(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();

  const form = new Form(ctx.body);
  const amount = form.signedMoney('amount', 'Amount');
  const reason = form.text('reason', 'Reason', { max: 200 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
  }
  // 211: the customer agrees to extra work, not the workshop. The line is recorded
  // now, shown on the sheet as waiting, and counts in the total once they say yes.
  db.prepare('INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason) VALUES (?, ?, ?)').run(
    job.MaintenanceID,
    amount,
    reason,
  );
  recomputeJobCost(db, job.MaintenanceID);
  logUserActivity(db, ctx.user, 'Job adjustment added', `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${reason} ${amount}`);
  ctx.flash('success', 'Extra work added. It counts once the customer approves it.');
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobAdjustmentRemove(ctx) {
  const db = ctx.db;
  const job = jobInScope(ctx);
  if (!job) return ctx.notFound();
  const row = db
    .prepare('SELECT * FROM JobAdjustment WHERE AdjustmentID = ? AND MaintenanceID = ?')
    .get(Number(ctx.params.adjustmentId), job.MaintenanceID);
  if (!row) return ctx.notFound();
  db.prepare('DELETE FROM JobAdjustment WHERE AdjustmentID = ?').run(row.AdjustmentID);
  recomputeJobCost(db, job.MaintenanceID);
  logUserActivity(db, ctx.user, 'Job adjustment removed', `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${row.Reason}`);
  ctx.flash('success', 'Adjustment removed from the job card.');
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function jobPartRemove(ctx) {
  const db = ctx.db;
  const job = db
    .prepare('SELECT m.MaintenanceID, c.BranchID FROM Maintenance m JOIN Car c ON c.CarID = m.CarID WHERE m.MaintenanceID = ?')
    .get(Number(ctx.params.id));
  if (!job) return ctx.notFound();
  const branchId = scopeBranch(ctx);
  if (branchId && Number(branchId) !== Number(job.BranchID)) return ctx.notFound();
  const part = db.prepare('SELECT * FROM JobPart WHERE PartID = ? AND MaintenanceID = ?').get(Number(ctx.params.partId), job.MaintenanceID);
  if (!part) return ctx.notFound();
  db.prepare('DELETE FROM JobPart WHERE PartID = ?').run(part.PartID);
  logUserActivity(db, ctx.user, 'Job part removed', `JOB-${String(job.MaintenanceID).padStart(5, '0')}: ${part.Description}`);
  recomputeJobCost(db, job.MaintenanceID);
  ctx.flash('success', 'Part removed from the job card.');
  return ctx.redirect(`/staff/maintenance/${job.MaintenanceID}/card`);
}

function maintenanceStatus(ctx) {
  const db = ctx.db;
  const job = db.prepare('SELECT * FROM Maintenance WHERE MaintenanceID = ?').get(Number(ctx.params.id));
  if (!job) return ctx.notFound();
  const car = findCarInScope(ctx, job.CarID);
  if (!car) return ctx.forbidden();

  const current = db.prepare('SELECT Status FROM ServiceStatus WHERE MaintenanceID = ?').get(job.MaintenanceID);
  const currentStatus = current ? current.Status : 'Scheduled';
  const next = String(ctx.body.status || '');
  if (!(JOB_TRANSITIONS[currentStatus] || []).includes(next)) {
    ctx.flash('error', `A ${currentStatus.toLowerCase()} job cannot be changed to ${next.toLowerCase()}.`);
    return ctx.redirect('/staff/maintenance');
  }

  if (next === 'Completed') {
    const form = new Form(ctx.body);
    /* 227: a closed job says what was done. A job that closes with nothing written
       on it leaves the next person with a car and no account of the work. */
    const closingNote = String(ctx.body.closingNote === undefined ? '' : ctx.body.closingNote).trim().slice(0, 600);
    if (!closingNote) {
      ctx.flash('error', 'A job cannot be closed without a note saying what was done.');
      return ctx.redirect('/staff/maintenance');
    }
    db.prepare('UPDATE Maintenance SET ClosingNote = ? WHERE MaintenanceID = ?').run(closingNote, job.MaintenanceID);
    const cost = form.money('cost', 'Cost', { min: 0, max: 10000000 });
    /* 202: the odometer is optional - a workshop that does not record it still
       completes the job, and the reminder falls back to the calendar. */
    const mileage = form.int('mileage', 'Odometer', { required: false, min: 0, max: 2000000 });
    if (!form.valid()) {
      ctx.flash('error', firstErrors(form.errors));
      return ctx.redirect('/staff/maintenance');
    }
    /* 205: the total is the job's lines added up, so a figure typed here is
       recorded as a line of its own - with a reason a reader can see - rather
       than as a number that would disagree with the parts and hours beside it. */
    const derived = jobLines(db, job.MaintenanceID).total;
    const typed = round2(cost - derived);
    if (typed !== 0) {
      db.prepare(
        "INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason, ApprovedAt) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
      ).run(job.MaintenanceID, typed, 'Entered when the job was completed');
    }
    recomputeJobCost(db, job.MaintenanceID);
    db.prepare('UPDATE Maintenance SET Mileage = ? WHERE MaintenanceID = ?').run(mileage, job.MaintenanceID);
    if (mileage) db.prepare('UPDATE Car SET Mileage = ? WHERE CarID = ? AND (Mileage IS NULL OR Mileage < ?)').run(mileage, job.CarID, mileage);
  }

  const exists = db.prepare('SELECT MaintenanceID FROM ServiceStatus WHERE MaintenanceID = ?').get(job.MaintenanceID);
  if (exists) {
    db.prepare('UPDATE ServiceStatus SET Status = ?, UpdatedAt = ? WHERE MaintenanceID = ?').run(next, nowString(), job.MaintenanceID);
  } else {
    db.prepare('INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, ?, ?)').run(job.MaintenanceID, next, nowString());
  }

  refreshCarStatus(db, job.CarID);
  logUserActivity(db, ctx.user, `Service job ${next.toLowerCase()}`, `Job #${job.MaintenanceID} on car #${job.CarID}`);
  ctx.flash('success', `Service job marked as ${next.toLowerCase()}.`);
  return ctx.redirect('/staff/maintenance');
}

/* ---------------------------------------------------------------------------
 * Inventory
 * ------------------------------------------------------------------------- */

function inventory(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const rows = db
    .prepare(
      `SELECT b.BranchID, b.Name, b.Location,
              SUM(CASE WHEN c.Status = 'Available' THEN 1 ELSE 0 END) AS Available,
              SUM(CASE WHEN c.Status = 'Reserved' THEN 1 ELSE 0 END) AS Reserved,
              SUM(CASE WHEN c.Status = 'Sold' THEN 1 ELSE 0 END) AS Sold,
              SUM(CASE WHEN c.Status = 'In Maintenance' THEN 1 ELSE 0 END) AS InMaintenance,
              COUNT(c.CarID) AS Total,
              COALESCE(SUM(CASE WHEN c.Status IN ('Available', 'Reserved') THEN c.Price ELSE 0 END), 0) AS StockValue
       FROM Branch b LEFT JOIN Car c ON c.BranchID = b.BranchID
       ${branchId ? 'WHERE b.BranchID = ?' : ''}
       GROUP BY b.BranchID, b.Name, b.Location ORDER BY b.Name`,
    )
    .all(...(branchId ? [branchId] : []));

  const tableRows = rows
    .map(
      (row) => `<tr>
        <td><strong>${h(row.Name)}</strong><div class="muted small">${h(row.Location)}</div></td>
        <td class="num">${row.Available}</td>
        <td class="num">${row.Reserved}</td>
        <td class="num">${row.InMaintenance}</td>
        <td class="num">${row.Sold}</td>
        <td class="num">${row.Total}</td>
        <td class="num">${money(row.StockValue)}</td>
      </tr>`,
    )
    .join('');

  let carSql = 'SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE 1 = 1';
  const carParams = [];
  if (branchId) {
    carSql += ' AND c.BranchID = ?';
    carParams.push(branchId);
  }
  /* 192: a car on its way to another branch is not offered for a second move. */
  carSql +=
    " AND c.Status = 'Available' AND c.CarID NOT IN (SELECT CarID FROM CarTransfer WHERE Status = 'In transit') ORDER BY c.BranchID, c.Brand";
  const movable = db.prepare(carSql).all(...carParams);
  const targets = branches(db).filter((branch) => !branchId || branch.BranchID !== branchId);

  /* 191: the last few moves, so a transfer is a visible event and not a silent
     change of a column. */
  const moves = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model, c.Year,
              f.Name AS FromName, t2.Name AS ToName, e.Name AS ByName
         FROM CarTransfer t
         JOIN Car c ON c.CarID = t.CarID
         LEFT JOIN Branch f ON f.BranchID = t.FromBranchID
         JOIN Branch t2 ON t2.BranchID = t.ToBranchID
         LEFT JOIN Employee e ON e.EmployeeID = t.ByStaffID
        WHERE t.Status IN ('Arrived', 'Cancelled')
        ORDER BY COALESCE(t.ArrivedAt, t.CancelledAt) DESC, t.TransferID DESC LIMIT 10`,
    )
    .all();
  /* 192: the cars on the road right now, and the branch that has to sign for
     each one. A car is on the sending branch's books until it is signed for. */
  const inTransit = db
    .prepare(
      `SELECT t.*, c.Brand, c.Model, c.Year,
              f.Name AS FromName, t2.Name AS ToName, e.Name AS ByName
         FROM CarTransfer t
         JOIN Car c ON c.CarID = t.CarID
         LEFT JOIN Branch f ON f.BranchID = t.FromBranchID
         JOIN Branch t2 ON t2.BranchID = t.ToBranchID
         LEFT JOIN Employee e ON e.EmployeeID = t.ByStaffID
        WHERE t.Status = 'In transit'
        ORDER BY t.At`,
    )
    .all();
  const transitRows = inTransit
    .map(
      (row) => `<tr>
        <td class="transfer-car">${h(`${row.Brand} ${row.Model} ${row.Year}`)}</td>
        <td>${h(row.FromName || '—')}</td>
        <td>${h(row.ToName)}</td>
        <td class="muted small">${h(row.ByName || '')}</td>
        <td class="muted small">${h(fmtDateTime(row.At))}</td>
        <td class="num transfer-actions">
          <form method="post" action="/staff/inventory/transfer/${row.TransferID}/arrive" class="transfer-arrive">${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Arrived</button></form>
          ${
            ctx.user.role === 'admin' || Number(ctx.user.branchId) === Number(row.FromBranchID)
              ? `<form method="post" action="/staff/inventory/transfer/${row.TransferID}/cancel" class="transfer-cancel">
            ${csrfField(ctx)}
            <input class="input input-sm" name="reason" maxlength="200" required aria-label="Why it is coming back" placeholder="Why it is coming back">
            <button class="btn btn-ghost btn-sm" type="submit">Call it back</button>
          </form>`
              : ''
          }
        </td>
      </tr>`,
    )
    .join('');
  const moveRows = moves
    .map(
      (row) => `<tr>
        <td class="transfer-car">${h(`${row.Brand} ${row.Model} ${row.Year}`)}</td>
        <td>${h(row.FromName || '—')}</td>
        <td>${h(row.ToName)}</td>
        <td class="muted small">${h(row.ByName || '')}</td>
        <td class="muted small">${h(fmtDateTime(row.At))}</td>
        <td class="transfer-ended">${row.Status === 'Cancelled' ? '<span class="pill pill-cancelled">Cancelled</span>' : '<span class="pill">Received</span>'}${
          row.Status === 'Cancelled' && row.CancelReason ? `<div class="muted small">${h(row.CancelReason)}</div>` : ''
        }</td>
      </tr>`,
    )
    .join('');

  const arabic = Boolean(ctx.session && ctx.session.lang === 'ar');
  // A branch name is a proper noun the dictionary knows, so it is translated
  // here, before it is put in a sentence the page pass would see as one
  // string: otherwise an Arabic page listed "Abarth 595 2026 - Auto Hub
  // Alexandria" in Latin while the branch switcher above it read in Arabic.
  const branchName = (name) => (arabic ? translateText(name) : name);

  const body = `
  <div class="card">
    <div class="card-head"><h2>Stock by branch</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Branch</th><th class="num">Available</th><th class="num">Reserved</th><th class="num">In maintenance</th><th class="num">Sold</th><th class="num">Cars</th><th class="num">Stock value</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
    </div>
  </div>

  <section class="card">
    <div class="card-head"><h2>Move a car to another branch</h2></div>
    <form method="post" action="/staff/inventory/transfer" class="form-grid form-grid-inline">
      ${csrfField(ctx)}
      ${ui.selectField({
        label: 'Car',
        name: 'carId',
        value: '',
        options: movable.map((car) => ({ value: car.CarID, label: `${car.Brand} ${car.Model} ${car.Year} - ${branchName(car.BranchName)}` })),
      })}
      ${ui.selectField({
        label: 'Move to',
        name: 'branchId',
        value: '',
        options: targets.map((branch) => ({ value: branch.BranchID, label: branchName(branch.Name) })),
      })}
      <div class="form-actions">
        <button class="btn btn-primary" type="submit" ${movable.length && targets.length ? '' : 'disabled'}>Transfer</button>
      </div>
    </form>
    <p class="field-hint">Only cars that are available can be moved between branches.</p>
  </section>
  <section class="card">
    <div class="card-head"><h2>Cars on their way</h2><span class="muted small">${inTransit.length ? `${inTransit.length} in transit` : 'Nothing in transit'}</span></div>
    <p class="muted small">A car stays on the sending branch's books until the branch it is going to signs for it. Press Arrived when it is there.</p>
    ${
      inTransit.length
        ? `<div class="table-wrap"><table class="data">
      <thead><tr><th>The car</th><th>From</th><th>To</th><th>Sent by</th><th>Sent</th><th></th></tr></thead>
      <tbody>${transitRows}</tbody>
    </table></div>`
        : '<p class="muted">No car is on the road right now.</p>'
    }
  </section>
  <section class="card">
    <div class="card-head"><h2>Recent moves</h2><span class="muted small">${moves.length ? `${moves.length} of the last moves` : 'Nothing moved yet'}</span></div>
    <p class="muted small">Where each car came from, where it went, who moved it and when. Times are Cairo time.</p>
    ${
      moves.length
        ? `<div class="table-wrap"><table class="data">
      <thead><tr><th>The car</th><th>From</th><th>To</th><th>Who</th><th>When</th><th>Ended</th></tr></thead>
      <tbody>${moveRows}</tbody>
    </table></div>`
        : '<p class="muted">No car has been moved between branches yet.</p>'
    }
  </section>`;

  const extra = `
  <section class="card">
    <div class="card-head"><h2>Excel import and export</h2></div>
    <p class="muted small">The export is a CSV file that opens in Excel; the import reads the same columns, so you can download it, edit it in Excel and upload it back.</p>
    <div class="form-actions">
      <a class="btn btn-primary" href="/staff/inventory/export.csv">Download the inventory (CSV)</a>
      <a class="btn btn-ghost" href="/staff/inventory/count">Print a count sheet</a>
    </div>
    <form method="post" action="/staff/inventory/import" enctype="multipart/form-data" class="form-grid form-grid-inline" style="margin-top:16px">
      ${csrfField(ctx)}
      <label class="field">
        <span class="field-label">CSV file to import</span>
        <input class="input" type="file" name="file" accept=".csv,text/csv" required>
      </label>
      <div class="form-actions"><button class="btn btn-primary" type="submit">Import cars</button></div>
    </form>
    <p class="field-hint">Columns: Brand, Model, Year, Color, Price, Branch. Each valid row becomes a new available car.</p>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, { title: 'Inventory', subtitle: 'Stock across branches', body: body + extra, active: '/staff/inventory', actions: ui.printButton() }),
  );
}

function inventoryTransfer(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const carId = form.int('carId', 'Car', { min: 1 });
  const branchId = form.int('branchId', 'Branch', { min: 1 });
  const car = carId ? findCarInScope(ctx, carId) : null;
  const target = branchId ? db.prepare('SELECT * FROM Branch WHERE BranchID = ?').get(branchId) : null;

  if (!car) form.fail('carId', 'Choose a car from your branch.');
  if (!target) form.fail('branchId', 'Choose a branch.');
  if (car && car.Status !== 'Available') form.fail('carId', 'Only available cars can be moved.');
  if (car && target && car.BranchID === target.BranchID) form.fail('branchId', 'The car is already in that branch.');

  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect('/staff/inventory');
  }

  /* 191 and 192: the move is recorded first, and it starts the journey rather
     than finishing it. The car stays on its own branch's books until the other
     branch takes delivery, so a car on a truck is not counted twice. */
  const open = db.prepare("SELECT 1 FROM CarTransfer WHERE CarID = ? AND Status = 'In transit'").get(car.CarID);
  if (open) {
    ctx.flash('error', 'That car is already on its way to another branch.');
    return ctx.redirect('/staff/inventory');
  }
  db.prepare(
    "INSERT INTO CarTransfer (CarID, FromBranchID, ToBranchID, ByStaffID, At, Status) VALUES (?, ?, ?, ?, ?, 'In transit')",
  ).run(car.CarID, car.BranchID, target.BranchID, ctx.user.id, nowString());
  logUserActivity(db, ctx.user, 'Car sent', `Car #${car.CarID} left for ${target.Name}`);
  ctx.flash('success', `${car.Brand} ${car.Model} is on its way to ${target.Name}. The branch there confirms it arrives.`);
  return ctx.redirect('/staff/inventory');
}

/* 192: the branch that receives the car confirms it, and only then does the car
   change hands. The person who signed for it is recorded with the time. */
function inventoryArrive(ctx) {
  const db = ctx.db;
  const transfer = db
    .prepare("SELECT * FROM CarTransfer WHERE TransferID = ? AND Status = 'In transit'")
    .get(Number(ctx.params.id));
  if (!transfer) return ctx.notFound();
  const target = db.prepare('SELECT * FROM Branch WHERE BranchID = ?').get(transfer.ToBranchID);
  const car = db.prepare('SELECT * FROM Car WHERE CarID = ?').get(transfer.CarID);
  if (!car || !target) return ctx.notFound();
  db.prepare("UPDATE CarTransfer SET Status = 'Arrived', ArrivedAt = ?, ReceivedBy = ? WHERE TransferID = ?").run(
    nowString(),
    ctx.user.id,
    transfer.TransferID,
  );
  db.prepare('UPDATE Car SET BranchID = ? WHERE CarID = ?').run(target.BranchID, car.CarID);
  refreshCarStatus(db, car.CarID);
  logUserActivity(db, ctx.user, 'Car arrived', `${car.Brand} ${car.Model} arrived at ${target.Name}`);
  ctx.flash('success', `${car.Brand} ${car.Model} arrived at ${target.Name}.`);
  return ctx.redirect('/staff/inventory');
}

/* 192: the sender calls the car back before it is signed for. Only the branch
   that sent it, or the owner, may do this: the branch expecting the car has no
   say in whether it comes. The car never left the sender's books, so nothing
   moves; the journey is closed with a reason, because "why did this car come
   back" is the question somebody asks a month later. */
function inventoryCancelTransfer(ctx) {
  const db = ctx.db;
  const transfer = db
    .prepare("SELECT * FROM CarTransfer WHERE TransferID = ? AND Status = 'In transit'")
    .get(Number(ctx.params.id));
  if (!transfer) return ctx.notFound();
  const mine = ctx.user.role === 'admin' || Number(ctx.user.branchId) === Number(transfer.FromBranchID);
  if (!mine) {
    ctx.flash('error', 'Only the branch that sent the car can call it back.');
    return ctx.redirect('/staff/inventory');
  }
  const form = new Form(ctx.body);
  const reason = form.text('reason', 'Why it is coming back', { max: 200 });
  if (!form.valid() || !reason) {
    ctx.flash('error', firstErrors(form.errors) || 'Write why it is coming back.');
    return ctx.redirect('/staff/inventory');
  }
  db.prepare(
    "UPDATE CarTransfer SET Status = 'Cancelled', CancelledAt = ?, CancelledBy = ?, CancelReason = ? WHERE TransferID = ?",
  ).run(nowString(), ctx.user.id, reason, transfer.TransferID);
  const car = db.prepare('SELECT * FROM Car WHERE CarID = ?').get(transfer.CarID);
  logUserActivity(db, ctx.user, 'Car transfer cancelled', `${car ? `${car.Brand} ${car.Model}` : `Car #${transfer.CarID}`}: ${reason}`);
  ctx.flash('success', 'The transfer is cancelled. The car stays where it is.');
  return ctx.redirect('/staff/inventory');
}

/* 193: the sheet a person carries round the floor. A count is done with a pen:
   the system can print what it believes it has, but only a person standing in
   front of the car can tick it. So this is a plain sheet - every car at one
   branch, in status order, with an empty box beside it - and the reading of the
   ticks is 194's job, not this page's. */
function inventoryCountSheet(ctx) {
  const db = ctx.db;
  const open = db.prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').all();
  const isOwner = ctx.user.role === 'admin' || ctx.user.role === 'manager';
  const asked = Number(ctx.query.branch);
  const wanted = isOwner && Number.isFinite(asked) && asked > 0 ? asked : scopeBranch(ctx);
  const branch = open.find((row) => Number(row.BranchID) === Number(wanted)) || (isOwner ? open[0] : null);
  if (!branch) return ctx.notFound();
  const cars = db
    .prepare(
      `SELECT CarID, Brand, Model, Year, Color, Status, VIN FROM Car
       WHERE BranchID = ? AND DeletedAt IS NULL
       ORDER BY CASE Status WHEN 'Available' THEN 0 WHEN 'Reserved' THEN 1 WHEN 'In Maintenance' THEN 2 ELSE 3 END, Brand, Model`,
    )
    .all(branch.BranchID);
  const rows = cars
    .map(
      (car, index) => `<tr>
        <td class="num">${index + 1}</td>
        <td>${h(`${car.Brand} ${car.Model} ${car.Year}`)}</td>
        <td>${h(car.Color || '—')}</td>
        <td>${h(car.Status)}</td>
        <td class="small">${h(car.VIN || '—')}</td>
        <td class="tick-cell"><input class="tick-box" type="checkbox" name="seen" value="${car.CarID}" aria-label="Seen"></td>
      </tr>`,
    )
    .join('');
  const picker = isOwner
    ? `<form method="get" action="/staff/inventory/count" class="inline">
        <select class="input input-sm" name="branch" aria-label="Branch">
          ${open.map((row) => `<option value="${row.BranchID}"${Number(row.BranchID) === Number(branch.BranchID) ? ' selected' : ''}>${h(row.Name)}</option>`).join('')}
        </select>
        <button class="btn btn-ghost btn-sm" type="submit">Show</button>
      </form>`
    : '';
  const recent = db
    .prepare(
      `SELECT c.CountID, c.CountedAt, c.SeenCount, c.CarsCount, e.Name AS ByName
       FROM StockCount c LEFT JOIN Employee e ON e.EmployeeID = c.CountedBy
       WHERE c.BranchID = ? ORDER BY c.CountedAt DESC, c.CountID DESC LIMIT 5`,
    )
    .all(branch.BranchID);
  const recentRows = recent
    .map(
      (row) => `<li><a href="/staff/inventory/count/${row.CountID}">${h(fmtWallDateTime(row.CountedAt))}</a>
        <span class="muted small">${h(row.ByName || '—')} &middot; ${row.SeenCount} of ${row.CarsCount} seen</span></li>`,
    )
    .join('');
  const body = `
  <div class="print-toolbar no-print">
    <button class="btn btn-primary" type="button" data-print>Print the sheet</button>
    <a class="btn btn-ghost" href="/staff/inventory">Back to the inventory</a>
    ${picker}
  </div>
  ${
    recent.length
      ? `<div class="card no-print"><h2>Recent counts</h2><ul class="count-history">${recentRows}</ul></div>`
      : ''
  }
  <form method="post" action="/staff/inventory/count">
  ${csrfField(ctx)}
  <input type="hidden" name="branch" value="${branch.BranchID}">
  <article class="print-sheet">
    <header class="print-head">
      <h1>Stock count sheet</h1>
      <p class="muted">${h(branch.Name)} &middot; ${h(fmtWallDate(time.today()))}</p>
      <p class="muted small">Tick every car you see on the floor.</p>
      <p class="muted small">${cars.length} cars on the sheet</p>
    </header>
    <table class="print-table">
      <thead><tr><th class="num">#</th><th>The car</th><th>Colour</th><th>Status</th><th>VIN</th><th>Seen</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6" class="muted">No car is at this branch.</td></tr>'}</tbody>
    </table>
    <footer class="print-sign">
      <p>Counted by: ______________</p>
      <p>Signature: ______________</p>
      <p>Date: ______________</p>
    </footer>
  </article>
  <div class="card no-print">
    <h2>Save the count</h2>
    <p class="muted small">Tick what you actually saw on the floor, then save. What you leave unticked comes back as the difference.</p>
    <label class="field"><span>Note</span><input class="input" name="note" maxlength="400" placeholder="Anything the next person should know"></label>
    <div class="form-actions"><button class="btn btn-primary" type="submit">Save the count</button></div>
  </div>
  </form>`;
  return ctx.html(ui.layout(ctx, { title: 'Stock count sheet', body }));
}

/* 194: the ticks come back. Saving a count writes one header and one line per
   car the system had at that branch, so the sheet that was printed and the
   record that is stored are the same list. The page that follows lists what
   nobody ticked: those are the cars the books have and the floor does not. */
function inventoryCountSave(ctx) {
  const db = ctx.db;
  const open = db.prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name').all();
  const isOwner = ctx.user.role === 'admin' || ctx.user.role === 'manager';
  const asked = Number((ctx.body && ctx.body.branch) || 0);
  const wanted = isOwner && asked > 0 ? asked : scopeBranch(ctx);
  const branch = open.find((row) => Number(row.BranchID) === Number(wanted)) || (isOwner ? open[0] : null);
  if (!branch) return ctx.notFound();
  const raw = ctx.body && ctx.body.seen;
  const seen = new Set((Array.isArray(raw) ? raw : raw ? [raw] : []).map((value) => Number(value)));
  const note = String((ctx.body && ctx.body.note) || '').trim().slice(0, 400);
  const cars = db
    .prepare('SELECT CarID FROM Car WHERE BranchID = ? AND DeletedAt IS NULL ORDER BY CarID')
    .all(branch.BranchID);
  if (!cars.length) {
    ctx.flash('error', 'There is no car at this branch to count.');
    return ctx.redirect('/staff/inventory/count');
  }
  const at = nowString();
  const info = db
    .prepare('INSERT INTO StockCount (BranchID, CountedBy, CountedAt, Note, SeenCount, CarsCount) VALUES (?, ?, ?, ?, ?, ?)')
    .run(branch.BranchID, ctx.user.id, at, note || null, cars.filter((car) => seen.has(Number(car.CarID))).length, cars.length);
  const countId = info.lastInsertRowid;
  /* One write per car meant one commit per car: a count on three thousand cars
     took ten seconds to save. The lines now go in as a few multi-row inserts
     inside one transaction, so the whole sheet is a single commit. */
  const LINE_CHUNK = 400;
  db.exec('BEGIN');
  try {
    for (let start = 0; start < cars.length; start += LINE_CHUNK) {
      const slice = cars.slice(start, start + LINE_CHUNK);
      const placeholders = slice.map(() => '(?, ?, ?)').join(', ');
      const values = [];
      for (const car of slice) values.push(countId, car.CarID, seen.has(Number(car.CarID)) ? 1 : 0);
      db.prepare(`INSERT INTO StockCountLine (CountID, CarID, Seen) VALUES ${placeholders}`).run(...values);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  logUserActivity(db, ctx.user, 'Stock count saved', `${branch.Name}: ${cars.filter((car) => seen.has(Number(car.CarID))).length} of ${cars.length} seen`);
  ctx.flash('success', `The count for ${branch.Name} is saved.`);
  return ctx.redirect(`/staff/inventory/count/${countId}`);
}

/** The difference between the books and the floor, for one saved count. */
function inventoryCountView(ctx) {
  const db = ctx.db;
  const count = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, e.Name AS ByName FROM StockCount c
       JOIN Branch b ON b.BranchID = c.BranchID LEFT JOIN Employee e ON e.EmployeeID = c.CountedBy
       WHERE c.CountID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!count) return ctx.notFound();
  if (ctx.user.role !== 'admin' && ctx.user.role !== 'manager' && Number(ctx.user.branchId) !== Number(count.BranchID)) {
    return ctx.forbidden();
  }
  const missing = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Color, c.Status, c.VIN
       FROM StockCountLine l JOIN Car c ON c.CarID = l.CarID
       WHERE l.CountID = ? AND l.Seen = 0
       ORDER BY c.Brand, c.Model`,
    )
    .all(count.CountID);
  const rows = missing
    .map(
      (car) => `<tr>
        <td>${h(`${car.Brand} ${car.Model} ${car.Year}`)}</td>
        <td>${h(car.Color || '—')}</td>
        <td>${h(car.Status)}</td>
        <td class="small">${h(car.VIN || '—')}</td>
        <td><span class="pill pill-cancelled">Not seen</span></td>
      </tr>`,
    )
    .join('');
  const body = `
  <div class="print-toolbar no-print">
    <a class="btn btn-ghost" href="/staff/inventory/count">Back to the sheet</a>
    <a class="btn btn-ghost" href="/staff/inventory">Back to the inventory</a>
  </div>
  <section class="card">
    <div class="card-head"><h1>Stock count</h1><span class="muted small">${h(fmtWallDateTime(count.CountedAt))}</span></div>
    <p class="muted">${h(count.BranchName)} &middot; ${h(count.ByName || '—')}</p>
    <p class="muted small">${count.SeenCount} of ${count.CarsCount} seen</p>
    ${count.Note ? `<p class="muted small">${h(count.Note)}</p>` : ''}
  </section>
  <section class="card">
    <div class="card-head"><h2>Differences</h2><span class="muted small">${missing.length ? `${missing.length} not seen` : 'Nothing missing'}</span></div>
    ${
      missing.length
        ? `<div class="table-wrap"><table class="data" data-no-tools>
      <thead><tr><th>The car</th><th>Colour</th><th>Status</th><th>VIN</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`
        : '<p class="muted">Everything on the sheet was ticked.</p>'
    }
  </section>`;
  return ctx.html(ui.layout(ctx, { title: 'Stock count', body }));
}

/* ---------------------------------------------------------------------------
 * Reports
 * ------------------------------------------------------------------------- */


/* ------------------------------------------------------------------ schema */

const DOCS_DIR = path.join(__dirname, '..', '..', 'public', 'docs');

function schema(ctx) {
  /* 449: the page also reads the schema out of the live database, so it shows
     the tables this build actually has rather than the ones a diagram was drawn
     from. Columns, primary keys and foreign keys come from PRAGMA, which is the
     database describing itself. */
  const names = ctx.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => row.name);
  const tables = names.map((name) => {
    const columns = ctx.db.prepare(`PRAGMA table_info(${JSON.stringify(name)})`).all();
    const keys = ctx.db.prepare(`PRAGMA foreign_key_list(${JSON.stringify(name)})`).all();
    const indexes = ctx.db
      .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL")
      .all(name);
    return { name, columns, keys, indexes };
  });
  const columnRows = (table) =>
    table.columns
      .map(
        (column) => `<tr>
          <td data-label="Column"><code>${h(column.name)}</code>${column.pk ? ' <span class="pill pill-available">key</span>' : ''}</td>
          <td data-label="Type"><span class="muted small">${h(column.type || 'any')}</span></td>
          <td data-label="Null">${column.notnull || column.pk ? '<span class="muted small">no</span>' : '<span class="muted small">yes</span>'}</td>
        </tr>`,
      )
      .join('');
  const keyRows = (table) =>
    table.keys
      .map(
        (key) =>
          `<li><code>${h(key.from)}</code> &rarr; <code>${h(key.table)}.${h(key.to)}</code></li>`,
      )
      .join('');
  const tableCards = tables
    .map(
      (table) => `<section class="card schema-table" id="table-${h(table.name)}" data-schema-table data-search="${h(
        [table.name, ...table.columns.map((c) => c.name)].join(' ').toLowerCase(),
      )}">
      <div class="card-head"><h2><code>${h(table.name)}</code></h2></div>
      <p class="muted small">${table.columns.length} column${table.columns.length === 1 ? '' : 's'}${
        table.keys.length ? `, ${table.keys.length} reference${table.keys.length === 1 ? '' : 's'} to another table` : ''
      }</p>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Column</th><th>Type</th><th>Null</th></tr></thead>
          <tbody>${columnRows(table)}</tbody>
        </table>
      </div>
      ${table.keys.length ? `<h3 class="schema-keys-title">Points at</h3><ul class="schema-keys">${keyRows(table)}</ul>` : ''}
    </section>`,
    )
    .join('');
  const jump = tables
    .map(
      (table) =>
        `<a class="chip" href="#table-${h(table.name)}" data-schema-jump="${h(
          [table.name, ...table.columns.map((c) => c.name)].join(' ').toLowerCase(),
        )}"><code>${h(table.name)}</code></a>`,
    )
    .join('');

  const read = (name) => {
    try {
      return fs.readFileSync(path.join(DOCS_DIR, name), 'utf8');
    } catch {
      return '<p class="muted">Run <code>node scripts/er-diagram.mjs</code> to generate the diagram.</p>';
    }
  };
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Database schema',
      subtitle: 'The seven entities of the assignment diagram, and the tables built around them',
      active: '/staff/schema',
      actions: '<a class="btn" href="/docs/schema-notes.md" download>Schema notes (.md)</a> <a class="btn" href="/docs/index-review.md">Index review</a>',
      body: `
    <section class="card">
      <div class="card-head"><h2>The seven entities</h2></div>
      <p class="muted">Branch, Employee, Customer, Car, Sale, TestDrive and Maintenance, exactly as the assignment draws them. The crow's foot marks the table that holds the foreign key.</p>
      <div class="diagram">${read('er-diagram.svg')}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Supporting tables</h2></div>
      <p class="muted">Everything the application needs beyond the diagram lives in its own table and points back at the seven, so no entity and no attribute of the document is altered.</p>
      <div class="diagram">${read('er-supporting.svg')}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Every table, as the database has it</h2></div>
      <p class="muted">Read out of the database itself, so this page cannot describe a table the build does not have. Type in the box to find a table or a column; the name in the diagram is the name here.</p>
      <label class="field schema-search-field"><span class="field-label">Find a table or a column</span>
        <input class="input" type="search" data-schema-search placeholder="Customer, Price, BranchID" aria-label="Find a table or a column">
      </label>
      <p class="muted small" data-schema-count>${tables.length} tables</p>
      <p class="schema-jump">${jump}</p>
    </section>
    <div class="schema-tables">${tableCards}</div>`,
    }),
  );
}


/* --------------------------------------------------------------- api page */

const API_ENDPOINTS = [
  ['GET', '/api', 'anyone', 'The endpoint list'],
  ['POST', '/api/token', 'anyone', 'Email and password in, a bearer token out'],
  ['GET', '/api/cars', 'anyone', 'List cars: status, brand, model, q, branch, limit, offset'],
  ['GET', '/api/cars/:id', 'anyone', 'One car with its photos and service history'],
  ['POST', '/api/cars', 'admin', 'Create a car'],
  ['PUT', '/api/cars/:id', 'admin', 'Update a car'],
  ['DELETE', '/api/cars/:id', 'admin', 'Delete a car (refused with 409 while it has a sale)'],
  ['GET', '/api/branches', 'anyone', 'Branches with their car counts'],
  ['GET', '/api/sales', 'staff', 'Sales and revenue, branch-scoped for a sales employee'],
  ['GET', '/api/test-drives', 'staff', 'Test drives, same scoping'],
  ['POST', '/api/test-drives', 'customer', 'Book a test drive on an available car'],
  ['GET', '/api/maintenance', 'staff', 'Service jobs with their workshop status'],
  ['GET', '/api/reports/summary', 'staff', 'Sales, revenue, stock value, per branch'],
];

function apiDocs(ctx) {
  const rows = API_ENDPOINTS.map(
    ([method, route, who, what]) =>
      `<tr><td><span class="pill pill-${method === 'GET' ? 'get' : method === 'DELETE' ? 'delete' : 'write'}">${method}</span></td><td><code>${h(route)}</code></td><td>${h(who)}</td><td>${h(what)}</td></tr>`,
  ).join('');
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'REST API',
      subtitle: 'The same data over JSON, for a mobile client or an integration',
      active: '/staff/api',
      actions: `<a class="btn" href="/docs/AutoHub.postman_collection.json" download>Postman collection</a>
        <a class="btn btn-primary" href="/docs/api.md">API reference</a>`,
      body: `
    <section class="card">
      <div class="card-head"><h2>Getting a token</h2></div>
      <p class="muted">Sign in with the same email and password as the web app, then send the token on every call:</p>
      <pre class="code">curl -X POST http://localhost:3000/api/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@autohub.eg","password":"Admin@123"}'

curl -H "Authorization: Bearer &lt;token&gt;" http://localhost:3000/api/cars</pre>
      <p class="muted">Tokens last 12 hours. The JSON API authenticates with the token instead of the session cookie, which is why it does not need a CSRF token: there is no cookie to forge.</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Endpoints</h2></div>
      <div class="table-wrap">
      <table class="table data">
        <thead><tr><th>Method</th><th>Path</th><th>Who</th><th>What</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      </div>
    </section>`,
    }),
  );
}

function reports(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const scope = branchId ? ' AND c.BranchID = ?' : '';
  const params = branchId ? [branchId] : [];

  // 158: the day's takings, in the local day rather than a UTC one, split by
  // how the money came in and by branch. LiveSale, so a voided sale is out.
  /* The day is a Cairo day, bounds and all: a sale at 00:30 belongs to today,
     not to the UTC day that is still yesterday (idea 502). */
  const today = time.today();
  const todayWindow = time.dayWindow(today);
  const todayRows = db
    .prepare(
      `SELECT s.PaymentMethod, COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Taken
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}
       GROUP BY s.PaymentMethod ORDER BY Taken DESC`,
    )
    .all(todayWindow.start, todayWindow.end, ...params);
  const todayTotal = todayRows.reduce((sum, row) => sum + Number(row.Taken || 0), 0);
  const todayCount = todayRows.reduce((sum, row) => sum + Number(row.Sales || 0), 0);
  const todayByBranch = db
    .prepare(
      `SELECT b.Name, COUNT(s.SaleID) AS Sales, COALESCE(SUM(s.Amount), 0) AS Taken
       FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN LiveSale s ON s.CarID = c.CarID AND s.SaleDate >= ? AND s.SaleDate < ?
       ${branchId ? 'WHERE b.BranchID = ?' : ''}
       GROUP BY b.BranchID, b.Name ORDER BY Taken DESC`,
    )
    .all(todayWindow.start, todayWindow.end, ...params);

  /* Money is counted in Cairo months (idea 502): the stored time is UTC, so a
     sale at 00:30 on the 1st is in the new month, not the one before. */
  const byMonth = time
    .monthWindows(6)
    .reverse()
    .map((window) => {
      const row = db
        .prepare(
          `SELECT COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
           FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
           WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
        )
        .get(window.start, window.end, ...params);
      return { Month: window.key, Sales: row.Sales, Revenue: row.Revenue };
    });

  const byBranch = db
    .prepare(
      `SELECT b.Name, COUNT(s.SaleID) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
       FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN LiveSale s ON s.CarID = c.CarID
       ${branchId ? 'WHERE b.BranchID = ?' : ''}
       GROUP BY b.BranchID, b.Name ORDER BY Revenue DESC`,
    )
    .all(...params);

  /* 447: two branches on one chart. The page opens on the two that have taken the
     most, so it says something before anyone picks, and the choice travels in the
     query string so a link to a comparison can be sent to somebody. */
  const compareChoices = branchId ? branches(db).filter((branch) => branch.BranchID === branchId) : branches(db);
  const asked = [Number(ctx.query.a) || 0, Number(ctx.query.b) || 0];
  const busiestBranches = byBranch.filter((row) => Number(row.Revenue) > 0).map((row) => row.Name);
  const pair = [0, 1].map((slot) => {
    const chosen = compareChoices.find((branch) => Number(branch.BranchID) === asked[slot]);
    if (chosen) return chosen;
    const named = compareChoices.find((branch) => branch.Name === busiestBranches[slot]);
    return named || compareChoices[slot] || null;
  });
  const compareMonths = time.monthWindows(6).map((window) => ({
    Month: window.key,
    values: pair.map((branch) => {
      if (!branch) return 0;
      const row = db
        .prepare(
          `SELECT COALESCE(SUM(s.Amount), 0) AS Revenue
           FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
           WHERE s.SaleDate >= ? AND s.SaleDate < ? AND c.BranchID = ?`,
        )
        .get(window.start, window.end, branch.BranchID);
      return Number(row.Revenue) || 0;
    }),
  }));
  const compareSeries = pair
    .map((branch, index) => (branch ? { name: branch.Name, color: charts.PALETTE[index] } : null))
    .filter(Boolean);

  /* 448: next month's sales, or a refusal. The months run from the first sale
     this database records to this month, so an empty month counts as a month of
     history with nothing in it rather than being skipped - otherwise four busy
     months a year apart would look like a year of trading. */
  const currentMonth = time.monthOf(new Date());
  const firstSale = db
    .prepare(`SELECT MIN(s.SaleDate) AS first FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE 1 = 1${scope}`)
    .get(...params).first;
  const shiftMonth = (key, by) => {
    const [year, month] = key.split('-').map(Number);
    const index = month - 1 + by;
    return `${year + Math.floor(index / 12)}-${String(((index % 12) + 12) % 12 + 1).padStart(2, '0')}`;
  };
  let historyMonths = [];
  if (firstSale) {
    const span = forecast.monthsBetween(String(firstSale).slice(0, 7), currentMonth) + 1;
    const taken = db
      .prepare(
        `SELECT substr(s.SaleDate, 1, 7) AS Month, COALESCE(SUM(s.Amount), 0) AS Revenue
         FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
         WHERE 1 = 1${scope} GROUP BY Month`,
      )
      .all(...params);
    const byMonth = new Map(taken.map((row) => [row.Month, Number(row.Revenue) || 0]));
    for (let back = span - 1; back >= 0; back -= 1) {
      const key = shiftMonth(currentMonth, -back);
      historyMonths.push({ key, revenue: byMonth.get(key) || 0 });
    }
  }
  const forecasted = forecast.forecastNextMonth(historyMonths);

  const byBrand = db
    .prepare(
      `SELECT c.Brand, COUNT(*) AS Sales, SUM(s.Amount) AS Revenue
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE 1 = 1${scope}
       GROUP BY c.Brand ORDER BY Revenue DESC LIMIT 8`,
    )
    .all(...params);

  const employeeRows = db
    .prepare(
      `SELECT e.Name, b.Name AS BranchName, COUNT(s.SaleID) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
       FROM Employee e
       JOIN Branch b ON b.BranchID = e.BranchID
       LEFT JOIN LiveSale s ON s.EmployeeID = e.EmployeeID
       WHERE e.Role = 'Sales Employee'${branchId ? ' AND e.BranchID = ?' : ''}
       GROUP BY e.EmployeeID, e.Name, b.Name ORDER BY Revenue DESC`,
    )
    .all(...params);

  const maintenanceByBranch = db
    .prepare(
      `SELECT b.Name, COUNT(m.MaintenanceID) AS Jobs, COALESCE(SUM(m.Cost), 0) AS Cost
       FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN Maintenance m ON m.CarID = c.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       ${branchId ? 'WHERE b.BranchID = ?' : 'WHERE 1 = 1'}
         AND COALESCE(s.Status, 'Completed') = 'Completed'
       GROUP BY b.BranchID, b.Name ORDER BY Cost DESC`,
    )
    .all(...params);

  /* 214: how many jobs each technician carries. A job with no status row is a
     completed one, the same reading the service totals above take. */
  const technicianRows = db
    .prepare(
      `SELECT t.Name, b.Name AS BranchName,
              COUNT(m.MaintenanceID) AS Jobs,
              COALESCE(SUM(CASE WHEN m.MaintenanceID IS NOT NULL AND COALESCE(s.Status, 'Completed') = 'Completed' THEN 1 ELSE 0 END), 0) AS Done
       FROM Technician t
       JOIN Branch b ON b.BranchID = t.BranchID
       LEFT JOIN Maintenance m ON m.TechnicianID = t.TechnicianID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE t.Active = 1${branchId ? ' AND t.BranchID = ?' : ''}
       GROUP BY t.TechnicianID, t.Name, b.Name ORDER BY Jobs DESC, t.Name`,
    )
    .all(...params);

  const topServiceCars = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, COUNT(*) AS Jobs, SUM(m.Cost) AS Cost
       FROM Maintenance m
       JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed'${scope}
       GROUP BY c.CarID, c.Brand, c.Model ORDER BY Cost DESC LIMIT 5`,
    )
    .all(...params);

  /* 216: what the workshop earned, split the way it charges: hours at a rate,
     parts it fitted, and the adjustments somebody signed off. A job with no
     status row is a completed one, the same reading the totals below take. */
  const serviceScope = `WHERE COALESCE(s.Status, 'Completed') = 'Completed'${scope}`;
  const serviceHead = db
    .prepare(
      `SELECT COUNT(*) AS Jobs, COALESCE(SUM(m.Cost), 0) AS Revenue,
              COALESCE(SUM(COALESCE(m.LabourHours, 0) * COALESCE(m.LabourRate, 0)), 0) AS Labour
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID ${serviceScope}`,
    )
    .get(...params);
  const serviceParts = db
    .prepare(
      `SELECT COALESCE(SUM(p.Quantity * p.UnitPrice), 0) AS Parts
       FROM JobPart p JOIN Maintenance m ON m.MaintenanceID = p.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID ${serviceScope}`,
    )
    .get(...params);
  /* A job that predates the line-by-line total carries its old typed number as a
     carried-over adjustment (205). That is revenue, but it is not an adjustment
     somebody signed off today, so the two are counted apart. */
  const serviceAdjustments = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN a.Reason = ? THEN 0 ELSE a.Amount END), 0) AS Adjustments,
              COALESCE(SUM(CASE WHEN a.Reason = ? THEN a.Amount ELSE 0 END), 0) AS Carried
       FROM JobAdjustment a JOIN Maintenance m ON m.MaintenanceID = a.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       ${serviceScope} AND a.ApprovedAt IS NOT NULL`,
    )
    .get(CARRIED_OVER, CARRIED_OVER, ...params);
  const serviceRevenue = {
    Jobs: Number(serviceHead.Jobs || 0),
    Revenue: Number(serviceHead.Revenue || 0),
    Labour: Number(serviceHead.Labour || 0),
    Parts: Number(serviceParts.Parts || 0),
    Adjustments: Number(serviceAdjustments.Adjustments || 0),
    Carried: Number(serviceAdjustments.Carried || 0),
  };

  const totals = db
    .prepare(`SELECT COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue FROM LiveSale s JOIN Car c ON c.CarID = s.CarID WHERE 1 = 1${scope}`)
    .get(...params);
  const maintenanceTotal = db
    .prepare(
      `SELECT COALESCE(SUM(m.Cost), 0) AS Cost, COUNT(*) AS Jobs
       FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE COALESCE(s.Status, 'Completed') = 'Completed'${scope}`,
    )
    .get(...params);
  const inventoryTotal = db
    .prepare(
      `SELECT COUNT(*) AS Cars, COALESCE(SUM(CASE WHEN c.Status IN ('Available', 'Reserved') THEN c.Price ELSE 0 END), 0) AS Value
       FROM Car c WHERE 1 = 1${scope}`,
    )
    .get(...params);

  // Analytics: how many test drives turn into sales, and who spends the most.
  const driveStats = db
    .prepare(
      `SELECT COUNT(*) AS Total,
              SUM(CASE WHEN t.Status = 'Completed' THEN 1 ELSE 0 END) AS Completed,
              SUM(CASE WHEN t.Status = 'NoShow' THEN 1 ELSE 0 END) AS NoShows,
              SUM(CASE WHEN t.Status = 'Completed' AND EXISTS (
                     SELECT 1 FROM LiveSale s WHERE s.CustomerID = t.CustomerID AND s.SaleDate >= t.DriveDate
                   ) THEN 1 ELSE 0 END) AS Converted
       FROM TestDrive t JOIN Car c ON c.CarID = t.CarID WHERE 1 = 1${scope}`,
    )
    .get(...params);
  const conversion = driveStats.Completed ? Math.round((driveStats.Converted / driveStats.Completed) * 100) : 0;
  const topCustomer = db
    .prepare(
      `SELECT cu.Name, COUNT(*) AS Purchases, COALESCE(SUM(s.Amount), 0) AS Spent
       FROM LiveSale s JOIN Customer cu ON cu.CustomerID = s.CustomerID JOIN Car c ON c.CarID = s.CarID
       WHERE 1 = 1${scope}
       GROUP BY cu.CustomerID, cu.Name ORDER BY Spent DESC LIMIT 1`,
    )
    .get(...params);
  /* Six Cairo months, each counted inside its own bounds (idea 502). */
  const windows = time.monthWindows(6);
  const branchMonths = windows.flatMap((window) =>
    db
      .prepare(
        `SELECT b.Name, ? AS Month, COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Taken
         FROM LiveSale s JOIN Car c ON c.CarID = s.CarID JOIN Branch b ON b.BranchID = c.BranchID
         WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}
         GROUP BY b.Name ORDER BY b.Name`,
      )
      .all(window.key, window.start, window.end, ...params),
  );
  const monthKeys = windows.map((window) => window.key);
  // Every branch gets a row, including the ones that sold nothing: a grid that
  // hides two of five branches reads as if they had no takings to report.
  const branchNames = db
    .prepare(`SELECT Name FROM Branch ${branchId ? 'WHERE BranchID = ?' : ''} ORDER BY BranchID`)
    .all(...params)
    .map((row) => row.Name);
  const cellsOf = (branch, month) => {
    const found = branchMonths.find((row) => row.Name === branch && row.Month === month);
    return found ? found.Sales : 0;
  };
  // 159: the money beside the count - two cars is not two cars' worth.
  const takenOf = (branch, month) => {
    const found = branchMonths.find((row) => row.Name === branch && row.Month === month);
    return found ? Number(found.Taken || 0) : 0;
  };

  const table = (headers, rows, emptyText) => `
    <div class="table-wrap">
      <table class="data">
        <thead><tr>${headers.map((header, index) => `<th${index ? ' class="num"' : ''}>${h(header)}</th>`).join('')}</tr></thead>
        <tbody>${rows.length ? rows.join('') : `<tr><td colspan="${headers.length}" class="muted">${h(emptyText)}</td></tr>`}</tbody>
      </table>
    </div>`;

  // The same numbers as the table below, drawn: a manager reading six months
  // of revenue should not have to add up a column in their head.
  const revenueChart = charts.barChart(
    [...byMonth].reverse().map((row) => ({ label: fmtMonth(row.Month), value: Number(row.Revenue) || 0 })),
    { format: charts.fullNumber },
  );

  const compareTable = table(
    ['Month', ...compareSeries.map((line) => line.name), 'Difference'],
    [...compareMonths].reverse().map((row) => {
      const difference = row.values[0] - row.values[1];
      /* The difference is money like the other two cells, negative when the second
         branch took more. Writing it as a signed string of my own ("+EGP ...") put
         an English EGP and a stray plus into the Arabic page, because the
         dictionary knows "EGP 1,234" and "EGP -1,234" and not a third shape. */
      return `<tr><td>${h(fmtMonth(row.Month))}</td><td class="num">${money(row.values[0])}</td><td class="num">${money(row.values[1])}</td><td class="num">${money(difference)}</td></tr>`;
    }),
    'No sales yet.',
  );

  const monthTable = table(
    ['Month', 'Sales', 'Revenue'],
    byMonth.map((row) => `<tr><td>${h(fmtMonth(row.Month))}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Revenue)}</td></tr>`),
    'No sales yet.',
  );
  // 43: the last two months side by side, so "are we up or down" is a glance.
  const [thisMonth, lastMonth] = byMonth;
  const change = (now, before) => {
    if (!before) return '-';
    const pct = Math.round(((Number(now) - Number(before)) / Number(before)) * 100);
    return `${pct > 0 ? '+' : ''}${pct}%`;
  };
  const monthCompare = thisMonth
    ? table(
        ['', 'This month', 'Last month', 'Change'],
        [
          `<tr><td>Sales</td><td class="num">${thisMonth.Sales}</td><td class="num">${lastMonth ? lastMonth.Sales : '-'}</td><td class="num">${change(thisMonth.Sales, lastMonth && lastMonth.Sales)}</td></tr>`,
          `<tr><td>Revenue</td><td class="num">${money(thisMonth.Revenue)}</td><td class="num">${lastMonth ? money(lastMonth.Revenue) : '-'}</td><td class="num">${change(thisMonth.Revenue, lastMonth && lastMonth.Revenue)}</td></tr>`,
        ],
        'No sales yet.',
      )
    : '<p class="muted">No sales yet.</p>';

  /* 237: the year so far, from 1 January in Cairo months to the end of the
     current month, so a December sale at 00:30 lands in December. The card is
     a total, not a trend: the six months above answer "which way", this one
     answers "how much this year". */
  const yearKey = time.monthOf(new Date()).slice(0, 4);
  const ytd = db
    .prepare(
      `SELECT COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
    )
    .get(time.monthWindow(`${yearKey}-01`).start, time.monthWindow(time.monthOf(new Date())).end, ...params);
  const yearCard = table(
    ['', yearKey],
    [
      `<tr><td>Sales</td><td class="num">${ytd.Sales}</td></tr>`,
      `<tr><td>Revenue</td><td class="num">${money(ytd.Revenue)}</td></tr>`,
    ],
    'No sales yet.',
  );

  /* 240, 241 and 242: three averages a manager asks for in one breath. Each is
     counted from what the app already holds: days on the floor from the intake
     record for the cars still for sale, the sale price from every live sale,
     and test drives from the completed ones, so a cancelled booking is not
     counted as a customer who drove the car. */
  const avgDays = db
    .prepare(
      `SELECT COUNT(*) AS Cars, AVG(julianday('now') - julianday(i.ArrivedAt)) AS Days
       FROM Car c JOIN CarIntake i ON i.CarID = c.CarID
       WHERE c.Status = 'Available'${scope}`,
    )
    .get(...params);
  const avgPrice = db
    .prepare(
      `SELECT COUNT(*) AS Sales, AVG(s.Amount) AS Amount
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       WHERE 1 = 1${scope}`,
    )
    .get(...params);
  const completedDrives = db
    .prepare(
      `SELECT COUNT(*) AS Drives
       FROM TestDrive t JOIN Car c ON c.CarID = t.CarID
       WHERE t.Status = 'Completed'${scope}`,
    )
    .get(...params).Drives;
  /* 269: the average discount actually given, from the approved discount
     requests, where both the asking price and the agreed amount are recorded.
     A pending request is not a discount yet, so it stays out. */
  const discount = db
    .prepare(
      `SELECT COUNT(*) AS Approvals, AVG(AskingPrice - Amount) AS Off, AVG(AskingPrice) AS Asking
       FROM DiscountApproval
       WHERE Status = 'Approved' AND AskingPrice > 0`,
    )
    .get();
  const discountOff = Number(discount.Approvals) ? Math.round(Number(discount.Off)) : null;
  const discountPct = Number(discount.Approvals) && Number(discount.Asking) ? ((Number(discount.Off) / Number(discount.Asking)) * 100).toFixed(1) : null;

  /* 270: how long a customer takes from the first thing we recorded about them
     to the day they bought. The first contact is the earliest of a note on their
     record and a test drive they booked; a sale dated before any contact is a
     record error, not a fast sale, so it is left out. */
  const enquiry = db
    .prepare(
      `WITH first_contact AS (
         SELECT CustomerID, MIN(at) AS at FROM (
           SELECT CustomerID, CreatedAt AS at FROM InteractionLog
           UNION ALL
           SELECT CustomerID, DriveDate AS at FROM TestDrive
         ) GROUP BY CustomerID
       )
       SELECT COUNT(*) AS Sales, AVG(julianday(s.SaleDate) - julianday(f.at)) AS Days
       FROM LiveSale s JOIN first_contact f ON f.CustomerID = s.CustomerID
       WHERE julianday(s.SaleDate) >= julianday(f.at)`,
    )
    .get();
  const enquiryDays = Number(enquiry.Sales) ? Math.round(Number(enquiry.Days)) : null;

  const averagesCard = `<div class="table-wrap"><table class="data">
      <thead><tr><th>What</th><th class="num">Figure</th></tr></thead>
      <tbody>
        <tr><td>Average days in stock</td><td class="num">${avgDays.Cars ? Math.round(avgDays.Days) : '-'}</td></tr>
        <tr><td>Average sale price</td><td class="num">${avgPrice.Sales ? money(avgPrice.Amount) : '-'}</td></tr>
        <tr><td>Test drives per sale</td><td class="num">${avgPrice.Sales ? (completedDrives / avgPrice.Sales).toFixed(1) : '-'}</td></tr>
        <tr><td>Average discount given</td><td class="num">${discountOff === null ? '-' : `${money(discountOff)} (${discountPct}%)`}</td></tr>
        <tr><td>Average time from enquiry to sale</td><td class="num">${enquiryDays === null ? '-' : enquiryDays}</td></tr>
      </tbody>
    </table></div>`;

  /* 265: this month against the same month a year ago. The card above compares
     consecutive months, which answers "are we up on last month"; this one
     answers "are we up on last year", which is the comparison a showroom owner
     makes. Both months are Cairo months, so a sale at 00:30 counts on the day it
     happened. */
  const thisMonthKey = time.monthOf(new Date());
  const [yearNow, monthNow] = thisMonthKey.split('-').map(Number);
  const lastYearKey = `${yearNow - 1}-${String(monthNow).padStart(2, '0')}`;
  const monthFigure = (key) => {
    const window = time.monthWindow(key);
    return db
      .prepare(
        `SELECT COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
         FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
         WHERE s.SaleDate >= ? AND s.SaleDate < ?${scope}`,
      )
      .get(window.start, window.end, ...params);
  };
  const nowMonth = monthFigure(thisMonthKey);
  const yearAgo = monthFigure(lastYearKey);
  const yearCompare = table(
    ['', 'This month', 'The same month last year', 'Change'],
    [
      `<tr><td>Sales</td><td class="num">${nowMonth.Sales}</td><td class="num">${yearAgo.Sales || 'None recorded'}</td><td class="num">${change(nowMonth.Sales, yearAgo.Sales)}</td></tr>`,
      `<tr><td>Revenue</td><td class="num">${money(nowMonth.Revenue)}</td><td class="num">${yearAgo.Revenue ? money(yearAgo.Revenue) : 'None recorded'}</td><td class="num">${change(nowMonth.Revenue, yearAgo.Revenue)}</td></tr>`,
    ],
    'No sales yet.',
  );

  // 44: the branch table carries each branch's share of the revenue.
  const revenueTotal = byBranch.reduce((sum, row) => sum + Number(row.Revenue || 0), 0);
  const share = (value) => (revenueTotal ? `${Math.round((Number(value) / revenueTotal) * 100)}%` : '-');
  /* 232: the same branches, drawn. A manager comparing five branches reads a row
     of bars faster than five numbers, and the bars carry the same figures the
     table does - the chart is a second reading of one set of numbers, not a
     second set. */
  const branchChart = charts.hBarChart(
    byBranch.map((row) => ({ label: row.Name, value: Number(row.Revenue) || 0 })),
    { format: charts.fullNumber },
  );
  const branchTable = table(
    ['Branch', 'Sales', 'Revenue', 'Share'],
    byBranch.map(
      (row) =>
        `<tr><td>${h(row.Name)}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Revenue)}</td><td class="num">${share(row.Revenue)}</td></tr>`,
    ),
    'No sales yet.',
  );
  // 160: what kind of car actually sells - the catalogue carries the body type
  // in CarSpec, and a brand table does not answer it.
  const byBodyType = db
    .prepare(
      `SELECT COALESCE(sp.BodyType, 'Unknown') AS BodyType, COUNT(*) AS Sales, COALESCE(SUM(s.Amount), 0) AS Revenue
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE 1 = 1${scope}
       GROUP BY BodyType ORDER BY Revenue DESC`,
    )
    .all(...params);
  const bodyTotal = byBodyType.reduce((sum, row) => sum + Number(row.Revenue || 0), 0);

  const brandTable = table(
    ['Brand', 'Sales', 'Revenue'],
    byBrand.map((row) => `<tr><td>${h(row.Brand)}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Revenue)}</td></tr>`),
    'No sales yet.',
  );
  /* 233: the same rows drawn. Two bars answer "which kind of car earns" at a
     glance; the table underneath keeps the sales counts and shares the bars
     do not show. */
  const bodyTypeChart = charts.hBarChart(
    byBodyType.map((row) => ({ label: row.BodyType, value: Number(row.Revenue) || 0 })),
    { format: charts.fullNumber },
  );
  const bodyTypeTable = table(
    ['Car type', 'Sales', 'Revenue', 'Share'],
    byBodyType.map(
      (row) =>
        `<tr><td>${h(row.BodyType)}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Revenue)}</td><td class="num">${bodyTotal ? `${Math.round((Number(row.Revenue) / bodyTotal) * 100)}%` : '-'}</td></tr>`,
    ),
    'No sales yet.',
  );
  const employeeTable = table(
    ['Employee', 'Branch', 'Sales', 'Revenue'],
    employeeRows.map(
      (row) => `<tr><td>${h(row.Name)}</td><td>${h(row.BranchName)}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Revenue)}</td></tr>`,
    ),
    'No sales employees.',
  );
  const maintenanceBranchTable = table(
    ['Branch', 'Completed jobs', 'Cost'],
    maintenanceByBranch.map((row) => `<tr><td>${h(row.Name)}</td><td class="num">${row.Jobs}</td><td class="num">${money(row.Cost)}</td></tr>`),
    'No service jobs.',
  );
  /* 216: the figure itself, with the lines it is made of under it. A job that
     has not been signed off yet is not in here: its adjustments are not revenue. */
  const serviceAverage = serviceRevenue.Jobs ? serviceRevenue.Revenue / serviceRevenue.Jobs : 0;
  const serviceRevenueTable = table(
    ['Line', 'Amount'],
    [
      `<tr><td><strong>Revenue</strong></td><td class="num"><strong>${money(serviceRevenue.Revenue)}</strong></td></tr>`,
      `<tr><td>Labour</td><td class="num">${money(serviceRevenue.Labour)}</td></tr>`,
      `<tr><td>Parts</td><td class="num">${money(serviceRevenue.Parts)}</td></tr>`,
      `<tr><td>Approved adjustments</td><td class="num">${money(serviceRevenue.Adjustments)}</td></tr>`,
      `<tr><td>Carried over work</td><td class="num">${money(serviceRevenue.Carried)}</td></tr>`,
      `<tr><td>Completed jobs</td><td class="num">${serviceRevenue.Jobs}</td></tr>`,
      `<tr><td>Average per job</td><td class="num">${money(serviceAverage)}</td></tr>`,
    ],
    'No completed service work yet.',
  );
  const technicianTable = table(
    ['Technician', 'Branch', 'Jobs', 'Open jobs', 'Completed jobs'],
    technicianRows.map(
      (row) =>
        `<tr><td>${h(row.Name)}</td><td>${h(row.BranchName)}</td><td class="num">${row.Jobs}</td><td class="num">${Number(row.Jobs) - Number(row.Done)}</td><td class="num">${row.Done}</td></tr>`,
    ),
    'No technicians.',
  );
  const monthBranchTable = table(
    ['Branch', ...monthKeys.map((month) => `${fmtMonth(month).split(' ')[0]} ${month.slice(2, 4)}`), 'Total'],
    branchNames.map(
      (branch) =>
        `<tr><td>${h(branch)}</td>${monthKeys.map((month) => `<td class="num">${cellsOf(branch, month)}</td>`).join('')}<td class="num"><strong>${monthKeys.reduce((sum, month) => sum + cellsOf(branch, month), 0)}</strong></td></tr>`,
    ),
    'No sales yet.',
  );
  const monthBranchMoneyTable = table(
    ['Branch', ...monthKeys.map((month) => `${fmtMonth(month).split(' ')[0]} ${month.slice(2, 4)}`), 'Total'],
    branchNames.map(
      (branch) =>
        `<tr><td>${h(branch)}</td>${monthKeys.map((month) => `<td class="num">${money(takenOf(branch, month))}</td>`).join('')}<td class="num"><strong>${money(monthKeys.reduce((sum, month) => sum + takenOf(branch, month), 0))}</strong></td></tr>`,
    ),
    'No sales yet.',
  );
  const serviceCarTable = table(
    ['Car', 'Jobs', 'Cost'],
    topServiceCars.map(
      (row) => `<tr><td>${h(row.Brand)} ${h(row.Model)} <span class="muted small">${ui.stockNo(row.CarID)}</span></td><td class="num">${row.Jobs}</td><td class="num">${money(row.Cost)}</td></tr>`,
    ),
    'No service jobs.',
  );

  const exportKeys = [
    ['sales', 'Sales'],
    ['inventory', 'Stock'],
    ['testdrives', 'Test drives'],
    ['profit', 'Profit'],
    ['turnover', 'Turnover'],
    ['deadstock', 'Slow movers'],
    ['requests', 'Purchase requests'],
    ['nophoto', 'Cars with no photo'],
    ['noprice', 'Cars with no price'],
    ['nophone', 'Customers with no phone'],
    ['staffactivity', 'Staff activity per day'],
    ['failedlogins', 'Failed logins'],
  ];
  const exportRow = exportPolicy.mayExport(db, ctx.user) ? `
  <section class="card">
    <div class="card-head"><h2>Every report as a file</h2></div>
    <p class="muted small">Each report leaves as Excel, CSV or a print view you can save as PDF.</p>
    <div class="table-wrap">
    <table class="data">
      <thead><tr><th>Report</th><th>Excel</th><th>CSV</th><th>Print / PDF</th></tr></thead>
      <tbody>
        ${exportKeys
          .map(
            ([key, label]) => `<tr>
          <td data-label="Report">${h(label)}</td>
          <td data-label="Excel"><a class="btn btn-ghost btn-sm" href="/staff/export/${key}.xlsx">Excel</a></td>
          <td data-label="CSV"><a class="btn btn-ghost btn-sm" href="/staff/export/${key}.csv">CSV</a></td>
          <td data-label="Print"><a class="btn btn-ghost btn-sm" href="/staff/reports/${key}/print">Print</a></td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    </div>
  </section>` : '';

  // 158: the day's takings, built before the body so it can sit at the top.
  const methodRows = todayRows.length
    ? todayRows
        .map((row) => `<tr><td>${h(row.PaymentMethod)}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Taken)}</td></tr>`)
        .join('')
    : '<tr><td colspan="3" class="muted">No money has come in today yet.</td></tr>';
  const branchTodayRows = todayByBranch
    .map((row) => `<tr><td>${h(row.Name)}</td><td class="num">${row.Sales}</td><td class="num">${money(row.Taken)}</td></tr>`)
    .join('');

  /* 266: what the numbers on this page are not. A report that looks like a
     showroom's own figures should say plainly that the showroom is invented. */
  const notCard = `
  <section class="card">
    <div class="card-head"><h2>What this data is not</h2></div>
    <ul class="doc-terms muted">
      <li>Every car, customer, price and sale here was generated for the demo. Nothing on this page describes a real person or a real car.</li>
      <li>Payments are recorded, not taken: there is no card or bank connection, so a sale here never moves money.</li>
      <li>Part prices, labour rates and warranty terms are sample values, not a manufacturer's.</li>
      <li>Nothing is imported from outside the app, so a figure is only as complete as what staff typed in.</li>
    </ul>
  </section>`;

  /* The page grew to nine thousand pixels of reports, and the two things a manager
     opens it for - today's numbers and the two-branch comparison - ended up far
     down it. A row of anchors at the top gets them there in one click, and the
     order of the page is left as staff already know it. */
  const jumpNav = `<nav class="jump-nav" id="jump-nav" aria-label="Jump to a report">
    ${[
      ['#today-takings', 'Today'],
      ['#sales-by-month', 'Sales by month'],
      ['#forecast-next-month', 'Next month'],
      ['#compare-branches', 'Two branches'],
      ['#this-year', 'This year'],
      ['#averages', 'Averages'],
      ['#employees', 'Employees'],
    ]
      .map(([href, label]) => `<a class="jump-link" href="${href}">${h(label)}</a>`)
      .join('')}
  </nav>`;

  const body = `
  ${jumpNav}
  ${notCard}
  ${exportRow}
  <section class="card" id="today-takings">
    <div class="card-head">
      <h2>Today's takings</h2>
      <span class="muted small">${fmtDate(today)}</span>
    </div>
    <div class="stat-row">
      <div class="stat"><span class="stat-label">Taken today</span><strong>${money(todayTotal)}</strong></div>
      <div class="stat"><span class="stat-label">Cars sold today</span><strong>${todayCount}</strong></div>
    </div>
    <div class="grid-2">
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>How it was paid</th><th class="num">Sales</th><th class="num">Collected</th></tr></thead>
          <tbody>${methodRows}</tbody>
        </table>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Branch</th><th class="num">Sales</th><th class="num">Collected</th></tr></thead>
          <tbody>${branchTodayRows}</tbody>
        </table>
      </div>
    </div>
  </section>

  <div class="stat-row">
    <div class="stat"><span class="stat-label">Cars sold</span><strong>${totals.Sales}</strong></div>
    <div class="stat"><span class="stat-label">Sales revenue</span><strong>${money(totals.Revenue)}</strong></div>
    <div class="stat"><span class="stat-label">Stock value</span><strong>${money(inventoryTotal.Value)}</strong><span class="muted small">${Number(inventoryTotal.Cars).toLocaleString('en-US')} cars on the books</span></div>
    <div class="stat"><span class="stat-label">Maintenance cost</span><strong>${money(maintenanceTotal.Cost)}</strong><span class="muted small">${maintenanceTotal.Jobs} completed jobs</span></div>
  </div>

  <div class="grid-2">
    <section class="card" id="sales-by-month"><div class="card-head"><h2>Sales by month</h2></div>${revenueChart}${monthTable}<p class="muted small">Each month counts the sales dated inside it, in Cairo months.</p></section>
    <section class="card"><div class="card-head"><h2>Sales by branch</h2></div>${branchChart}${branchTable}</section>
  </div>
  <section class="card" id="forecast-next-month">
    <div class="card-head"><h2>Next month</h2></div>
    ${forecasted.ok
      ? `<div class="stat-row"><div class="stat"><span class="stat-label">Forecast revenue</span><strong>${money(forecasted.value)}</strong></div></div>
    ${table(
      ['Month', 'Revenue'],
      [...forecasted.months].reverse().map((row) => `<tr><td>${h(fmtMonth(row.key))}</td><td class="num">${money(row.revenue)}</td></tr>`),
      'No sales yet.',
    )}
    <p class="muted small">The average of the twelve months from ${h(fmtMonth(forecasted.first))} to ${h(fmtMonth(forecasted.last))}, and nothing more than that: no seasonal adjustment, and a month with no sale counts as zero.</p>`
      : `<p class="muted">No forecast: ${forecasted.have} month${forecasted.have === 1 ? '' : 's'} of recorded sales, and a forecast needs ${forecasted.need}. The app will not guess a figure from less than a year of history.</p>`}
  </section>
  <section class="card" id="compare-branches">
    <div class="card-head"><h2>Two branches, one chart</h2></div>
    <form class="toolbar" method="get" action="/staff/reports">
      <label class="muted small" for="compare-a">First branch</label>
      <select class="input" id="compare-a" name="a">${compareChoices
        .map((branch) => `<option value="${branch.BranchID}"${pair[0] && pair[0].BranchID === branch.BranchID ? ' selected' : ''}>${h(branch.Name)}</option>`)
        .join('')}</select>
      <label class="muted small" for="compare-b">Second branch</label>
      <select class="input" id="compare-b" name="b">${compareChoices
        .map((branch) => `<option value="${branch.BranchID}"${pair[1] && pair[1].BranchID === branch.BranchID ? ' selected' : ''}>${h(branch.Name)}</option>`)
        .join('')}</select>
      <button class="btn btn-ghost" type="submit">Compare</button>
    </form>
    ${compareSeries.length === 2 ? charts.groupedBarChart(
      compareMonths.map((row) => ({ label: fmtMonth(row.Month), values: row.values })),
      { series: compareSeries, format: charts.fullNumber },
    ) : '<p class="muted">There is only one branch in scope, so there is nothing to compare it with.</p>'}
    ${compareSeries.length === 2 ? compareTable : ''}
    <p class="muted small">Each pair of bars counts the live sales dated inside that Cairo month, one bar per branch, and the table repeats the same figures so the chart can be checked. A month with no sale reads 0. The demo's recorded sales start in August 2026, so the months before that are empty in this database rather than missing from the chart.</p>
  </section>
  <section class="card">
      <div class="card-head"><h2>How leads convert</h2></div>
      <div class="stat-row">
        <div class="stat"><span class="stat-label">Test drives</span><strong>${driveStats.Total}</strong><span class="muted small">${driveStats.Completed || 0} completed</span></div>
        <div class="stat"><span class="stat-label">No-shows</span><strong>${driveStats.NoShows || 0}</strong><span class="muted small">did not turn up</span></div>
        <div class="stat"><span class="stat-label">Sales</span><strong>${totals.Sales}</strong></div>
        <div class="stat"><span class="stat-label">Conversion</span><strong>${conversion}%</strong><span class="muted small">${driveStats.Converted || 0} of ${driveStats.Completed || 0} ended in a sale</span></div>
      </div>
      <p class="muted small">${topCustomer ? `Top customer: <strong>${h(topCustomer.Name)}</strong> - ${topCustomer.Purchases} purchase${topCustomer.Purchases === 1 ? '' : 's'}, ${money(topCustomer.Spent)} in total.` : 'No customer has bought a car yet.'}</p>
  </section>
  <section class="card"><div class="card-head"><h2>This month against last month</h2></div>${monthCompare}<p class="muted small">The change is the difference between the two columns as a share of last month.</p></section>

  <section class="card"><div class="card-head"><h2>This month against the same month last year</h2></div>${yearCompare}<p class="muted small">The same Cairo month one year earlier, so the comparison is like for like.</p></section>

  <section class="card" id="this-year"><div class="card-head"><h2>This year so far</h2></div><p class="muted">From 1 January to today, counted in Cairo months.</p>${yearCard}<p class="muted small">Every live sale dated this year, added up. A voided sale is not counted.</p></section>

  <section class="card" id="averages"><div class="card-head"><h2>Averages</h2></div><p class="muted">Cars on the floor today, every sale on record, and completed test drives for each car sold.</p>${averagesCard}
    <ul class="muted small notes">
      <li>Average days in stock: the days from each car's arrival to today, averaged over the cars for sale now.</li>
      <li>Average sale price: the mean of every live sale, all time.</li>
      <li>Test drives per sale: completed test drives divided by live sales.</li>
      <li>Average discount given: the agreed amount off the asking price on approved discount requests, and that as a share of the asking price.</li>
      <li>Average time from enquiry to sale: days from the first thing recorded about the customer, a note on their record or a test drive they booked, to the day they bought.</li>
    </ul>
  </section>
  <section class="card"><div class="card-head"><h2>Branches, month by month</h2></div>${monthBranchTable}</section>
  <section class="card"><div class="card-head"><h2>Takings by branch, month by month</h2></div>${monthBranchMoneyTable}</section>
  <section class="card"><div class="card-head"><h2>Sales by brand</h2></div>${brandTable}</section>
  <section class="card"><div class="card-head"><h2>Sales by body type</h2></div>${bodyTypeChart}${bodyTypeTable}</section>
  <section class="card" id="employees"><div class="card-head"><h2>Employee performance</h2></div>${employeeTable}</section>
  <div class="grid-2">
    <section class="card"><div class="card-head"><h2>Maintenance cost by branch</h2></div>${maintenanceBranchTable}</section>
    <section class="card"><div class="card-head"><h2>Most expensive cars to service</h2></div>${serviceCarTable}</section>
  </div>
  <section class="card"><div class="card-head"><h2>Jobs per technician</h2></div>${technicianTable}</section>
  <section class="card"><div class="card-head"><h2>Service revenue</h2></div>${serviceRevenueTable}</section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Reports',
      subtitle: branchId ? 'Sales, inventory and maintenance for your branch' : 'Sales, inventory, employees and maintenance for every branch',
      body,
      active: '/staff/reports',
      actions: `${ui.refreshButton()}${ui.printButton()}`,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * Car photos
 * ------------------------------------------------------------------------- */

/**
 * What the staff did in the last day, newest first. Every write already records
 * an ActivityLog row; this is the page that reads them back, so a manager can
 * see who changed a price or moved a car without opening the database.
 */
function activityFeed(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  /* 250: a date range, remembered for the person who set it. The page used to
     show a fixed 24 hours. A range typed here is saved against the user, so the
     next visit opens on the same days instead of resetting; asking for the last
     day again clears it. The stored dates are Cairo days, converted to the
     stored UTC bounds so a late-evening entry lands on the right day. */
  const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const wanted = { from: ctx.query.from, to: ctx.query.to };
  const savedRow = readNamedPreference(db, ctx.user, 'activity.range');
  let saved = savedRow && savedRow.Theme ? savedRow.Theme : null;
  if (ctx.query.reset === '1') {
    saved = null;
    saveNamedPreference(db, ctx.user, 'activity.range', '');
  } else if (isDate(wanted.from) && isDate(wanted.to)) {
    saved = `${wanted.from}..${wanted.to}`;
    saveNamedPreference(db, ctx.user, 'activity.range', saved);
  }
  const remembered = typeof saved === 'string' && saved.includes('..') ? saved.split('..') : null;
  const range = remembered && isDate(remembered[0]) && isDate(remembered[1]) ? { from: remembered[0], to: remembered[1] } : null;

  /* 484: one person's trail, when a name is picked. The list of names comes from
     the same window as the log, so it never offers someone who did nothing in the
     range on screen; the pick rides in the address bar rather than the saved
     preference, because a forgotten name filter looks like an empty log. */
  const who = typeof ctx.query.who === 'string' ? ctx.query.who.trim().slice(0, 80) : '';
  const whoClause = who ? ' AND l.ActorName = ?' : '';
  const bounds = range
    ? [time.dayWindow(range.from).start, time.dayWindow(range.to).end]
    : null;

  const rows = bounds
    ? db
        .prepare(
          `SELECT l.LogID, l.ActorType, l.ActorName, l.Action, l.Details, l.CreatedAt
           FROM ActivityLog l
           WHERE l.CreatedAt >= ? AND l.CreatedAt < ?${whoClause}
           ORDER BY l.CreatedAt DESC, l.LogID DESC
           LIMIT 200`,
        )
        .all(...bounds, ...(who ? [who] : []))
    : db
        .prepare(
          `SELECT l.LogID, l.ActorType, l.ActorName, l.Action, l.Details, l.CreatedAt
           FROM ActivityLog l
           WHERE l.CreatedAt >= datetime('now', '-24 hours')${whoClause}
           ORDER BY l.CreatedAt DESC, l.LogID DESC
           LIMIT 200`,
        )
        .all(...(who ? [who] : []));

  /* The picker offers the people who acted in the last month, not only those in
     the range on screen: the demo's own history is a week old, and a picker with
     one empty choice is no filter at all. The count is left off because it would
     be a month's count next to a day's table. */
  const people = db
    .prepare(
      `SELECT DISTINCT ActorName AS Name FROM ActivityLog
       WHERE CreatedAt >= datetime('now', '-30 days') AND ActorName IS NOT NULL AND ActorName <> ''
       ORDER BY ActorName LIMIT 60`,
    )
    .all();

  const counts = rows.reduce((tally, row) => {
    tally[row.Action] = (tally[row.Action] || 0) + 1;
    return tally;
  }, {});
  const summary = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([action, count]) => `<span class="pill">${h(action)} <strong>${count}</strong></span>`)
    .join(' ');

  const body = `
  <form class="toolbar" method="get" action="/staff/activity">
    <label class="muted small">From <input class="input input-sm" type="date" name="from" value="${range ? h(range.from) : ''}"></label>
    <label class="muted small">To <input class="input input-sm" type="date" name="to" value="${range ? h(range.to) : ''}"></label>
    <label class="muted small">Who
      <select class="input input-sm" name="who">
        <option value="">Everyone</option>
        ${people
          .map(
            (person) =>
              `<option value="${h(person.Name)}"${person.Name === who ? ' selected' : ''}>${h(person.Name)}</option>`,
          )
          .join('')}
      </select>
    </label>
    <button class="btn btn-sm" type="submit">Show</button>
    ${range ? '<a class="btn btn-ghost btn-sm" href="/staff/activity?reset=1">Last 24 hours</a>' : ''}
  </form>
  <section class="card">
  <div class="card-head"><h2>Activity log</h2></div>
  ${range
    ? `<p class="muted"><span>Showing</span> <strong>${h(time.formatDate(range.from))}</strong> <span>to</span> <strong>${h(time.formatDate(range.to))}</strong></p>`
    : '<p class="muted">Everything recorded in the last 24 hours, newest first.</p>'}
  ${who ? `<p class="muted">Only what <strong>${h(who)}</strong> did, newest first.</p>` : ''}
  <div class="pill-row">${summary || '<span class="muted">Nothing has been changed yet today.</span>'}</div>
  <div class="table-wrap"><table class="data">
    <thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
    <tbody>${
      rows.length
        ? rows
            .map(
              (row) => `<tr>
        <td class="nowrap">${h(fmtDateTime(row.CreatedAt))}</td>
        <td>${h(row.ActorName || 'System')}<div class="muted small">${h(row.ActorType || '')}</div></td>
        <td>${h(row.Action)}</td>
        <td>${h(row.Details || '')}</td>
      </tr>`,
            )
            .join('')
        : `<tr><td colspan="4" class="muted">${who ? 'Nothing recorded for this person in this range.' : 'No activity in the last day.'}</td></tr>`
    }</tbody>
  </table></div>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Activity',
      subtitle: 'Who changed what, in the last day',
      body,
      active: '/staff/activity',
      actions: ui.printButton(),
    }),
  );
}

/**
 * 499: the changelog, as a page.
 *
 * The file is the source: the page renders CHANGELOG.md itself, so a round that
 * is written down is a round a reader can find in the app, and there is no
 * second copy to keep in step.
 */
function changelogPage(ctx) {
  const fs = require('node:fs');
  const path = require('node:path');
  const { toHtml } = require('../markdown');
  let html = '';
  let missing = '';
  try {
    html = toHtml(fs.readFileSync(path.join(__dirname, '..', '..', 'CHANGELOG.md'), 'utf8'))
      // The page already carries the word: the layout's heading and the card
      // head above this text both say "Changelog", so the file's own first
      // heading would be the third time on one page.
      .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');
  } catch (err) {
    missing = 'The changelog file could not be read on this deployment.';
  }
  const body = `
  <section class="card doc-page">
    <div class="card-head"><h2>Changelog</h2></div>
    <p class="muted small">Rendered from CHANGELOG.md in the repository, so the page and the file are the same text.</p>
    ${missing ? `<p class="muted">${h(missing)}</p>` : `<div class="doc-body">${html}</div>`}
  </section>`;
  return ctx.html(
    ui.staffLayout(ctx, { title: 'Changelog', subtitle: 'What each round was for', body, active: '/staff/changelog', actions: ui.printButton() }),
  );
}

/**
 * 500: the handover note, and the count behind it.
 *
 * The note is a file in the repository. The count of unfinished items is read
 * from IDEAS.md when the page is opened, so it cannot say "a few left" while the
 * file lists thirty.
 */
function handoverPage(ctx) {
  const fs = require('node:fs');
  const path = require('node:path');
  const { toHtml } = require('../markdown');
  let html = '';
  let missing = '';
  try {
    html = toHtml(fs.readFileSync(path.join(__dirname, '..', '..', 'HANDOVER.md'), 'utf8'))
      // Same reason as the changelog: the heading is already on the page.
      .replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');
  } catch (err) {
    missing = 'The handover file could not be read on this deployment.';
  }
  let open = null;
  try {
    const ideas = fs.readFileSync(path.join(__dirname, '..', '..', 'IDEAS.md'), 'utf8');
    open = (ideas.match(/^\[ \] /gm) || []).length;
  } catch (err) {
    open = null;
  }
  const body = `
  <section class="card doc-page">
    <div class="card-head"><h2>Handover note</h2></div>
    <p class="muted small">${open === null ? 'The list of items could not be read on this deployment.' : `<span>Items still open in the ideas file:</span> <strong>${open}</strong>`}</p>
    ${missing ? `<p class="muted">${h(missing)}</p>` : `<div class="doc-body">${html}</div>`}
  </section>`;
  return ctx.html(
    ui.staffLayout(ctx, { title: 'Handover', subtitle: 'What is finished, and what is not', body, active: '/staff/handover', actions: ui.printButton() }),
  );
}

/* 196: the training notes. One page per role, printable, so a person can be
   handed a login and a sheet of paper that says what the login is for. The
   allowed and refused lists come from the same matrix the guards follow. */
function trainingIndex(ctx) {
  const { GUIDES } = require('../training');
  const cards = GUIDES.map(
    (guide) => `<li class="guide-card">
      <a href="/staff/guide/${guide.key}"><strong>${h(guide.label)}</strong></a>
      <p class="muted small">${h(guide.who)}</p>
    </li>`,
  ).join('');
  const body = `
  <section class="card">
    <p class="muted">One page per role: what the role is for, where the day starts, and what the server refuses. Print it and hand it over with the login.</p>
    <ul class="guide-list">${cards}</ul>
  </section>`;
  return ctx.html(ui.staffLayout(ctx, { title: 'Training notes', body, active: '/staff/guide' }));
}

function trainingNote(ctx) {
  const { GUIDES, capabilitiesFor } = require('../training');
  const guide = GUIDES.find((row) => row.key === String(ctx.params.role));
  if (!guide) return ctx.notFound();
  const { can, cannot } = capabilitiesFor(guide.role);
  const startRows = guide.start
    .map(
      (step, index) => `<li><a href="${step.href}"><strong>${h(step.label)}</strong></a>
        <span class="muted small">${h(step.note)}</span></li>`,
    )
    .join('');
  const list = (rows) => (rows.length ? rows.map((row) => `<li>${h(row.what)}</li>`).join('') : '');
  const body = `
  <div class="print-toolbar no-print">
    <button class="btn btn-primary" type="button" onclick="window.print()">Print this page</button>
    <a class="btn btn-ghost" href="/staff/guide">Back to the guides</a>
  </div>
  <article class="print-sheet guide-sheet">
    <header class="print-head">
      <h1>${h(guide.label)}</h1>
      <p class="muted">${h(guide.who)}</p>
    </header>
    <p>${h(guide.intro)}</p>
    <h2>Start here</h2>
    <ol class="guide-steps">${startRows}</ol>
    <h2>What this role may do</h2>
    <ul class="guide-can">${list(can)}</ul>
    ${
      cannot.length
        ? `<h2>What it may not do</h2>
    <ul class="guide-cannot">${list(cannot)}</ul>
    <p class="muted small">The server refuses these, not only the page: the button is hidden and the address is turned away.</p>`
        : ''
    }
    <p class="guide-watch">${h(guide.watch)}</p>
  </article>`;
  return ctx.html(ui.staffLayout(ctx, { title: guide.label, body, active: '/staff/guide' }));
}

/**
 * The role matrix: what each of the three roles may do, with the route that
 * enforces it next to the row. Read this before handing someone a login.
 */

/* 369: the status rules, with a picture of them.
 *
 * The four car states, the five a test drive can end in, and the moves a service
 * job may make are written in three places in the code; this page draws them from
 * those same constants, so the explanation cannot describe a rule the app does
 * not keep. Every state is a chip, every allowed move an arrow, and the sentence
 * under each row says what causes it.
 */
function statusRulesPage(ctx) {
  const { CAR_STATUSES, DRIVE_STATUSES, driveStatusLabel } = require('../statuses');
  const chip = (value, kind = '') => `<span class="status-chip${kind ? ` status-chip-${kind}` : ''}">${h(value)}</span>`;
  const arrow = '<span class="status-arrow" aria-hidden="true">&rarr;</span>';

  const CAR_WHY = {
    Available: 'On the floor: nobody holds it and no job is open on it.',
    Reserved: 'A customer asked for it or holds it for a few hours while they decide.',
    Sold: 'A sale is recorded. The car leaves the catalogue and cannot be booked again.',
    'In Maintenance': 'A service job is open on it, so it is in the workshop and not for sale.',
  };
  const carFlow = CAR_STATUSES.map((status) => `${chip(status)}<div class="muted small">${h(CAR_WHY[status] || '')}</div>`).join('');

  const jobRows = Object.entries(JOB_TRANSITIONS)
    .map(
      ([from, moves]) => `<tr>
        <td>${chip(from)}</td>
        <td>${moves.length ? moves.map((to) => chip(to)).join(' ') : '<span class="muted">Nowhere: a finished job does not move again.</span>'}</td>
      </tr>`,
    )
    .join('');

  const driveFlow = DRIVE_STATUSES.map((status) => chip(driveStatusLabel(status))).join(' ');

  const body = `
  <section class="card">
    <div class="card-head"><h2>A car</h2><span class="muted small">${CAR_STATUSES.length} states</span></div>
    <p class="muted">The state is stored on the car and re-derived whenever something that affects it changes, so a car cannot sit in the wrong one.</p>
    <div class="status-flow">${carFlow}</div>
  </section>

  <section class="card">
    <div class="card-head"><h2>A service job</h2><span class="muted small">${Object.keys(JOB_TRANSITIONS).length} states</span></div>
    <p class="muted">The moves below are the only ones the console offers and the only ones the server accepts.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>From</th><th>May move to</th></tr></thead>
      <tbody>${jobRows}</tbody>
    </table></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>A test drive</h2><span class="muted small">${DRIVE_STATUSES.length} outcomes</span></div>
    <p class="muted">A no-show is an outcome of its own: the customer did not arrive, which is neither a drive that happened nor a cancellation they asked for.</p>
    <div class="status-flow">${driveFlow}</div>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Status rules',
      subtitle: 'What each state means, and what may move it',
      body,
      active: '/staff/status-rules',
    }),
  );
}

function roleMatrix(ctx) {
  const { ROLES: R, CAPABILITIES } = require('../permissions');
  const label = { admin: 'Admin', manager: 'Manager', employee: 'Sales employee', customer: 'Customer' };
  const rows = CAPABILITIES.map(
    (row) => `<tr>
      <td>${h(row.what)}<div class="muted small"><code>${row.method ? `${h(row.method)} ` : ''}${h(row.route)}</code></div></td>
      ${R.map((role) =>
        row.roles.includes(role)
          ? '<td class="yes">Yes</td>'
          : '<td class="no muted">No</td>',
      ).join('')}
    </tr>`,
  ).join('');
  const body = `
  <p class="muted">Three roles, and the route that enforces each line. A sales employee sees only their own branch; an admin sees every branch. <a href="/staff/status-rules">What each car, job and test drive status means</a>.</p>
  <div class="table-wrap"><table class="data role-matrix">
    <thead><tr><th>What</th>${R.map((role) => `<th>${h(label[role])}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Roles',
      subtitle: 'What each role may do',
      body,
      active: '/staff/roles',
    }),
  );
}


/**
 * How long the cars on the floor have been standing, and the ten that have been
 * standing longest without selling. Both count from Car.ArrivalDate: a car that
 * arrived three months ago and has not sold is the one tying up money.
 */
/**
 * 246: every gap in the records, in one place.
 *
 * Each of these was built as its own report, and a manager who does not already
 * know which report to open will not find them. This page counts each gap and
 * links to the report that lists it, so the answer to "what is missing" is one
 * page rather than five. A gap with nothing in it still shows, as a zero, so a
 * clean page means something.
 */
function dataHealth(ctx) {
  const db = ctx.db;
  const count = (sql, ...params) => Number(db.prepare(sql).get(...params).n || 0);

  const gaps = [
    {
      label: 'Cars with no photo',
      rows: count("SELECT COUNT(*) AS n FROM Car c WHERE c.DeletedAt IS NULL AND c.Status <> 'Sold' AND NOT EXISTS (SELECT 1 FROM CarPhoto p WHERE p.CarID = c.CarID)"),
      href: '/staff/export/nophoto.csv',
    },
    {
      label: 'Cars with no price',
      rows: count("SELECT COUNT(*) AS n FROM Car c WHERE c.DeletedAt IS NULL AND c.Status <> 'Sold' AND (c.Price IS NULL OR c.Price = 0)"),
      href: '/staff/export/noprice.csv',
    },
    {
      label: 'Cars with no arrival date',
      rows: count("SELECT COUNT(*) AS n FROM Car c LEFT JOIN CarIntake i ON i.CarID = c.CarID WHERE c.DeletedAt IS NULL AND c.Status <> 'Sold' AND i.CarID IS NULL"),
      href: '/staff/stock-ageing',
    },
    {
      label: 'Customers with no phone',
      rows: count("SELECT COUNT(*) AS n FROM Customer WHERE Phone IS NULL OR TRIM(Phone) = ''"),
      href: '/staff/export/nophone.csv',
    },
    {
      label: 'Sales with no recorded cost',
      rows: count('SELECT COUNT(*) AS n FROM LiveSale s LEFT JOIN CarIntake i ON i.CarID = s.CarID WHERE i.CarID IS NULL'),
      href: '/staff/export/profit.csv',
    },
  ];

  const rows = gaps
    .map(
      (gap) => `<tr>
        <td>${h(gap.label)}</td>
        <td class="num">${gap.rows ? gap.rows.toLocaleString('en-US') : '0'}</td>
        <td><a class="btn btn-ghost btn-sm" href="${gap.href}">Open the report</a></td>
      </tr>`,
    )
    .join('');
  const total = gaps.reduce((sum, gap) => sum + gap.rows, 0);

  const body = `
  <section class="card">
    <div class="card-head"><h2>What is missing from the records</h2></div>
    <p class="muted">Across the whole group, every branch. Each row counts one kind of gap and opens the report that lists it.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Gap</th><th class="num">Rows</th><th>Where to fix it</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    ${total === 0 ? '<p class="muted small">Nothing is missing. Every row above is zero.</p>' : `<p class="muted small"><strong>${total.toLocaleString('en-US')}</strong> <span>gaps in total</span></p>`}
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, { title: 'Data health', subtitle: 'The gaps in the records, in one place', body, active: '/staff/data-health', actions: ui.printButton() }),
  );
}

function stockAgeing(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const scope = branchId ? ' AND c.BranchID = ?' : '';
  const params = branchId ? [branchId] : [];

  const bands = [
    ['0-30 days', 0, 30],
    ['31-60 days', 31, 60],
    ['61-90 days', 61, 90],
    ['91-180 days', 91, 180],
    ['Over 180 days', 181, 100000],
  ];
  const counts = db
    .prepare(
      `SELECT CASE
                WHEN age <= 30 THEN '0-30 days'
                WHEN age <= 60 THEN '31-60 days'
                WHEN age <= 90 THEN '61-90 days'
                WHEN age <= 180 THEN '91-180 days'
                ELSE 'Over 180 days' END AS Band,
              COUNT(*) AS Cars, COALESCE(SUM(c.Price), 0) AS Value
       FROM (SELECT c.*, CAST(julianday('now') - julianday(c.ArrivalDate) AS INTEGER) AS age
             FROM Car c
             WHERE c.DeletedAt IS NULL AND c.Status = 'Available'${scope}) c
       GROUP BY Band`,
    )
    .all(...params);
  const byBand = new Map(counts.map((row) => [row.Band, row]));

  const ageingRows = bands
    .map(([label]) => {
      const row = byBand.get(label) || { Cars: 0, Value: 0 };
      return `<tr><td>${h(label)}</td><td class="num">${row.Cars}</td><td class="num">${money(row.Value)}</td></tr>`;
    })
    .join('');

  const slow = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Price, c.ArrivalDate, b.Name AS BranchName,
              CAST(julianday('now') - julianday(c.ArrivalDate) AS INTEGER) AS Days
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.DeletedAt IS NULL AND c.Status = 'Available'
         AND NOT EXISTS (SELECT 1 FROM LiveSale s WHERE s.CarID = c.CarID)${scope}
       ORDER BY Days DESC, c.Price DESC LIMIT 10`,
    )
    .all(...params);

  const slowRows = slow.length
    ? slow
        .map(
          (car) => `<tr>
        <td><a href="/cars/${car.CarID}">${h(car.Brand)} ${h(car.Model)}</a><div class="muted small">${h(car.BranchName)}</div></td>
        <td class="num">${car.Year}</td>
        <td class="num">${car.Days}</td>
        <td class="num">${money(car.Price)}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="4" class="muted">Every car on the floor has sold at least once.</td></tr>';

  /* 235: the other half of the same question. The slow list counts cars that
     have not sold; this one counts cars that did, from the day each arrived to
     the day it sold. A car with no arrival date cannot be counted, and a sale
     dated before the arrival is a typo rather than a fast sale, so both stay
     out instead of printing a negative number of days. */
  const fast = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Price, b.Name AS BranchName,
              CAST(julianday(s.SaleDate) - julianday(c.ArrivalDate) AS INTEGER) AS Days
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       WHERE c.DeletedAt IS NULL AND c.ArrivalDate IS NOT NULL
         AND julianday(s.SaleDate) >= julianday(c.ArrivalDate)${scope}
       ORDER BY Days ASC, s.SaleDate DESC LIMIT 10`,
    )
    .all(...params);

  const fastRows = fast.length
    ? fast
        .map(
          (car) => `<tr>
        <td><a href="/cars/${car.CarID}">${h(car.Brand)} ${h(car.Model)}</a><div class="muted small">${h(car.BranchName)}</div></td>
        <td class="num">${car.Year}</td>
        <td class="num">${car.Days}</td>
        <td class="num">${money(car.Price)}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="4" class="muted">No car has sold yet, so there is nothing to compare.</td></tr>';

  /* 481: the cars where waiting has already cost money. A car over sixty days
     old whose most recent price change was a cut is the one a manager should see
     first: the floor has been paid for and the sticker has already come down.
     Only the latest change counts, so a car marked down and later put back up
     does not sit here as if it were still reduced. */
  const marked = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Price, b.Name AS BranchName,
              CAST(julianday('now') - julianday(c.ArrivalDate) AS INTEGER) AS Days,
              ph.OldPrice, ph.NewPrice, ph.ChangedAt
       FROM Car c
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN CarPriceHistory ph ON ph.PriceHistoryID = (
         SELECT p2.PriceHistoryID FROM CarPriceHistory p2
         WHERE p2.CarID = c.CarID
         ORDER BY p2.ChangedAt DESC, p2.PriceHistoryID DESC LIMIT 1)
       WHERE c.DeletedAt IS NULL AND c.Status = 'Available' AND c.ArrivalDate IS NOT NULL
         AND julianday('now') - julianday(c.ArrivalDate) > 60
         AND ph.NewPrice < ph.OldPrice${scope}
       ORDER BY Days DESC, c.Price DESC LIMIT 12`,
    )
    .all(...params);

  const markedRows = marked.length
    ? marked
        .map(
          (car) => `<tr>
        <td><a href="/cars/${car.CarID}">${h(car.Brand)} ${h(car.Model)}</a><div class="muted small">${h(car.BranchName)}</div></td>
        <td class="num">${car.Days}</td>
        <td class="num">${money(car.OldPrice)}</td>
        <td class="num">${money(car.NewPrice)}</td>
        <td class="num">${money(car.OldPrice - car.NewPrice)}</td>
        <td class="nowrap">${h(fmtDate(car.ChangedAt))}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="6" class="muted">No car over sixty days has been marked down.</td></tr>';

  const body = `
  <section class="card">
    <div class="card-head"><h2>Aged and marked down</h2></div>
    <p class="muted">Cars that have stood more than sixty days and whose last price change was a cut. The oldest are first, because waiting has already cost the most there.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Car</th><th class="num">Days in stock</th><th class="num">Was</th><th class="num">Now</th><th class="num">Cut</th><th>Changed</th></tr></thead>
      <tbody>${markedRows}</tbody>
    </table></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>How long the stock has been standing</h2></div>
    <p class="muted">Counted from the day each car arrived at the showroom, for the cars on sale today. A reserved car is not counted here, so the total matches the catalogue.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Age</th><th class="num">Cars</th><th class="num">Stock value</th></tr></thead>
      <tbody>${ageingRows}</tbody>
    </table></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>The ten cars that have been standing longest</h2></div>
    <p class="muted">Available cars that have never sold, oldest arrival first.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Car</th><th class="num">Year</th><th class="num">Days in stock</th><th class="num">Price</th></tr></thead>
      <tbody>${slowRows}</tbody>
    </table></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>The ten cars that sold fastest</h2></div>
    <p class="muted">Cars sold at least once, from the day they arrived to the day they sold, shortest first.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Car</th><th class="num">Year</th><th class="num">Days to sell</th><th class="num">Price</th></tr></thead>
      <tbody>${fastRows}</tbody>
    </table></div>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, { title: 'Stock ageing', subtitle: 'What has been standing, and for how long', body, active: '/staff/stock-ageing', actions: ui.printButton() }),
  );
}

function carPhotoUpload(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();

  const file = (ctx.files || []).find((entry) => entry.field === 'photo');
  const caption = typeof ctx.body.caption === 'string' ? ctx.body.caption.trim().slice(0, 80) : '';
  try {
    const saved = photos.saveUploadedPhoto(file);
    photos.addPhoto(db, car.CarID, { url: saved.url, fileName: saved.fileName, caption: caption || null });
    logUserActivity(db, ctx.user, 'Car photo uploaded', `Car #${car.CarID} ${car.Brand} ${car.Model}`);
    ctx.flash('success', 'Photo uploaded.');
  } catch (err) {
    ctx.flash('error', err.message);
  }
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

/**
 * 124: the order of a car's photos.
 *
 * The drag in the browser fills one hidden field with the ids in their new
 * order; the Earlier and Later buttons post one id and a direction. Both land
 * here, and the order is written for this car only.
 */
function carPhotoOrder(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  const count = photos.setOrder(db, car.CarID, ctx.body.order);
  logUserActivity(db, ctx.user, 'Photo order changed', `Car #${car.CarID}: ${count} photo(s)`);
  ctx.flash('success', 'Photo order saved.');
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

function carPhotoMove(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  const moved = photos.movePhoto(db, car.CarID, Number(ctx.params.photoId), String(ctx.body.direction || ''));
  if (moved) logUserActivity(db, ctx.user, 'Photo order changed', `Car #${car.CarID}: photo #${ctx.params.photoId} moved ${ctx.body.direction}`);
  ctx.flash(moved ? 'success' : 'error', moved ? 'Photo moved.' : 'That photo cannot move any further.');
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

function carPhotoPrimary(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  photos.setPrimary(db, car.CarID, Number(ctx.params.photoId));
  ctx.flash('success', 'Main photo changed.');
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

function carPhotoDelete(ctx) {
  const db = ctx.db;
  const car = findCarInScope(ctx, Number(ctx.params.id));
  if (!car) return ctx.notFound();
  photos.removePhoto(db, car.CarID, Number(ctx.params.photoId));
  logUserActivity(db, ctx.user, 'Car photo removed', `Car #${car.CarID} ${car.Brand} ${car.Model}`);
  ctx.flash('success', 'Photo removed.');
  return ctx.redirect(`/staff/cars/${car.CarID}/edit`);
}

/* 180: one page for a staff account, with the branch and the role it carries.
   A sales employee sees their own; an admin can open anyone's from the list at
   the bottom, which is the way to answer "who is at Giza and what can they do"
   without going through the edit form. */
function profilePage(ctx) {
  const db = ctx.db;
  const wanted = ctx.params && ctx.params.id ? Number(ctx.params.id) : Number(ctx.user.id);
  if (wanted !== Number(ctx.user.id) && ctx.user.role !== 'admin') return ctx.forbidden();
  const person = db
    .prepare(
      `SELECT e.*, sa.Email, sa.DeactivatedAt, b.Name AS BranchName, b.Location AS BranchLocation
         FROM Employee e
         JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID
         JOIN Branch b ON b.BranchID = e.BranchID
        WHERE e.EmployeeID = ?`,
    )
    .get(wanted);
  if (!person) return ctx.notFound();

  const month = time.monthWindow(time.monthOf(new Date()));
  const sold = db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(s.Amount), 0) AS total
         FROM LiveSale s WHERE s.EmployeeID = ? AND s.SaleDate >= ? AND s.SaleDate < ?`,
    )
    .get(wanted, month.start, month.end);
  const waiting = db
    .prepare("SELECT COUNT(*) AS n FROM DiscountApproval WHERE EmployeeID = ? AND Status = 'Pending'")
    .get(wanted).n;

  const row = (label, value) => `<div class="profile-row"><dt>${h(label)}</dt><dd>${value}</dd></div>`;
  const team =
    ctx.user.role === 'admin'
      ? db
          .prepare(
            `SELECT e.EmployeeID, e.Name, e.Role, b.Name AS BranchName
               FROM Employee e JOIN Branch b ON b.BranchID = e.BranchID
              ORDER BY b.Name, e.Name`,
          )
          .all()
          .map(
            (mate) => `<tr>
        <td><a href="/staff/profile/${mate.EmployeeID}">${h(mate.Name)}</a></td>
        <td>${h(mate.Role === 'Admin' ? 'Administrator' : 'Sales employee')}</td>
        <td>${h(mate.BranchName)}</td>
      </tr>`,
          )
          .join('')
      : '';

  /* 182: what a switched-off account means for the work it already did. */
  const offNote = person.DeactivatedAt
    ? '<p class="flash flash-info">This account is switched off. Everything it sold stays on the records with this person\'s name on it, and an admin can switch the account back on from the staff list.</p>'
    : '';

  const body = `
  ${offNote}
  <section class="card">
    <div class="card-head"><h2>${h(person.Name)}</h2><span class="muted small">${h(person.Role === 'Admin' ? 'Administrator' : 'Sales employee')}</span></div>
    <dl class="profile-list">
      ${row('Role', h(person.Role === 'Admin' ? 'Administrator' : 'Sales employee'))}
      ${row('Branch', `<a href="/b/${h(String(person.BranchName).toLowerCase().replace(/[^a-z0-9]+/g, '-'))}">${h(person.BranchName)}</a> <span class="muted small">${h(person.BranchLocation)}</span>`)}
      ${row('Email', h(person.Email))}
      ${row('Phone', `<span class="num-ltr" dir="ltr">${h(person.Phone)}</span>`)}
      ${row('Salary', money(person.Salary))}
      ${row('Sold this month', `${sold.n} <span class="muted small">${money(sold.total)} in total</span>`)}
      ${waiting ? row('Discounts waiting for the owner', `${waiting} waiting`) : ''}
    </dl>
  </section>
  ${
    team
      ? `<section class="card">
    <div class="card-head"><h2>The team</h2><span class="muted small">Every staff account, by branch</span></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Name</th><th>Role</th><th>Branch</th></tr></thead>
      <tbody>${team}</tbody>
    </table></div>
  </section>`
      : ''
  }`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: wanted === Number(ctx.user.id) ? 'My profile' : `${person.Name}`,
      subtitle: 'The branch and the role this account carries',
      body,
      active: '/staff/profile',
    }),
  );
}

/* 183: the note the person on the desk leaves for the next one.
   One per branch per day, written on a page of its own and shown on the
   dashboard, so it is in front of whoever opens the console next. */
function branchFor(ctx) {
  const fallback = ctx.db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID LIMIT 1').get();
  return ctx.user.role === 'admin'
    ? (scopeBranch(ctx) || Number(ctx.user.branchId) || (fallback && fallback.BranchID))
    : Number(ctx.user.branchId);
}

function shiftNotePage(ctx) {
  const db = ctx.db;
  const branchId = branchFor(ctx);
  const branch = db.prepare('SELECT * FROM Branch WHERE BranchID = ?').get(branchId);
  if (!branch) return ctx.notFound();
  const today = time.today();
  const rows = db
    .prepare(
      `SELECT n.*, e.Name AS AuthorName FROM ShiftNote n
         LEFT JOIN Employee e ON e.EmployeeID = n.AuthorID
        WHERE n.BranchID = ? ORDER BY n.Day DESC LIMIT 7`,
    )
    .all(branchId);
  const todays = rows.find((row) => row.Day === today);
  /* 184: the handover list. Open items carry over from shift to shift until
     somebody ticks them off; the last few done ones stay visible so the next
     person can see what was closed and by whom. */
  const open = db
    .prepare(
      `SELECT h.*, e.Name AS AddedName FROM ShiftHandover h
         LEFT JOIN Employee e ON e.EmployeeID = h.AddedBy
        WHERE h.BranchID = ? AND h.DoneAt IS NULL ORDER BY h.AddedAt`,
    )
    .all(branchId);
  const done = db
    .prepare(
      `SELECT h.*, e.Name AS DoneName FROM ShiftHandover h
         LEFT JOIN Employee e ON e.EmployeeID = h.DoneBy
        WHERE h.BranchID = ? AND h.DoneAt IS NOT NULL ORDER BY h.DoneAt DESC LIMIT 5`,
    )
    .all(branchId);
  const handoverRows = open
    .map(
      (item) => `<tr>
        <td>${h(item.Text)}</td>
        <td class="muted small">${h(item.AddedName || '')}</td>
        <td class="num"><form method="post" action="/staff/handover/${item.ItemID}/done" class="inline">${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Ticked off</button></form></td>
      </tr>`,
    )
    .join('');
  const doneRows = done
    .map((item) => `<tr><td>${h(item.Text)}</td><td class="muted small">${h(item.DoneName || '')}</td><td class="muted small">${h(String(item.DoneAt || '').slice(0, 10))}</td></tr>`)
    .join('');
  const history = rows
    .filter((row) => row.Day !== today)
    .map((row) => `<tr><td>${h(row.Day)}</td><td>${h(row.Note)}</td><td class="muted small">${h(row.AuthorName || '')}</td></tr>`)
    .join('');

  const body = `
  <section class="card">
    <div class="card-head"><h2>Today's note</h2><span class="muted small">${h(branch.Name)}</span></div>
    <form method="post" action="/staff/shift-note" class="form-card">
      ${csrfField(ctx)}
      <label class="field">
        <span class="field-label">What the next shift should know</span>
        <textarea class="input" name="note" rows="4" maxlength="1000" placeholder="A lift is out of order, a customer is coming back at four, the cash drawer is short.">${h(todays ? todays.Note : '')}</textarea>
      </label>
      <div class="form-actions"><button class="btn btn-primary" type="submit">${todays ? 'Save the note' : 'Write the note'}</button></div>
    </form>
  </section>
  <section class="card">
    <div class="card-head"><h2>Handover list</h2><span class="muted small">${open.length ? `${open.length} still open` : 'Nothing open'}</span></div>
    <p class="muted small">The note is what happened today. This is what still has to happen: an item stays here, shift after shift, until somebody ticks it off.</p>
    ${
      open.length
        ? `<div class="table-wrap"><table class="data">
      <thead><tr><th>What</th><th>Added by</th><th></th></tr></thead>
      <tbody>${handoverRows}</tbody>
    </table></div>`
        : ''
    }
    <form method="post" action="/staff/handover" class="form-card">
      ${csrfField(ctx)}
      <label class="field">
        <span class="field-label">Add something the next shift has to do</span>
        <input class="input" name="text" maxlength="300" placeholder="Call the customer about the missing spare part">
      </label>
      <div class="form-actions"><button class="btn btn-primary" type="submit">Add to the list</button></div>
    </form>
  </section>
  ${
    doneRows
      ? `<section class="card">
    <div class="card-head"><h2>Ticked off lately</h2><span class="muted small">The last few</span></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>What</th><th>Ticked off by</th><th>Day</th></tr></thead>
      <tbody>${doneRows}</tbody>
    </table></div>
  </section>`
      : ''
  }
  ${
    history
      ? `<section class="card">
    <div class="card-head"><h2>Earlier notes</h2><span class="muted small">The last week</span></div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Day</th><th>Note</th><th>Written by</th></tr></thead>
      <tbody>${history}</tbody>
    </table></div>
  </section>`
      : ''
  }`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Shift note',
      subtitle: 'One note a day for this branch',
      body,
      active: '/staff/shift-note',
    }),
  );
}

function handoverAdd(ctx) {
  const db = ctx.db;
  const branchId = branchFor(ctx);
  const form = new Form(ctx.body);
  const text = form.text('text', 'What has to happen', { max: 300 });
  if (!form.valid() || !text) {
    ctx.flash('error', firstErrors(form.errors) || 'Write what has to happen first.');
    return ctx.redirect('/staff/shift-note');
  }
  db.prepare('INSERT INTO ShiftHandover (BranchID, Text, AddedBy, AddedAt) VALUES (?, ?, ?, ?)').run(
    branchId,
    text,
    ctx.user.id,
    nowString(),
  );
  logUserActivity(db, ctx.user, 'Handover item added', text.slice(0, 60));
  ctx.flash('success', 'Added to the handover list.');
  return ctx.redirect('/staff/shift-note');
}

function handoverDone(ctx) {
  const db = ctx.db;
  const branchId = branchFor(ctx);
  const item = db.prepare('SELECT * FROM ShiftHandover WHERE ItemID = ?').get(Number(ctx.params.id));
  if (!item || item.BranchID !== branchId) return ctx.notFound();
  db.prepare('UPDATE ShiftHandover SET DoneAt = ?, DoneBy = ? WHERE ItemID = ?').run(nowString(), ctx.user.id, item.ItemID);
  logUserActivity(db, ctx.user, 'Handover item ticked off', item.Text.slice(0, 60));
  ctx.flash('success', 'Ticked off.');
  return ctx.redirect('/staff/shift-note');
}

/* 185: the button says who is at the desk. Pressing it again closes the shift
   rather than piling up rows, and one person can only be on duty once. */
function dutyToggle(ctx) {
  const db = ctx.db;
  const branchId = branchFor(ctx);
  const open = db.prepare('SELECT * FROM ShiftDuty WHERE StaffID = ? AND EndedAt IS NULL').get(ctx.user.id);
  if (open) {
    db.prepare('UPDATE ShiftDuty SET EndedAt = ? WHERE DutyID = ?').run(nowString(), open.DutyID);
    logUserActivity(db, ctx.user, 'Shift closed', '');
    ctx.flash('success', 'Your shift is closed.');
  } else {
    db.prepare('INSERT INTO ShiftDuty (StaffID, BranchID, StartedAt, EndedAt) VALUES (?, ?, ?, NULL)').run(
      ctx.user.id,
      branchId,
      nowString(),
    );
    logUserActivity(db, ctx.user, 'On duty', '');
    ctx.flash('success', 'On duty now.');
  }
  return ctx.redirect('/staff');
}

function shiftNoteSave(ctx) {
  const db = ctx.db;
  const branchId = branchFor(ctx);
  const form = new Form(ctx.body);
  const note = form.text('note', 'The note', { required: false, max: 1000 });
  const today = time.today();
  if (!note) {
    db.prepare('DELETE FROM ShiftNote WHERE BranchID = ? AND Day = ?').run(branchId, today);
    ctx.flash('success', 'The note for today is cleared.');
    return ctx.redirect('/staff/shift-note');
  }
  db.prepare(
    `INSERT INTO ShiftNote (BranchID, Day, Note, AuthorID, UpdatedAt) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (BranchID, Day) DO UPDATE SET Note = excluded.Note, AuthorID = excluded.AuthorID, UpdatedAt = excluded.UpdatedAt`,
  ).run(branchId, today, note, ctx.user.id, nowString());
  logUserActivity(db, ctx.user, 'Shift note written', `${note.slice(0, 60)}`);
  ctx.flash('success', 'Saved. Whoever opens the console next sees it.');
  return ctx.redirect('/staff/shift-note');
}

/* 296: one box that finds a car by the number on its plate, a model by name, or
   a customer by the number they call from. A sales employee only sees their own
   branch's cars and parts; a customer belongs to no branch, so anyone on the
   team can find one by name, phone or email. */
function consoleSearch(ctx) {
  const db = ctx.db;
  const raw = String(ctx.query.q || '').trim().slice(0, 60);
  const branchId = scopeBranch(ctx);
  const escaped = raw.toLowerCase().replace(/[\\%_]/g, (ch) => `\\${ch}`);
  const like = `%${escaped}%`;
  const digits = raw.replace(/[^0-9]/g, '');

  const cars = raw
    ? db
        .prepare(
          `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Plate, c.VIN, c.Status, b.Name AS BranchName
           FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
           WHERE c.DeletedAt IS NULL
             AND (? IS NULL OR c.BranchID = ?)
             AND (lower(coalesce(c.Plate, '')) LIKE ? ESCAPE '\\'
               OR lower(coalesce(c.VIN, '')) LIKE ? ESCAPE '\\'
               OR lower(c.Brand) LIKE ? ESCAPE '\\'
               OR lower(c.Model) LIKE ? ESCAPE '\\'
               OR lower(c.Brand || ' ' || c.Model) LIKE ? ESCAPE '\\'
               OR lower('AH-' || substr('0000' || c.CarID, -4)) LIKE ? ESCAPE '\\')
           ORDER BY c.Brand, c.Model, c.Year LIMIT 25`,
        )
        .all(branchId, branchId, like, like, like, like, like, like)
    : [];

  const customers = raw
    ? db
        .prepare(
          `SELECT cu.CustomerID, cu.Name, cu.Phone, cu.Email FROM Customer cu
           WHERE lower(cu.Name) LIKE ? ESCAPE '\\'
              OR lower(cu.Email) LIKE ? ESCAPE '\\'
              OR lower(replace(replace(replace(coalesce(cu.Phone, ''), ' ', ''), '-', ''), '+', '')) LIKE ? ESCAPE '\\'
           ORDER BY cu.Name LIMIT 25`,
        )
        .all(like, like, digits ? `%${digits}%` : like)
    : [];

  const parts = raw
    ? db
        .prepare(
          `SELECT p.PartID, p.Name, p.Stock, p.UnitPrice, b.Name AS BranchName
           FROM Part p JOIN Branch b ON b.BranchID = p.BranchID
           WHERE (? IS NULL OR p.BranchID = ?) AND lower(p.Name) LIKE ? ESCAPE '\\'
           ORDER BY p.Name LIMIT 25`,
        )
        .all(branchId, branchId, like)
    : [];

  const carRows = cars
    .map(
      (car) => `<tr>
        <td><a href="/staff/cars/${car.CarID}/edit"><strong>${h(car.Brand)} ${h(car.Model)}</strong></a>
          <div class="muted small">${ui.stockNo(car.CarID)}${car.Plate ? ` &middot; ${h(car.Plate)}` : ''}</div></td>
        <td>${h(car.Year)}</td>
        <td>${h(car.BranchName)}</td>
        <td>${statusPill(car.Status)}</td>
      </tr>`,
    )
    .join('');

  const customerRows = customers
    .map(
      (customer) => `<tr>
        <td><a href="/staff/customers/${customer.CustomerID}"><strong>${h(customer.Name)}</strong></a>
          <div class="muted small">${h(customer.Email)}</div></td>
        <td dir="ltr">${h(customer.Phone)}</td>
      </tr>`,
    )
    .join('');

  const partRows = parts
    .map(
      (part) => `<tr>
        <td><strong>${h(part.Name)}</strong><div class="muted small">${h(part.BranchName)}</div></td>
        <td class="num">${part.Stock}</td>
        <td class="num">${money(part.UnitPrice)}</td>
      </tr>`,
    )
    .join('');

  const group = (heading, rows, count, head) =>
    rows
      ? `<section class="card">
      <div class="card-head"><h2>${heading}</h2><span class="muted small">${count}</span></div>
      <div class="table-wrap"><table class="data"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    </section>`
      : '';

  const found = cars.length + customers.length + parts.length;
  const body = `
  <form class="toolbar" method="get" action="/staff/search">
    <input class="input" type="search" name="q" value="${h(raw)}" placeholder="Plate, model, phone or part" aria-label="Search cars, customers and parts">
    <button class="btn btn-primary" type="submit">Search</button>
  </form>
  ${
    !raw
      ? ui.emptyState('Search the console', 'A plate, a model, a customer name or phone number, or a part. Cars, customers and parts come back in one page.')
      : found
        ? `${group('Cars', carRows, cars.length, '<th>The car</th><th>Year</th><th>Branch</th><th>Status</th>')}
           ${group('Customers', customerRows, customers.length, '<th>Customer</th><th>Phone</th>')}
           ${group('Parts', partRows, parts.length, '<th>Part</th><th class="num">In stock</th><th class="num">Unit price</th>')}`
        : ui.emptyState('Nothing matched that search', 'Try the number on the plate without spaces, the model on its own, or the last four digits of a phone number.', '<a class="btn btn-primary" href="/staff/cars">See every car in stock</a>')
  }`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Search',
      subtitle: 'Cars, customers and parts in one place',
      body,
      active: '/staff/search',
    }),
  );
}

module.exports = function registerStaff(app) {
  app.get('/staff', requireStaff(dashboard));
  app.get('/staff/changelog', requireStaff(changelogPage));
  app.get('/staff/handover', requireStaff(handoverPage));
  app.get('/staff/activity', requireStaff(activityFeed));
  app.get('/staff/search', requireStaff(consoleSearch));
  app.get('/staff/roles', requireStaff(roleMatrix));
  app.get('/staff/status-rules', requireStaff(statusRulesPage));
  app.get('/staff/guide', requireStaff(trainingIndex));
  app.get('/staff/guide/:role', requireStaff(trainingNote));
  app.get('/staff/shift-note', requireStaff(shiftNotePage));
  app.post('/staff/shift-note', requireStaff(shiftNoteSave));
  app.post('/staff/handover', requireStaff(handoverAdd));
  app.post('/staff/handover/:id/done', requireStaff(handoverDone));
  app.post('/staff/duty', requireStaff(dutyToggle));
  app.get('/staff/profile', requireStaff(profilePage));
  app.get('/staff/profile/:id', requireStaff(profilePage));
  app.get('/staff/stock-ageing', requireStaff(stockAgeing));
  app.get('/staff/data-health', requireStaff(dataHealth));
  app.get('/staff/wall', requireStaff(wallScreen));
  app.get('/staff/cars', requireStaff(carList));
  app.get('/staff/cars/export.csv', requireStaff(carListExport));
  app.get('/staff/cars/featured', requireStaff(featuredCarsPage));
  app.post('/staff/cars/featured', requireStaff(featuredCarsSave));
  app.get('/staff/cars/deleted', requireStaff(deletedCars));
  app.post('/staff/cars/:id/restore', requireStaff(carRestore));
  app.get('/staff/cars/new', requireStaff(carNew));
  app.post('/staff/cars', requireStaff(carCreate));
  app.post('/staff/cars/bulk', requireStaff(carBulkPreview));
  app.post('/staff/cars/bulk/apply', requireStaff(carBulkApply));
  app.get('/staff/cars/import', requireStaff((ctx) => carImportPage(ctx)));
  app.post('/staff/cars/import', requireStaff(carImport));
  app.get('/staff/cars/:id/service-book', requireStaff(carServiceBook));
  app.get('/staff/cars/:id/edit', requireStaff(carEdit));
  app.post('/staff/cars/:id/copy', requireStaff(carCopy));
  app.post('/staff/cars/:id/notify-waiters', requireStaff(notifyWaiters));
  app.post('/staff/cars/:id/notify-watchers', requireStaff(notifyWatchers));
  app.post('/staff/cars/:id', requireStaff(carUpdate));
  app.post('/staff/cars/:id/delete', requireStaff(carDelete));
  app.post('/staff/cars/:id/feature', requireStaff(carFeature));
  app.post('/staff/cars/:id/photos', requireStaff(carPhotoUpload));
  app.post('/staff/cars/:id/photos/order', requireStaff(carPhotoOrder));
  app.post('/staff/cars/:id/photos/:photoId/move', requireStaff(carPhotoMove));
  app.post('/staff/cars/:id/photos/:photoId/primary', requireStaff(carPhotoPrimary));
  app.post('/staff/cars/:id/photos/:photoId/delete', requireStaff(carPhotoDelete));
  app.get('/staff/test-drives', requireStaff(testDriveList));
  app.get('/staff/test-drives/calendar', requireStaff(testDriveCalendar));
  app.get('/staff/test-drives/:id', requireStaff(testDrivePage));
  app.post('/staff/test-drives/:id/status', requireStaff(testDriveStatus));
  app.post('/staff/test-drives/:id/note', requireStaff(addDriveNote));
  app.get('/staff/sales', requireStaff(saleList));
  app.get('/staff/branch', requireStaff(staffBranchSwitch));
  app.get('/staff/sales/new', requireStaff(saleNew));
  app.get('/staff/sales/:id', requireStaff(salePage));
  app.post('/staff/sales', requireStaff(saleCreate));
  app.post('/staff/approvals/:id/approve', requireStaff(approvalDecide));
  app.post('/staff/approvals/:id/reject', requireStaff(approvalDecide));  app.post('/staff/requests/:id/status', requireStaff(requestStatus));
  app.get('/staff/sales/:id/contract', requireStaff(documents.contract));
  app.get('/staff/sales/:id/invoice', requireStaff(documents.invoice));
  app.get('/staff/sales/:id/receipt', requireStaff(documents.saleReceipt));
  app.get('/staff/sales/:id/receipt.pdf', requireStaff(documents.saleReceiptPdf));
  app.get('/staff/sales/:id/contract.pdf', requireStaff(documents.contractPdf));
  app.get('/staff/sales/:id/invoice.pdf', requireStaff(documents.invoicePdf));
  app.get('/staff/sales/:id/tax-invoice', requireStaff(documents.taxInvoice));
  app.get('/staff/sales/:id/tax-invoice.pdf', requireStaff(documents.taxInvoicePdf));
  app.get('/staff/parts', requireStaff(partsStock));
  app.get('/staff/scan', requireStaff(scanPage));
  app.post('/staff/parts', requireStaff(partAdd));
  app.post('/staff/parts/:id/stock', requireStaff(partStockSave));
  app.get('/staff/reminders', requireStaff(serviceReminders));
  app.get('/staff/maintenance', requireStaff(maintenanceList));
  app.get('/staff/maintenance/:id/card', requireStaff(jobCard));
  app.post('/staff/maintenance/:id/parts', requireStaff(jobPartAdd));
  app.post('/staff/maintenance/:id/parts/:partId/remove', requireStaff(jobPartRemove));
  app.post('/staff/maintenance/:id/reopen', requireStaff(jobReopen));
  app.post('/staff/maintenance/:id/warranty', requireStaff(jobWarranty));
  app.post('/staff/maintenance/:id/technician', requireStaff(jobTechnician));
  app.post('/staff/maintenance/:id/photos', requireStaff(jobPhotoAdd));
  app.post('/staff/maintenance/:id/photos/:photoId/remove', requireStaff(jobPhotoRemove));
  app.post('/staff/maintenance/:id/bay', requireStaff(jobBay));
  app.post('/staff/maintenance/:id/labour', requireStaff(jobLabour));
  app.post('/staff/maintenance/:id/adjustments', requireStaff(jobAdjustmentAdd));
  app.post('/staff/maintenance/:id/adjustments/:adjustmentId/remove', requireStaff(jobAdjustmentRemove));
  app.post('/staff/maintenance/:id/status', requireStaff(maintenanceStatus));
  app.get('/staff/inventory', requireStaff(inventory));
  app.post('/staff/inventory/transfer', requireStaff(inventoryTransfer));
  app.post('/staff/inventory/transfer/:id/arrive', requireStaff(inventoryArrive));
  app.post('/staff/inventory/transfer/:id/cancel', requireStaff(inventoryCancelTransfer));
  app.get('/staff/inventory/count', requireStaff(inventoryCountSheet));
  app.post('/staff/inventory/count', requireStaff(inventoryCountSave));
  app.get('/staff/inventory/count/:id', requireStaff(inventoryCountView));
  app.get('/staff/reports', requireStaff(reports));
  app.get('/staff/schema', requireStaff(schema));
  app.get('/staff/api', requireStaff(apiDocs));
};
