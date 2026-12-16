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
 * 219: the interval a model wants. A model nobody has set one for takes the
 * workshop's default, which is what every car used before this existed.
 */
function modelInterval(db, carId) {
  const car = db.prepare('SELECT Brand, Model FROM Car WHERE CarID = ?').get(carId);
  const row =
    car &&
    db
      .prepare('SELECT IntervalKm, IntervalMonths FROM ModelSchedule WHERE Brand = ? AND Model = ?')
      .get(car.Brand, car.Model);
  return row
    ? { km: Number(row.IntervalKm), months: Number(row.IntervalMonths), own: true }
    : { km: INTERVAL_KM, months: Math.round(INTERVAL_DAYS / 30), own: false };
}

/** The day an interval in months runs out, counted from a calendar day. */
function addMonths(dateOnly, months) {
  const start = new Date(String(dateOnly).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(start.getTime())) return null;
  const out = new Date(start.getTime());
  out.setUTCMonth(out.getUTCMonth() + Number(months));
  return out;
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

  const interval = modelInterval(db, carId);
  const days = daysBetween(since, today);
  const dueOn = addMonths(since, interval.months);
  const byDate = dueOn ? today >= dueOn : days !== null && days >= INTERVAL_DAYS;
  const km =
    last && last.Mileage !== null && car.Mileage !== null && car.Mileage >= last.Mileage
      ? car.Mileage - last.Mileage
      : null;
  const byMileage = km !== null && km >= interval.km;
  return { due: byDate || byMileage, byDate, byMileage, days, km, since, interval, dueOn };
}

/** The sentence a person reads, in one place so the page and the tests agree. */
function dueNote(result) {
  if (!result || !result.due) return '';
  if (result.byMileage) return `Service due - ${result.km.toLocaleString('en-US')} km since the last visit`;
  return `Service due - last visit ${result.days} days ago`;
}

module.exports = { serviceDue, dueNote, modelInterval, addMonths, INTERVAL_DAYS, INTERVAL_KM };
