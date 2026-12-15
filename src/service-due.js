'use strict';
/**
 * 202: when a car is due its next service.
 *
 * Two clocks run at once, the calendar and the odometer. A car is due when the
 * last completed visit is older than six months, or when it has covered ten
 * thousand kilometres since that visit. The distance rule only speaks when both
 * readings exist: a workshop that never recorded an odometer leaves the car to be
 * judged on the calendar alone, which is why the column is nullable.
 *
 * A car with no completed visit at all is due only if it was sold long ago, and
 * the sale date is the only date there is.
 */

const INTERVAL_DAYS = 180;
const INTERVAL_KM = 10000;
const DAY_MS = 24 * 60 * 60 * 1000;

function daysBetween(from, to) {
  const start = new Date(String(from).slice(0, 10) + 'T00:00:00Z');
  const end = new Date(to);
  if (Number.isNaN(start.getTime())) return null;
  const utcEnd = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.floor((utcEnd - start.getTime()) / DAY_MS);
}

/**
 * @returns null when the car does not exist, otherwise
 *   { due, byDate, byMileage, days, km, since } - `since` is the date the interval
 *   is measured from (the last completed visit, or the sale).
 */
function serviceDue(db, carId, today = new Date()) {
  const car = db.prepare('SELECT CarID, Mileage FROM Car WHERE CarID = ?').get(carId);
  if (!car) return null;

  const last = db
    .prepare(
      `SELECT m.ServiceDate, m.Mileage
       FROM Maintenance m LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.CarID = ? AND COALESCE(s.Status, 'Scheduled') = 'Completed'
       ORDER BY m.ServiceDate DESC LIMIT 1`,
    )
    .get(carId);
  const sale = db.prepare('SELECT SaleDate FROM LiveSale WHERE CarID = ? ORDER BY SaleDate DESC LIMIT 1').get(carId);
  const since = last ? last.ServiceDate : sale ? sale.SaleDate : null;
  if (!since) return { due: false, byDate: false, byMileage: false, days: null, km: null, since: null };

  const days = daysBetween(since, today);
  const byDate = days !== null && days >= INTERVAL_DAYS;
  const km =
    last && last.Mileage !== null && car.Mileage !== null && car.Mileage >= last.Mileage
      ? car.Mileage - last.Mileage
      : null;
  const byMileage = km !== null && km >= INTERVAL_KM;
  return { due: byDate || byMileage, byDate, byMileage, days, km, since };
}

/** The sentence a person reads, in one place so the page and the tests agree. */
function dueNote(result) {
  if (!result || !result.due) return '';
  if (result.byMileage) return `Service due - ${result.km.toLocaleString('en-US')} km since the last visit`;
  return `Service due - last visit ${result.days} days ago`;
}

module.exports = { serviceDue, dueNote, INTERVAL_DAYS, INTERVAL_KM };
