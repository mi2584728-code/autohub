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
  // 2026-12-17, widened 507: the manager's pen is the cars (inside their own
  // branch), a sale and a discount approval. Every other write on this list is
  // still refused for that role, so the reports stay a place a manager reads.
  { what: 'Add, edit and delete cars (a manager edits cars and their photos, in their own branch)', route: '/staff/cars', roles: ['employee', 'admin', 'manager'], write: true, managerWrite: true },
  { what: 'Move stock between branches', route: '/staff/inventory', roles: ['employee', 'admin', 'manager'], write: true },
  // 507 (the owner's call, 23 Dec): the manager records a sale and answers the
  // discount queue. The approval is the control, and it is written to the log
  // with the approver's name; a manager's own over-limit deal goes to the owner.
  { what: 'Record a sale', route: '/staff/sales/new', roles: ['employee', 'admin', 'manager'], write: true, managerWrite: true },
  { what: 'Approve a discount over the shop limit', route: '/staff/approvals', method: 'POST', roles: ['admin', 'manager'], write: true, managerWrite: true },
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

/**
 * The writes a manager is allowed, named route by route.
 *
 * A manager used to be read-only in every direction (187). The owner narrowed
 * that: a manager edits a car, manages its photos, records a sale and approves a
 * discount, and still cannot move stock, cancel anything or touch a staff
 * account. Keeping the list here means the guard and the matrix cannot disagree.
 */
const MANAGER_WRITES = [
  /* 507 (the owner's call, 23 Dec): a manager records a sale and approves a
     discount. Read-only on money made the showcase weaker than the shop it is
     meant to show, and the approval is the control: the sale over the limit
     still waits, still names who offered it, and the yes is still written to the
     activity log with the manager's name on it. Everything else stays refused. */
  /^POST \/staff\/sales$/,
  /^POST \/staff\/approvals\/\d+\/approve$/,
  /^POST \/staff\/cars\/\d+$/,
  /^POST \/staff\/cars\/\d+\/photos$/,
  /^POST \/staff\/cars\/\d+\/photos\/order$/,
  /^POST \/staff\/cars\/\d+\/photos\/\d+\/(move|primary|delete)$/,
];

/** May this role write to this address? Asked with the method and the path. */
function managerMayWrite(method, pathname) {
  if (String(method || '').toUpperCase() !== 'POST') return false;
  const path = String(pathname || '').split('?')[0].replace(/\/+$/, '');
  return MANAGER_WRITES.some((pattern) => pattern.test(`POST ${path}`));
}

module.exports = { ROLES, CAPABILITIES, MANAGER_WRITES, managerMayWrite };
