'use strict';
/**
 * Car status rules.
 *
 * The document says the system updates a car's status automatically
 * (Available, Reserved, Sold, In Maintenance). Instead of every screen writing
 * a status, the status is *derived* from the records that exist, so it can
 * never drift out of sync with them:
 *
 *   In Maintenance  an open service job exists (Scheduled / In Progress)
 *   Sold            a Sale row exists for the car
 *   Reserved        a pending purchase request, or a confirmed future test drive
 *   Available       none of the above
 *
 * A car in the workshop counts as In Maintenance even if it has been sold,
 * because it is not on the showroom floor. Every action that touches a car
 * calls refreshCarStatus() afterwards.
 */

function nowString() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** How long a customer can hold a car for themselves. */
const HOLD_HOURS = 24;

/** The moment a hold placed now would end, in the same shape as nowString(). */
function holdUntilFromNow(hours = HOLD_HOURS) {
  const date = new Date();
  date.setHours(date.getHours() + hours);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 24: release the holds whose time is up. Called on the pages that show cars,
 * so an expired hold never keeps a car out of the catalogue even when no
 * background job is running.
 */
function releaseExpiredHolds(db) {
  const expired = db
    .prepare('SELECT CarID FROM Car WHERE HoldUntil IS NOT NULL AND HoldUntil <= ?')
    .all(nowString());
  if (!expired.length) return 0;
  db.prepare(
    'UPDATE Car SET HoldUntil = NULL, HoldCustomerID = NULL WHERE HoldUntil IS NOT NULL AND HoldUntil <= ?',
  ).run(nowString());
  for (const row of expired) refreshCarStatus(db, row.CarID);
  return expired.length;
}

/**
 * 99: how long is left on a hold, in whole minutes. Zero means it has run out,
 * which is the moment releaseExpiredHolds() frees the car.
 */
function holdRemaining(until, now = nowString()) {
  const end = new Date(String(until).replace(' ', 'T'));
  const start = new Date(String(now).replace(' ', 'T'));
  if (Number.isNaN(end.getTime()) || Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.round((end - start) / 60000));
}

/**
 * 99: the countdown as a sentence, in English. The Arabic page translates it
 * through the dictionary and its own pattern, so the numbers and the plurals
 * are the only thing the template has to get right.
 */
function holdLeftText(minutes) {
  if (minutes <= 0) return 'the hold has run out';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const part = (value, word) => `${value} ${word}${value === 1 ? '' : 's'}`;
  if (!hours) return `${part(mins, 'minute')} left`;
  if (!mins) return `${part(hours, 'hour')} left`;
  return `${part(hours, 'hour')} and ${part(mins, 'minute')} left`;
}

/** Is this car held right now, and by whom? */
function activeHold(db, carId) {
  const row = db.prepare('SELECT HoldUntil, HoldCustomerID FROM Car WHERE CarID = ?').get(carId);
  if (!row || !row.HoldUntil) return null;
  if (row.HoldUntil <= nowString()) return null;
  return { until: row.HoldUntil, customerId: Number(row.HoldCustomerID) || 0 };
}

/** The open job that keeps a car in the workshop, if there is one. */
function openJob(db, carId) {
  return db
    .prepare(
      `SELECT m.MaintenanceID AS id, COALESCE(s.Status, 'Scheduled') AS status
       FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.CarID = ? AND COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress', 'Waiting for parts')
       ORDER BY m.MaintenanceID DESC LIMIT 1`,
    )
    .get(carId) || null;
}

function deriveCarStatus(db, carId) {
  const hold = activeHold(db, carId);
  if (hold) return 'Reserved';
  if (openJob(db, carId)) return 'In Maintenance';

  const sold = db.prepare('SELECT SaleID FROM LiveSale WHERE CarID = ? LIMIT 1').get(carId);
  if (sold) return 'Sold';

  const requested = db
    .prepare("SELECT PurchaseRequestID FROM PurchaseRequest WHERE CarID = ? AND Status = 'Pending' LIMIT 1")
    .get(carId);
  if (requested) return 'Reserved';

  const confirmedDrive = db
    .prepare("SELECT TestDriveID FROM TestDrive WHERE CarID = ? AND Status = 'Confirmed' AND DriveDate >= ? LIMIT 1")
    .get(carId, nowString());
  if (confirmedDrive) return 'Reserved';

  return 'Available';
}

/**
 * 98: a reserved car with the name of the person it is reserved for.
 *
 * "Reserved" on its own tells the desk nothing: three different records can hold
 * a car - a customer's own 24-hour hold, a pending purchase request, or a
 * confirmed test drive - and each one belongs to somebody. This returns the name
 * and what is holding it, in the same order deriveCarStatus() checks them, so the
 * console never names one person for a car another person is holding. It is for
 * staff screens: the public car page says a car is held, never by whom.
 */
function reservedFor(db, carId) {
  const hold = activeHold(db, carId);
  if (hold && hold.customerId) {
    const who = db.prepare('SELECT Name FROM Customer WHERE CustomerID = ?').get(hold.customerId);
    return { name: who ? who.Name : '', kind: 'hold', until: hold.until };
  }
  const request = db
    .prepare(
      `SELECT cu.Name FROM PurchaseRequest r JOIN Customer cu ON cu.CustomerID = r.CustomerID
       WHERE r.CarID = ? AND r.Status = 'Pending' ORDER BY r.PurchaseRequestID LIMIT 1`,
    )
    .get(carId);
  if (request) return { name: request.Name, kind: 'request', until: '' };

  const drive = db
    .prepare(
      `SELECT cu.Name, d.DriveDate FROM TestDrive d JOIN Customer cu ON cu.CustomerID = d.CustomerID
       WHERE d.CarID = ? AND d.Status = 'Confirmed' AND d.DriveDate >= ?
       ORDER BY d.DriveDate LIMIT 1`,
    )
    .get(carId, nowString());
  if (drive) return { name: drive.Name, kind: 'test drive', until: drive.DriveDate };

  return null;
}

/**
 * 225: a car that has just come back from the workshop. A finished job puts the
 * car back on the floor, and the desk needs to know it was in the shop - the work
 * is fresh, the sheet is in the glovebox, and somebody may have looked at it while
 * it was away. Only a job that finished recently counts: a car serviced last year
 * is not "just back".
 */
const BACK_FROM_SERVICE_DAYS = 14;

function backFromService(db, carId, today = new Date()) {
  const last = db
    .prepare(
      `SELECT m.ServiceDate, m.MaintenanceID AS id
       FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.CarID = ? AND s.Status = 'Completed'
       ORDER BY s.UpdatedAt DESC LIMIT 1`,
    )
    .get(carId);
  if (!last) return null;
  const finished = new Date(String(last.ServiceDate).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(finished.getTime())) return null;
  const days = Math.floor((today.getTime() - finished.getTime()) / (24 * 3600 * 1000));
  if (days < 0 || days > BACK_FROM_SERVICE_DAYS) return null;
  // A car that is back in the shop, or sold, is not "back on the floor".
  const status = deriveCarStatus(db, carId);
  if (status !== 'Available' && status !== 'Reserved') return null;
  return { days, since: last.ServiceDate, jobId: last.id };
}

function refreshCarStatus(db, carId) {
  const status = deriveCarStatus(db, carId);
  db.prepare('UPDATE Car SET Status = ? WHERE CarID = ?').run(status, carId);
  return status;
}

function refreshAllCarStatuses(db) {
  const ids = db.prepare('SELECT CarID FROM Car').all();
  for (const row of ids) refreshCarStatus(db, row.CarID);
}

/**
 * 136: can this car, or this customer, take a test drive at that time?
 *
 * A test drive is an hour on the car and an hour of the customer's day, so two
 * bookings that overlap are a car in two places at once or a person in two
 * places at once. Both are refused here rather than discovered at the branch.
 * Cancelled and completed drives do not count.
 */
const DRIVE_MINUTES = 60;

function driveStart(value) {
  const text = String(value || '').trim().replace('T', ' ').slice(0, 16);
  const at = new Date(`${text.replace(' ', 'T')}:00`);
  return Number.isNaN(at.getTime()) ? null : at;
}

function driveConflict(db, { carId, customerId = null, when, ignoreDriveId = 0 }) {
  const start = driveStart(when);
  if (!start) return null;
  const end = new Date(start.getTime() + DRIVE_MINUTES * 60000);
  const rows = db
    .prepare("SELECT TestDriveID, CarID, CustomerID, DriveDate FROM TestDrive WHERE Status IN ('Pending', 'Confirmed') AND TestDriveID != ?")
    .all(Number(ignoreDriveId) || 0);
  for (const row of rows) {
    const other = driveStart(row.DriveDate);
    if (!other) continue;
    const otherEnd = new Date(other.getTime() + DRIVE_MINUTES * 60000);
    if (!(start < otherEnd && other < end)) continue;
    if (Number(row.CarID) === Number(carId)) return { kind: 'car', when: row.DriveDate, row };
    if (customerId && Number(row.CustomerID) === Number(customerId)) return { kind: 'customer', when: row.DriveDate, row };
  }
  return null;
}

module.exports = {
  driveConflict,
  deriveCarStatus,
  refreshCarStatus,
  refreshAllCarStatuses,
  nowString,
  releaseExpiredHolds,
  activeHold,
  holdRemaining,
  holdLeftText,
  reservedFor,
  backFromService,
  BACK_FROM_SERVICE_DAYS,
  holdUntilFromNow,
  HOLD_HOURS,
  openJob,
};
