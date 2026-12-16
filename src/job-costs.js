'use strict';
/**
 * 205: what a job costs is the sum of its lines.
 *
 * A job used to carry one number somebody typed. A workshop charges for hours
 * at a rate, for parts it fitted, and for the things that are neither - a
 * diagnostic fee, a callout, a discount for a regular. The total is those three
 * added up, so nobody has to make the typed number agree with the lines.
 *
 * Maintenance.Cost stays the stored total because five reports sum it for
 * service revenue; it is written by this module and never typed again.
 */

/** The reason a job's old typed total carries when it has no lines of its own. */
const CARRIED_OVER = 'Carried over from the previous record';

/** Two decimals, because money in this app is REAL and sums drift. */
function round2(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

/** The three lines of a job and what they add up to. */
function jobLines(db, maintenanceId) {
  const job = db
    .prepare('SELECT LabourHours, LabourRate FROM Maintenance WHERE MaintenanceID = ?')
    .get(maintenanceId);
  const labour = round2(Number(job ? job.LabourHours : 0) * Number(job ? job.LabourRate : 0));
  const parts = round2(
    db
      .prepare('SELECT COALESCE(SUM(Quantity * UnitPrice), 0) AS value FROM JobPart WHERE MaintenanceID = ?')
      .get(maintenanceId).value,
  );
  // 211: a charge the customer has not agreed to is not part of the total. It is
  // still on the sheet, in its own line, so nobody has to guess where it went.
  const adjustments = round2(
    db
      .prepare('SELECT COALESCE(SUM(Amount), 0) AS value FROM JobAdjustment WHERE MaintenanceID = ? AND ApprovedAt IS NOT NULL')
      .get(maintenanceId).value,
  );
  const pending = round2(
    db
      .prepare('SELECT COALESCE(SUM(Amount), 0) AS value FROM JobAdjustment WHERE MaintenanceID = ? AND ApprovedAt IS NULL')
      .get(maintenanceId).value,
  );
  return { labour, parts, adjustments, pending, total: round2(labour + parts + adjustments) };
}

/** Write the total back onto the job. Call this after any line changes. */
function recomputeJobCost(db, maintenanceId) {
  const lines = jobLines(db, maintenanceId);
  db.prepare('UPDATE Maintenance SET Cost = ? WHERE MaintenanceID = ?').run(lines.total, maintenanceId);
  return lines;
}

/**
 * Give every job that has a typed total and no lines of its own one line that
 * reproduces that total, then write the total back. A database that predates
 * 205 keeps every figure it had: the difference between the old total and what
 * its parts already account for becomes one adjustment, labelled so a reader
 * knows where it came from. No hours are invented, because none were recorded.
 */
function backfillJobCosts(db, { reason = CARRIED_OVER } = {}) {
  const jobs = db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.Cost AS cost,
              COALESCE((SELECT SUM(p.Quantity * p.UnitPrice) FROM JobPart p WHERE p.MaintenanceID = m.MaintenanceID), 0) AS parts,
              COALESCE((SELECT COUNT(*) FROM JobAdjustment a WHERE a.MaintenanceID = m.MaintenanceID AND a.Reason = ?), 0) AS carried
       FROM Maintenance m
       ORDER BY m.MaintenanceID`,
    )
    .all(reason);
  const insert = db.prepare(
    "INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason, ApprovedAt) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
  );
  let carried = 0;
  for (const job of jobs) {
    // Only a job that already carries this line is skipped: a job with a real
    // adjustment still needs the difference between its old total and its lines.
    if (Number(job.carried) > 0) continue;
    const lines = jobLines(db, job.id);
    const gap = round2(Number(job.cost) - lines.total);
    if (gap !== 0) {
      insert.run(job.id, gap, reason);
      carried += 1;
    }
    recomputeJobCost(db, job.id);
  }
  return { carried };
}

/**
 * Record a job's hours and rate. Hours are the job's own labour record, so a
 * carried-over line - which exists only because a job had a total and no lines -
 * is dropped in the same step: a job must never show both for the same work.
 */
function setJobLabour(db, maintenanceId, hours, rate) {
  const cleanHours = round2(hours);
  const cleanRate = round2(rate);
  db.prepare('UPDATE Maintenance SET LabourHours = ?, LabourRate = ? WHERE MaintenanceID = ?').run(
    cleanHours,
    cleanRate,
    maintenanceId,
  );
  if (cleanHours > 0 && cleanRate > 0) {
    db.prepare('DELETE FROM JobAdjustment WHERE MaintenanceID = ? AND Reason = ?').run(maintenanceId, CARRIED_OVER);
  }
  return recomputeJobCost(db, maintenanceId);
}

module.exports = { CARRIED_OVER, jobLines, recomputeJobCost, backfillJobCosts, setJobLabour, round2 };
