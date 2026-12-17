'use strict';
/**
 * Authentication and role based access control (RBAC).
 *
 * Passwords are never stored in clear text: each one is hashed with scrypt and
 * a random salt, and checked with a constant time comparison.
 */
const crypto = require('node:crypto');

const ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager', // 187, 2026-12-17: reads the money, and edits cars in their own branch
  EMPLOYEE: 'employee',
  CUSTOMER: 'customer',
};

/** scrypt$<salt>$<hash> */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, 'hex');
  const candidate = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== candidate.length) return false;
  return crypto.timingSafeEqual(expected, candidate);
}

/** The Employee.Role column holds 'Admin', 'Manager' or 'Sales Employee'. */
function roleFromEmployee(employee) {
  if (employee.Role === 'Admin') return ROLES.ADMIN;
  if (employee.Role === 'Manager') return ROLES.MANAGER;
  return ROLES.EMPLOYEE;
}

function loadUser(db, session) {
  if (!session.userId) return null;
  if (session.role === ROLES.CUSTOMER) {
    const row = db.prepare('SELECT * FROM Customer WHERE CustomerID = ?').get(session.userId);
    if (!row) return null;
    return {
      id: row.CustomerID,
      role: ROLES.CUSTOMER,
      name: row.Name,
      email: row.Email,
      phone: row.Phone,
      branchId: null,
    };
  }
  const row = db
    .prepare(
      `SELECT e.*, sa.Email AS LoginEmail, sa.ReadOnly FROM Employee e
       JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID
       WHERE e.EmployeeID = ?`,
    )
    .get(session.userId);
  if (!row) return null;
  return {
    id: row.EmployeeID,
    role: roleFromEmployee(row),
    /* 186: a demo login that may read every page and change nothing. The demo
       flag is kept apart because it means something more: a tour does not take
       files out either (188). A manager is not read-only any more: their pen is
       the cars, and src/permissions.js names exactly which addresses it covers. */
    demo: Boolean(row.ReadOnly),
    readOnly: Boolean(row.ReadOnly),
    name: row.Name,
    email: row.LoginEmail,
    phone: row.Phone,
    jobRole: row.Role,
    branchId: row.BranchID,
    salary: row.Salary,
  };
}

/**
 * Finds the account behind an email address. Customers keep their password in
 * Customer (as the diagram shows); staff credentials live in StaffAccount.
 */
function findLoginAccount(db, email) {
  const staff = db
    .prepare(
      `SELECT e.*, sa.Email AS LoginEmail, sa.Password AS LoginPassword, sa.DeactivatedAt
       FROM StaffAccount sa JOIN Employee e ON e.EmployeeID = sa.EmployeeID
       WHERE lower(sa.Email) = ?`,
    )
    .get(email);
  if (staff) {
    return {
      kind: 'employee',
      id: staff.EmployeeID,
      name: staff.Name,
      email: staff.LoginEmail,
      password: staff.LoginPassword,
      // 181: switched off by an admin. The password still has to be right before
      // the page says so, or the message would confirm an account to a stranger.
      deactivated: Boolean(staff.DeactivatedAt),
      role: roleFromEmployee(staff),
      employee: staff,
    };
  }
  const customer = db.prepare('SELECT * FROM Customer WHERE lower(Email) = ?').get(email);
  if (customer) {
    return {
      kind: 'customer',
      id: customer.CustomerID,
      name: customer.Name,
      email: customer.Email,
      password: customer.Password,
      role: ROLES.CUSTOMER,
      customer,
    };
  }
  return null;
}

function startSession(session, user) {
  session.userId = user.id;
  session.role = user.role;
}

/** The kind a preference row is keyed by, from the role on the session. */
function preferenceKind(user) {
  return user && user.role === ROLES.CUSTOMER ? 'customer' : 'employee';
}

/** Read a saved preference, or null when the person has never chosen one. */
function readPreference(db, user) {
  return readNamedPreference(db, user, preferenceKind(user));
}

/**
 * 250: a saved choice under its own name, so a date range can follow the
 * person without taking the theme's row. The table keys on (Kind, UserID) and
 * the value column is called Theme, which is a name from the first preference
 * rather than a limit on what can be stored.
 */
function readNamedPreference(db, user, kind) {
  if (!user) return null;
  return db.prepare('SELECT Theme FROM UserPreference WHERE Kind = ? AND UserID = ?').get(kind, user.id) || null;
}

/** Remember a named choice on the server, so it follows the person. */
function saveNamedPreference(db, user, kind, value) {
  if (!user) return;
  db.prepare(
    `INSERT INTO UserPreference (Kind, UserID, Theme) VALUES (?, ?, ?)
     ON CONFLICT (Kind, UserID) DO UPDATE SET Theme = excluded.Theme`,
  ).run(kind, user.id, value);
}

/** Remember a preference on the server, so it follows the person. */
function savePreference(db, user, theme) {
  if (!user) return;
  db.prepare(
    `INSERT INTO UserPreference (Kind, UserID, Theme) VALUES (?, ?, ?)
     ON CONFLICT (Kind, UserID) DO UPDATE SET Theme = excluded.Theme`,
  ).run(preferenceKind(user), user.id, theme);
}

/** Wrap a handler so it only runs for the given roles. */
function guard(...roles) {
  return (handler) => (ctx) => {
    if (!ctx.user) {
      ctx.flash('error', 'Please log in to continue.');
      const next = ctx.path === '/' ? '' : `?next=${encodeURIComponent(ctx.path)}`;
      return ctx.redirect(`/login${next}`);
    }
    if (!roles.includes(ctx.user.role)) {
      return ctx.forbidden();
    }
    return handler(ctx);
  };
}

/** Any signed-in person, whatever their role: the password screen, own settings. */
const requireAnyUser = (handler) => (ctx) => {
  if (!ctx.user) {
    ctx.flash('error', 'Please log in to continue.');
    const next = ctx.path === '/' ? '' : `?next=${encodeURIComponent(ctx.path)}`;
    return ctx.redirect(`/login${next}`);
  }
  return handler(ctx);
};
const requireCustomer = guard(ROLES.CUSTOMER);
const requireStaff = guard(ROLES.ADMIN, ROLES.EMPLOYEE, ROLES.MANAGER);
const requireAdmin = guard(ROLES.ADMIN);

module.exports = {
  ROLES,
  hashPassword,
  verifyPassword,
  roleFromEmployee,
  loadUser,
  findLoginAccount,
  startSession,
  readPreference,
  savePreference,
  readNamedPreference,
  saveNamedPreference,
  guard,
  requireAnyUser,
  requireCustomer,
  requireStaff,
  requireAdmin,
};
