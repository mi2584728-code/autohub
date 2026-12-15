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

module.exports = { exportRoles, mayExport, DEFAULT_ROLES };
