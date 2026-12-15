'use strict';
/**
 * Branches, and the standalone link each one gets.
 *
 * The showroom runs five branches, so every branch has a public page with its
 * address, opening hours, a map link and its own stock. `/b/<slug>` is the
 * per-branch link a manager can send to customers: the same catalogue, filtered
 * to that branch, in that branch's colour, with its phone number at the top.
 * That is the white-label shape: point a branch at its own address and it reads
 * as its own showroom without a second installation.
 */
const ui = require('../ui');
const { h, money } = ui;

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function branchesWithDetail(db) {
  return db
    .prepare(
      `SELECT b.BranchID, b.Name, b.Location, b.Phone,
              d.Slug, d.Tagline, d.OpensAt, d.ClosesAt, d.FridayOpensAt, d.MapUrl, d.AccentColor, d.IsPublic,
              (SELECT COUNT(*) FROM Car c WHERE c.BranchID = b.BranchID AND c.Status = 'Available') AS InStock
       FROM Branch b LEFT JOIN BranchDetail d ON d.BranchID = b.BranchID
       WHERE b.ClosedAt IS NULL -- 190: a closed branch is not advertised
       ORDER BY b.BranchID`,
    )
    .all();
}

function hoursLine(branch) {
  const opens = branch.OpensAt || '09:00';
  const closes = branch.ClosesAt || '21:00';
  const friday = branch.FridayOpensAt || '14:00';
  return `Saturday to Thursday ${opens}–${closes} · Friday ${friday}–${closes}`;
}

function branchCard(branch) {
  return `<article class="card branch-card">
    <h2 class="card-title">${h(branch.Name)}</h2>
    <p class="muted">${h(branch.Tagline || branch.Location)}</p>
    <dl class="detail-list">
      <div><dt>Address</dt><dd>${h(branch.Location)}</dd></div>
      <div><dt>Phone</dt><dd><a href="tel:${h(branch.Phone)}">${h(branch.Phone)}</a></dd></div>
      <div><dt>Hours</dt><dd>${h(hoursLine(branch))}</dd></div>
      <div><dt>In stock</dt><dd>${h(String(branch.InStock))} cars</dd></div>
    </dl>
    <div class="row-actions">
      <a class="btn btn-primary btn-sm" href="/cars?branch=${h(branch.BranchID)}">See the stock</a>
      ${branch.MapUrl ? `<a class="btn btn-ghost btn-sm" href="${h(branch.MapUrl)}" target="_blank" rel="noopener">Open the map</a>` : ''}
      ${branch.Slug ? `<a class="btn btn-ghost btn-sm" href="/b/${h(branch.Slug)}">Branch page</a>` : ''}
    </div>
  </article>`;
}

function branchesPage(ctx) {
  const branches = branchesWithDetail(ctx.db);
  const body = `
  <section class="page-head">
    <div>
      <h1>Our branches</h1>
      <p class="muted">Five showrooms across Cairo, Giza and Alexandria. Every branch has its own stock and its own page.</p>
    </div>
  </section>
  <div class="grid grid-2">${branches.map(branchCard).join('')}</div>`;
  return ctx.html(ui.layout(ctx, { title: 'Branches', body }));
}

/** The standalone page for one branch: its colour, its phone, its stock. */
function branchPage(ctx) {
  const db = ctx.db;
  const slug = String(ctx.params.slug || '').toLowerCase();
  const branch = branchesWithDetail(db).find((row) => row.Slug === slug);
  if (!branch || Number(branch.IsPublic) === 0) return ctx.notFound();

  const cars = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName, sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.Power
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.BranchID = ? AND c.Status = 'Available'
       ORDER BY c.Price DESC LIMIT 8`,
    )
    .all(branch.BranchID);
  const bodies = db
    .prepare(
      `SELECT sp.BodyType AS Body, COUNT(*) AS Units FROM Car c JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.BranchID = ? AND c.Status = 'Available' GROUP BY sp.BodyType ORDER BY Units DESC`,
    )
    .all(branch.BranchID);
  const accent = branch.AccentColor || '#1f4ea8';

  const body = `
  <section class="branch-hero" style="--branch-accent: ${h(accent)}">
    <p class="branch-kicker">Auto Hub · ${h(branch.Name)}</p>
    <h1>${h(branch.Name)} showroom</h1>
    <p class="branch-tagline">${h(branch.Tagline || branch.Location)}</p>
    <div class="branch-facts">
      <div><span class="muted small">Address</span><strong>${h(branch.Location)}</strong></div>
      <div><span class="muted small">Phone</span><strong><a href="tel:${h(branch.Phone)}">${h(branch.Phone)}</a></strong></div>
      <div><span class="muted small">Hours</span><strong>${h(hoursLine(branch))}</strong></div>
      <div><span class="muted small">In stock</span><strong>${h(String(branch.InStock))} cars</strong></div>
    </div>
    <div class="row-actions">
      <a class="btn btn-primary" href="/cars?branch=${h(branch.BranchID)}">All ${h(String(branch.InStock))} cars here</a>
      ${branch.MapUrl ? `<a class="btn btn-ghost" href="${h(branch.MapUrl)}" target="_blank" rel="noopener">Open the map</a>` : ''}
      <a class="btn btn-ghost" href="/branches">Other branches</a>
    </div>
  </section>

  <section class="section">
    <h2>Newest at ${h(branch.Name)}</h2>
    <div class="car-grid">${cars.map(ui.carCard).join('')}</div>
  </section>

  <section class="section">
    <h2>What this branch stocks</h2>
    <div class="chip-row">${bodies
      .map((row) => `<a class="chip" href="/cars?branch=${h(branch.BranchID)}&body=${encodeURIComponent(row.Body)}">${h(row.Body)} · ${h(String(row.Units))}</a>`)
      .join('')}</div>
  </section>`;
  return ctx.html(ui.layout(ctx, { title: `${branch.Name} showroom`, body }));
}

module.exports = function registerBranch(app) {
  app.get('/branches', branchesPage);
  app.get('/b/:slug', branchPage);
  app.get('/b/:slug/cars', (ctx) => {
    const branch = branchesWithDetail(ctx.db).find((row) => row.Slug === String(ctx.params.slug || '').toLowerCase());
    if (!branch) return ctx.notFound();
    return ctx.redirect(`/cars?branch=${branch.BranchID}`);
  });
};

module.exports.branchesWithDetail = branchesWithDetail;
module.exports.hoursLine = hoursLine;
module.exports.WEEK = WEEK;
