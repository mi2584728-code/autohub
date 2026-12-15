'use strict';
/**
 * What each role may do, in one place.
 *
 * Every row names the route that enforces it, so the page and the guards cannot
 * drift apart without someone noticing: if a route's guard changes, the row
 * here is wrong and the test fails.
 *
 * `write` marks the rows whose point is a change. The page itself may open for
 * a manager, but the action behind it is refused (187), so the training notes
 * read the flag and say plainly that the role may look and not change.
 */
const ROLES = ['admin', 'manager', 'employee', 'customer'];

const CAPABILITIES = [
  { what: 'Browse the catalogue and see prices', route: '/cars', roles: ROLES },
  // A booking is a POST, not a page: the row says so, because the guard that
  // matters is on the action.
  { what: 'Book a test drive', route: '/test-drives', method: 'POST', roles: ['customer'] },
  { what: 'See your own bookings, alerts and saved searches', route: '/account', roles: ['customer'] },
  { what: 'See the test drives booked at the branch', route: '/staff/test-drives', roles: ['employee', 'admin', 'manager'] },
  { what: 'Add, edit and delete cars', route: '/staff/cars', roles: ['employee', 'admin', 'manager'], write: true },
  { what: 'Move stock between branches', route: '/staff/inventory', roles: ['employee', 'admin', 'manager'], write: true },
  { what: 'Record a sale', route: '/staff/sales/new', roles: ['employee', 'admin', 'manager'], write: true },
  // A salesperson may cancel a sale with a reason: 155-157 made the void a
  // recorded, attributed act rather than a manager-only one, and the audit
  // counts voids per person. The matrix says what the server does.
  { what: 'Cancel a sale', route: '/staff/cancellations', roles: ['employee', 'admin', 'manager'], write: true },
  { what: 'See reports and the owner dashboard', route: '/staff/reports', roles: ['employee', 'admin', 'manager'] },
  { what: 'See what changed in the last day', route: '/staff/activity', roles: ['employee', 'admin', 'manager'] },
  // 187: a manager reads the numbers and the stock, and every write is refused.
  { what: 'Read the stock and its ageing', route: '/staff/inventory', roles: ['employee', 'admin', 'manager'] },
  { what: 'Read a staff profile', route: '/staff/profile', roles: ['employee', 'admin', 'manager'] },
  { what: 'Change nothing at all', route: '/staff/duty', method: 'POST', roles: [] },
  { what: 'Create and edit staff accounts', route: '/admin/users', roles: ['admin'], write: true },
];

module.exports = { ROLES, CAPABILITIES };
