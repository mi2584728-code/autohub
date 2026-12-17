'use strict';
/**
 * Two staff screens that sit outside the daily work:
 *
 *   /staff/analytics   what customers looked at - most-viewed car, most-viewed
 *                      model and the views of the last seven days, read from
 *                      the CarView rows the car page writes.
 *   /admin/demo        one button that puts the demo data back exactly as a
 *                      fresh install has it, for a presentation or a defense.
 */
const ui = require('../ui');
const { h, fmtDateTime, icon, csrfField } = ui;
const { requireStaff, requireAdmin, startSession } = require('../auth');
const { reseedDatabase } = require('../db');
const analytics = require('../analytics');
const { logUserActivity } = require('../activity');
const charts = require('../charts');

const DAY_LABEL = (day, locale = 'en-GB') => {
  const date = new Date(`${day}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? day
    : date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric' });
};

function analyticsPage(ctx) {
  const data = analytics.summary(ctx.db, 7);
  // Weekday names follow the interface language, like the rest of the page.
  const locale = ctx.session && ctx.session.lang === 'ar' ? 'ar-EG' : 'en-GB';

  const carRows = data.topCars.length
    ? data.topCars
        .map(
          (row, index) => `<tr>
        <td class="num">${index + 1}</td>
        <td><a href="/cars/${row.CarID}">${h(row.Brand)} ${h(row.Model)}</a>
          <div class="muted small">stock AH-${String(row.CarID).padStart(4, '0')}</div></td>
        <td class="num">${row.Views}</td>
        <td class="muted small">${h(fmtDateTime(row.LastView))}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="4" class="muted">No car page has been opened yet.</td></tr>';

  const modelRows = data.topModels.length
    ? data.topModels
        .map(
          (row, index) => `<tr>
        <td class="num">${index + 1}</td>
        <td>${h(row.Model)}</td>
        <td class="num">${row.Views}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="3" class="muted">No views yet.</td></tr>';

  const busiest =
    data.busiest && data.busiest.views
      ? `${DAY_LABEL(data.busiest.day, locale)} \u00b7 ${data.busiest.views} ${ctx.session && ctx.session.lang === 'ar' ? 'مشاهدة' : 'views'}`
      : ctx.session && ctx.session.lang === 'ar'
        ? 'لا توجد مشاهدات بعد'
        : 'No views yet';

  const body = `
  <div class="stat-row">
    <div class="stat"><p class="stat-label">Views in the last 7 days</p><p class="stat-value">${data.windowTotal}</p></div>
    <div class="stat"><p class="stat-label">Views all time</p><p class="stat-value">${data.total}</p></div>
    <div class="stat"><p class="stat-label">Busiest day</p><p class="stat-value stat-value-sm">${h(busiest)}</p></div>
  </div>

  ${charts.chartCard(
    'Views over the last seven days',
    charts.barChart(data.series.map((point) => ({ label: DAY_LABEL(point.day, locale), value: point.views }))),
    { note: 'One bar per day, today on the right. Each bar counts the car pages opened that day.' },
  )}

  <div class="grid-2">
    <div class="card">
      <div class="card-head"><h2>Most-viewed cars</h2></div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>#</th><th>Car</th><th class="num">Views</th><th>Last view</th></tr></thead>
          <tbody>${carRows}</tbody>
        </table>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Most-viewed models</h2></div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>#</th><th>Model</th><th class="num">Views</th></tr></thead>
          <tbody>${modelRows}</tbody>
        </table>
      </div>
    </div>
  </div>
  <p class="muted small">Views are recorded on the server when a customer opens a car page. Staff previews are not counted.</p>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Analytics',
      subtitle: 'What customers looked at',
      body,
      active: '/staff/analytics',
    }),
  );
}

function demoPage(ctx) {
  const counts = ctx.db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM Car) AS Cars,
              (SELECT COUNT(*) FROM Customer) AS Customers,
              (SELECT COUNT(*) FROM LiveSale) AS Sales,
              (SELECT COUNT(*) FROM CarView) AS Views`,
    )
    .get();

  // Idea 60: the button says how long it takes. The figure is not a guess: the
  // last reset on this machine timed itself and left the number here.
  const measured = Number(
    (ctx.db.prepare("SELECT Value FROM Setting WHERE Key = 'demo.resetMs'").get() || {}).Value || 0,
  );
  const seconds = measured > 0 ? Math.max(1, Math.round(measured / 1000)) : 0;
  const resetLabel = seconds
    ? `Reset the demo data (about ${seconds} second${seconds === 1 ? '' : 's'})`
    : 'Reset the demo data (takes a few seconds)';
  const resetNote = measured > 0
    ? `The last reset on this server took ${(measured / 1000).toFixed(1)} seconds.`
    : 'The first reset on this server times itself, and the figure appears here afterwards.';

  /* 412: when, not only how long. The row that holds the measurement carries the
     time it was written, and the reset rewrites that row. */
  const resetRow = ctx.db.prepare("SELECT Value, UpdatedAt FROM Setting WHERE Key = 'demo.resetMs'").get();
  const resetAt = resetRow && resetRow.UpdatedAt ? ui.fmtDateTime(resetRow.UpdatedAt) : '';
  const resetWhen = resetAt
    ? `The demo data was last put back on ${resetAt}.`
    : 'The demo data has not been put back since this database was made.';

  /* 416: the cold-start strip claims the server just woke up. This is the
     measurement that keeps that claim honest: the first request after the
     process started times itself, and the figure is written here. */
  const coldRow = ctx.db.prepare("SELECT Value FROM Setting WHERE Key = 'demo.coldStartMs'").get();
  const coldMs = Number((coldRow || {}).Value || 0);
  const coldNote = coldMs > 0
    ? `The first request after this server started took ${(coldMs / 1000).toFixed(1)} seconds.`
    : 'The first request after the server starts is timed, and the figure appears here afterwards.';

  const body = `
  <div class="card">
    <div class="card-head"><h2>Demo data</h2></div>
    <p>The site starts with a fixed set of demo data: five branches, seven staff accounts, six customers, a stock of cars with photographs, sales, test drives, service records and saved alerts. The dates are relative to today, so the demo never looks stale.</p>
    <div class="stat-row">
      <div class="stat"><p class="stat-label">Cars</p><p class="stat-value">${counts.Cars}</p></div>
      <div class="stat"><p class="stat-label">Customers</p><p class="stat-value">${counts.Customers}</p></div>
      <div class="stat"><p class="stat-label">Sales</p><p class="stat-value">${counts.Sales}</p></div>
      <div class="stat"><p class="stat-label">Recorded views</p><p class="stat-value">${counts.Views}</p></div>
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h2>Put the demo data back</h2></div>
    <p>This deletes every record in the database and writes the demo data again, exactly as a fresh install has it. Anything typed in while demonstrating - a test drive, a purchase request, a new car - is removed. Use it right before a presentation so the site starts clean.</p>
    <form method="post" action="/admin/reset-demo" data-confirm="Replace everything in the database with the demo data?" data-reset-form>
      ${csrfField(ctx)}
      <button class="btn btn-danger" type="submit" data-reset-button>${h(resetLabel)}</button>
    </form>
    <p class="muted small">${h(resetNote)}</p>
    <p class="muted small">${h(resetWhen)}</p>
    <p class="muted small">${h(coldNote)}</p>
    <p class="muted small">The same thing from a terminal: <code>node server.js --reset</code></p>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Demo data',
      subtitle: 'Start the presentation from a clean state',
      body,
      active: '/admin/demo',
    }),
  );
}

function resetDemo(ctx) {
  const db = ctx.db;
  // The admin who pressed the button is deleted with everything else, so the
  // session is pointed at the freshly seeded admin account afterwards and the
  // button does not log the person out in the middle of a demo.
  const adminEmail = ctx.user.email;
  const startedAt = Date.now();
  reseedDatabase(db);
  const tookMs = Date.now() - startedAt;
  const fresh = db
    .prepare(
      `SELECT e.EmployeeID AS id, sa.Email AS email FROM StaffAccount sa
       JOIN Employee e ON e.EmployeeID = sa.EmployeeID
       WHERE lower(sa.Email) = ?`,
    )
    .get(String(adminEmail || '').toLowerCase());
  if (fresh) {
    startSession(ctx.session, { id: fresh.id, role: 'admin' });
    logUserActivity(db, { id: fresh.id, role: 'admin', name: 'Administrator' }, 'Demo data reset', 'The demo data was restored from the admin console');
  }
  // Write the measurement after the reset, because the reset rewrites Setting.
  db.prepare(
    `INSERT INTO Setting (Key, Value, UpdatedAt) VALUES ('demo.resetMs', ?, ?)
     ON CONFLICT (Key) DO UPDATE SET Value = excluded.Value, UpdatedAt = excluded.UpdatedAt`,
  ).run(String(tookMs), new Date().toISOString());
  ctx.flash('success', 'Demo data restored. Every screen starts clean again.');
  return ctx.redirect('/admin/demo');
}

module.exports = function registerInsights(app) {
  app.get('/staff/analytics', requireStaff(analyticsPage));
  app.get('/admin/demo', requireAdmin(demoPage));
  app.post('/admin/reset-demo', requireAdmin(resetDemo));
};
