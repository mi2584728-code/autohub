'use strict';
/**
 * Catalogue analytics.
 *
 * Every visit to a car page writes one row to CarView, in the same SQLite file
 * as the rest of the data, so the staff analytics page can answer three
 * questions without an outside analytics service and without cookies:
 *
 *   - which car was looked at most
 *   - which model was looked at most
 *   - how many views the last seven days brought, day by day
 *
 * Staff previews are not counted (see the car page route), so the numbers
 * describe customers rather than the people running the showroom.
 */

function pad(n) {
  return String(n).padStart(2, '0');
}

/** 'YYYY-MM-DD HH:MM', the same text format the rest of the schema stores. */
function nowString(date = new Date()) {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

function dayString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Record one view of a car page. Never throws: analytics must not break a page. */
function trackView(db, car) {
  if (!car || !car.CarID) return;
  try {
    db.prepare('INSERT INTO CarView (CarID, Brand, Model, ViewedAt) VALUES (?, ?, ?, ?)').run(
      car.CarID,
      car.Brand || '',
      car.Model || '',
      nowString(),
    );
  } catch (err) {
    console.error('Could not record a car view:', err.message);
  }
}

/** The last `days` days as 'YYYY-MM-DD', oldest first, today included. */
function lastDays(days) {
  const out = [];
  const today = new Date();
  for (let back = days - 1; back >= 0; back -= 1) {
    const date = new Date(today);
    date.setDate(date.getDate() - back);
    out.push(dayString(date));
  }
  return out;
}

/**
 * Everything the analytics page needs, in one call.
 * `days` is the width of the day-by-day series (seven by default).
 */
function summary(db, days = 7) {
  const total = db.prepare('SELECT COUNT(*) AS c FROM CarView').get().c;
  const firstDay = lastDays(days)[0];
  const windowTotal = db.prepare('SELECT COUNT(*) AS c FROM CarView WHERE substr(ViewedAt, 1, 10) >= ?').get(firstDay).c;

  const topCars = db
    .prepare(
      `SELECT CarID, Brand, Model, COUNT(*) AS Views, MAX(ViewedAt) AS LastView
       FROM CarView GROUP BY CarID, Brand, Model
       ORDER BY Views DESC, LastView DESC LIMIT 10`,
    )
    .all();

  const topModels = db
    .prepare(
      `SELECT Brand || ' ' || Model AS Model, COUNT(*) AS Views
       FROM CarView GROUP BY Brand, Model
       ORDER BY Views DESC, Model LIMIT 10`,
    )
    .all();

  const rows = db
    .prepare(
      `SELECT substr(ViewedAt, 1, 10) AS Day, COUNT(*) AS Views
       FROM CarView WHERE substr(ViewedAt, 1, 10) >= ?
       GROUP BY Day`,
    )
    .all(firstDay);
  const byDay = new Map(rows.map((row) => [row.Day, row.Views]));
  const series = lastDays(days).map((day) => ({ day, views: byDay.get(day) || 0 }));
  const peak = series.reduce((max, point) => Math.max(max, point.views), 0);

  return {
    total,
    windowTotal,
    windowDays: days,
    topCars,
    topModels,
    series,
    peak,
    busiest: series.slice().sort((a, b) => b.views - a.views)[0] || null,
  };
}

module.exports = { trackView, summary, lastDays, nowString };
