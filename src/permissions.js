'use strict';
/**
 * What each role may do, in one place.
 *
 * Every row names the route that enforces it, so the page and the guards cannot
 * drift apart without someone noticing: if a route's guard changes, the row
 * here is wrong and the test fails.
 */
const ROLES = ['admin', 'employee', 'customer'];

const CAPABILITIES = [
  { what: 'Browse the catalogue and see prices', route: '/cars', roles: ROLES },
  // A booking is a POST, not a page: the row says so, because the guard that
  // matters is on the action.
  { what: 'Book a test drive', route: '/test-drives', method: 'POST', roles: ['customer'] },
  { what: 'See your own bookings, alerts and saved searches', route: '/account', roles: ['customer'] },
  { what: 'See the test drives booked at the branch', route: '/staff/test-drives', roles: ['employee', 'admin'] },
  { what: 'Add, edit and delete cars', route: '/staff/cars', roles: ['employee', 'admin'] },
  { what: 'Move stock between branches', route: '/staff/inventory', roles: ['employee', 'admin'] },
  { what: 'Record a sale', route: '/staff/sales/new', roles: ['employee', 'admin'] },
  // A salesperson may cancel a sale with a reason: 155-157 made the void a
  // recorded, attributed act rather than a manager-only one, and the audit
  // counts voids per person. The matrix says what the server does.
  { what: 'Cancel a sale', route: '/staff/cancellations', roles: ['employee', 'admin'] },
  { what: 'See reports and the owner dashboard', route: '/staff/reports', roles: ['employee', 'admin'] },
  { what: 'See what changed in the last day', route: '/staff/activity', roles: ['employee', 'admin'] },
  { what: 'Create and edit staff accounts', route: '/admin/users', roles: ['admin'] },
];

module.exports = { ROLES, CAPABILITIES };
