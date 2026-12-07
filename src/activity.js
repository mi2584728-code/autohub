'use strict';
/**
 * Activity log - the document asks for "activity logs for sales and data
 * changes". Every write in the application records one row here.
 */
const { nowString } = require('./cars');

function logActivity(db, { actorType, actorId, actorName, action, details }) {
  db.prepare(
    `INSERT INTO ActivityLog (ActorType, ActorID, ActorName, Action, Details, CreatedAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(actorType, actorId || null, actorName || 'System', action, details || '', nowString());
}

/** Convenience wrapper for a logged-in user (staff or customer). */
function logUserActivity(db, user, action, details) {
  logActivity(db, {
    actorType: user.role,
    actorId: user.id,
    actorName: user.name,
    action,
    details,
  });
}

module.exports = { logActivity, logUserActivity };
