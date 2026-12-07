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

function deriveCarStatus(db, carId) {
  const inService = db
    .prepare(
      `SELECT m.MaintenanceID FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       WHERE m.CarID = ? AND COALESCE(s.Status, 'Scheduled') IN ('Scheduled', 'In Progress')
       LIMIT 1`,
    )
    .get(carId);
  if (inService) return 'In Maintenance';

  const sold = db.prepare('SELECT SaleID FROM Sale WHERE CarID = ? LIMIT 1').get(carId);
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

function refreshCarStatus(db, carId) {
  const status = deriveCarStatus(db, carId);
  db.prepare('UPDATE Car SET Status = ? WHERE CarID = ?').run(status, carId);
  return status;
}

function refreshAllCarStatuses(db) {
  const ids = db.prepare('SELECT CarID FROM Car').all();
  for (const row of ids) refreshCarStatus(db, row.CarID);
}

module.exports = { deriveCarStatus, refreshCarStatus, refreshAllCarStatuses, nowString };
