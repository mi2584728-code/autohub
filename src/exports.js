'use strict';
/**
 * 188: who may take a file out of the shop.
 *
 * Reading a report and downloading it are different acts: the first is a glance,
 * the second is the shop's numbers leaving the building in a spreadsheet. The
 * owner decides which roles may do the second, from one setting, and the answer
 * is read at request time so changing it needs no deploy.
 *
 * The list lives in the Setting table as comma-separated role names, the same
 * way the other owner-editable values live there.
 */
const DEFAULT_ROLES = ['admin', 'employee'];

function exportRoles(db) {
  const row = db.prepare("SELECT Value FROM Setting WHERE Key = 'reports.exportRoles'").get();
  const text = row && typeof row.Value === 'string' ? row.Value : '';
  if (!text.trim()) return DEFAULT_ROLES;
  return text
    .split(',')
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
}

/** May this signed-in person take a file?
 *
 * A manager may, once the owner lists that role: a file is a read, and a manager
 * is here to read the money. The demo tour never may: it is a walk through the
 * pages, not a copy of them.
 */
function mayExport(db, user) {
  if (!user) return false;
  if (user.demo) return false;
  return exportRoles(db).includes(String(user.role || '').toLowerCase());
}

/**
 * 189: a file that leaves the shop leaves a line behind.
 *
 * The activity log records writes, and an export is a read, so without this the
 * one act that copies the books out of the building would be the only one with
 * no record of it. Called by each file route once the file is built.
 */
function record(db, user, { reportKey, reportName, format, rows = 0, at }) {
  const stamp = at || require('./time').stored(new Date());
  db.prepare(
    'INSERT INTO ExportLog (StaffID, StaffName, ReportKey, ReportName, Format, Rows, At) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(
    user && user.id ? user.id : null,
    (user && user.name) || 'unknown',
    String(reportKey || ''),
    String(reportName || reportKey || ''),
    String(format || ''),
    Number(rows) || 0,
    stamp,
  );
}

/** The last exports, newest first, for the page the owner reads. */
function recent(db, limit = 100) {
  return db
    .prepare('SELECT * FROM ExportLog ORDER BY At DESC, ExportID DESC LIMIT ?')
    .all(Number(limit) || 100);
}

module.exports = { exportRoles, mayExport, record, recent, DEFAULT_ROLES };
