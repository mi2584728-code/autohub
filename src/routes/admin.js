'use strict';
/**
 * Administration: users (employees and customers), branches and the activity log.
 * Every route here is limited to the Admin role.
 */
const { Form } = require('../validate');
const ui = require('../ui');
const map = require('../map');
const { h, money, fmtDateTime, icon, csrfField } = ui;
const { requireAdmin, hashPassword } = require('../auth');
const { checkPassword, MIN_LENGTH: PASSWORD_MIN } = require('../passwords');
const { logUserActivity } = require('../activity');
const { nowString } = require('../cars');

const EMPLOYEE_ROLES = ['Admin', 'Sales Employee'];

function firstErrors(errors) {
  return Object.values(errors).join(' ');
}

/* ---------------------------------------------------------------------------
 * Users
 * ------------------------------------------------------------------------- */

function usersPage(ctx, formErrors = {}, values = {}) {
  const db = ctx.db;
  const employees = db
    .prepare(
      `SELECT e.*, sa.Email, sa.DeactivatedAt, b.Name AS BranchName,
              (SELECT COUNT(*) FROM LiveSale s WHERE s.EmployeeID = e.EmployeeID) AS Sales
       FROM Employee e
       JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID
       JOIN Branch b ON b.BranchID = e.BranchID ORDER BY e.EmployeeID`,
    )
    .all();
  const customerRows = db
    .prepare(
      `SELECT cu.*, (SELECT COUNT(*) FROM LiveSale s WHERE s.CustomerID = cu.CustomerID) AS Purchases
       FROM Customer cu ORDER BY cu.CustomerID`,
    )
    .all();

  const employeeRows = employees
    .map(
      (employee) => `<tr>
        <td><strong>${h(employee.Name)}</strong>${employee.DeactivatedAt ? '<div><span class="pill pill-warn">Deactivated</span></div>' : ''}<div class="muted small email-line" title="${h(employee.Email)}">${h(employee.Email)}</div></td>
        <td>${h(employee.Role)}</td>
        <td>${h(employee.BranchName)}</td>
        <td><span class="num-ltr" dir="ltr">${h(employee.Phone)}</span></td>
        <td class="num">${money(employee.Salary)}</td>
        <td class="num">${employee.Sales}</td>
        <td class="row-actions">
          <a class="btn btn-ghost btn-sm" href="/admin/users/${employee.EmployeeID}/edit">Edit</a>
          ${
            employee.EmployeeID === ctx.user.id
              ? '<span class="muted small">You</span>'
              : `<form method="post" action="/admin/users/${employee.EmployeeID}/deactivate" class="inline">
                   ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">${employee.DeactivatedAt ? 'Switch back on' : 'Switch off'}</button>
                 </form>
                 <form method="post" action="/admin/users/${employee.EmployeeID}/delete" class="inline" data-confirm="Delete this employee?">
                   ${csrfField(ctx)}<button class="btn btn-danger btn-sm" type="submit">Delete</button>
                 </form>`
          }
        </td>
      </tr>`,
    )
    .join('');

  const customerTable = customerRows
    .map(
      (customer) => `<tr>
        <td><strong>${h(customer.Name)}</strong><div class="muted small email-line" title="${h(customer.Email)}">${h(customer.Email)}</div></td>
        <td><span class="num-ltr" dir="ltr">${h(customer.Phone)}</span></td>
        <td class="num">${customer.Purchases}</td>
        <td class="row-actions">
          <form method="post" action="/admin/customers/${customer.CustomerID}/delete" class="inline" data-confirm="Delete this customer?">
            ${csrfField(ctx)}<button class="btn btn-danger btn-sm" type="submit">Delete</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');

  const body = `
  <section class="card">
    <div class="card-head"><h2>Add an employee</h2></div>
    <form method="post" action="/admin/users" class="form-grid">
      ${csrfField(ctx)}
      ${ui.textField({ label: 'Full name', name: 'name', value: values.name || '', error: formErrors.name })}
      ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: values.email || '', error: formErrors.email })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || '', error: formErrors.phone })}
      ${ui.selectField({ label: 'Role', name: 'role', value: values.role || 'Sales Employee', options: EMPLOYEE_ROLES, error: formErrors.role })}
      ${ui.textField({ label: 'Salary (EGP)', name: 'salary', value: values.salary || '', error: formErrors.salary })}
      ${ui.selectField({
        label: 'Branch',
        name: 'branchId',
        value: values.branchId || '',
        /* 190: a closed branch takes no new work, so it is not offered here. */
        options: db
          .prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name')
          .all()
          .map((branch) => ({ value: branch.BranchID, label: branch.Name })),
        error: formErrors.branchId,
      })}
      ${ui.textField({ label: 'Password', name: 'password', type: 'password', hint: `At least ${PASSWORD_MIN} characters, mixing letters with numbers or a symbol.`, error: formErrors.password })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Add employee</button></div>
    </form>
  </section>

  <section class="card">
    <div class="card-head"><h2>Employees</h2></div>
    <p class="muted small">Switching an account off keeps the person's sales and their name on them; the records still show who sold what. Switch it back on when they return.</p>
    <div class="table-wrap">
      <table class="data users-table">
        <thead><tr><th>Name</th><th>Role</th><th>Branch</th><th>Phone</th><th class="num">Salary</th><th class="num">Sales</th><th></th></tr></thead>
        <tbody>${employeeRows || '<tr><td colspan="7" class="muted">No employees yet. Add the first one above.</td></tr>'}</tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <div class="card-head"><h2>Customers</h2></div>
    <div class="table-wrap">
      <table class="data users-table">
        <thead><tr><th>Name</th><th>Phone</th><th class="num">Purchases</th><th></th></tr></thead>
        <tbody>${customerTable || '<tr><td colspan="4" class="muted">No customers.</td></tr>'}</tbody>
      </table>
    </div>
  </section>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Users', subtitle: 'Employees and customer accounts', body, active: '/admin/users', actions: ui.printButton() }));
}

function employeeCreate(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const name = form.text('name', 'Full name', { max: 100 });
  const email = form.email('email', 'Email');
  const phone = form.phone('phone', 'Phone');
  const role = form.oneOf('role', 'Role', EMPLOYEE_ROLES);
  const salary = form.money('salary', 'Salary', { min: 0, max: 10000000 });
  const branchId = form.int('branchId', 'Branch', { min: 1 });
  const password = form.password('password', 'Password');
  // 176: an administrator sets the first password for a new employee, so the
  // same strength rule applies here as on the change screen.
  if (password) {
    const verdict = checkPassword(password, { name, email });
    if (!verdict.ok) form.fail('password', verdict.message);
  }

  if (email && (db.prepare('SELECT 1 FROM StaffAccount WHERE lower(Email) = ?').get(email) || db.prepare('SELECT 1 FROM Customer WHERE lower(Email) = ?').get(email))) {
    form.fail('email', 'This email is already used by another account.');
  }
  if (branchId && !db.prepare('SELECT 1 FROM Branch WHERE BranchID = ?').get(branchId)) {
    form.fail('branchId', 'Choose an existing branch.');
  }

  if (!form.valid()) return usersPage(ctx, form.errors, form.values);

  const created = db
    .prepare('INSERT INTO Employee (Name, Role, Salary, Phone, BranchID) VALUES (?, ?, ?, ?, ?)')
    .run(name, role, salary, phone, branchId);
  db.prepare('INSERT INTO StaffAccount (EmployeeID, Email, Password) VALUES (?, ?, ?)').run(
    Number(created.lastInsertRowid),
    email,
    hashPassword(password),
  );
  logUserActivity(db, ctx.user, 'Employee added', `${name} (${role}) at branch #${branchId}`);
  ctx.flash('success', `${name} can now log in as ${role === 'Admin' ? 'an administrator' : 'a sales employee'}.`);
  return ctx.redirect('/admin/users');
}

function employeeEdit(ctx) {
  const db = ctx.db;
  const employee = db
    .prepare('SELECT e.*, sa.Email FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID WHERE e.EmployeeID = ?')
    .get(Number(ctx.params.id));
  if (!employee) return ctx.notFound();

  const body = `
  <form method="post" action="/admin/users/${employee.EmployeeID}" class="card form-card">
    ${csrfField(ctx)}
    <div class="form-grid">
      ${ui.textField({ label: 'Full name', name: 'name', value: employee.Name })}
      ${ui.textField({ label: 'Email', name: 'email', type: 'email', value: employee.Email })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: employee.Phone })}
      ${ui.selectField({ label: 'Role', name: 'role', value: employee.Role, options: EMPLOYEE_ROLES })}
      ${ui.textField({ label: 'Salary (EGP)', name: 'salary', value: employee.Salary })}
      ${ui.selectField({
        label: 'Branch',
        name: 'branchId',
        value: employee.BranchID,
        /* 190: a closed branch takes no new work, so it is not offered here. */
        options: db
          .prepare('SELECT BranchID, Name FROM Branch WHERE ClosedAt IS NULL ORDER BY Name')
          .all()
          .map((branch) => ({ value: branch.BranchID, label: branch.Name })),
      })}
      ${ui.textField({ label: 'New password', name: 'password', type: 'password', hint: 'Leave empty to keep the current password.' })}
    </div>
    <div class="form-actions">
      <button class="btn btn-primary" type="submit">Save changes</button>
      <a class="btn btn-ghost" href="/admin/users">Cancel</a>
    </div>
  </form>`;

  return ctx.html(ui.staffLayout(ctx, { title: `Edit ${employee.Name}`, body, active: '/admin/users' }));
}

function employeeUpdate(ctx) {
  const db = ctx.db;
  const employee = db.prepare('SELECT * FROM Employee WHERE EmployeeID = ?').get(Number(ctx.params.id));
  if (!employee) return ctx.notFound();

  const form = new Form(ctx.body);
  const name = form.text('name', 'Full name', { max: 100 });
  const email = form.email('email', 'Email');
  const phone = form.phone('phone', 'Phone');
  const role = form.oneOf('role', 'Role', EMPLOYEE_ROLES);
  const salary = form.money('salary', 'Salary', { min: 0, max: 10000000 });
  const branchId = form.int('branchId', 'Branch', { min: 1 });
  const password = form.raw('password');
  // 176: replaces the bare length check with the shared strength rule.
  if (password) {
    const verdict = checkPassword(password, { name, email });
    if (!verdict.ok) form.fail('password', verdict.message);
  }
  if (email) {
    const clash = db.prepare('SELECT EmployeeID FROM StaffAccount WHERE lower(Email) = ? AND EmployeeID <> ?').get(email, employee.EmployeeID);
    if (clash) form.fail('email', 'This email is already used by another employee.');
  }
  if (employee.EmployeeID === ctx.user.id && role !== 'Admin') {
    form.fail('role', 'You cannot remove your own administrator role.');
  }

  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect(`/admin/users/${employee.EmployeeID}/edit`);
  }

  db.prepare('UPDATE Employee SET Name = ?, Phone = ?, Role = ?, Salary = ?, BranchID = ? WHERE EmployeeID = ?').run(
    name,
    phone,
    role,
    salary,
    branchId,
    employee.EmployeeID,
  );
  db.prepare('UPDATE StaffAccount SET Email = ? WHERE EmployeeID = ?').run(email, employee.EmployeeID);
  if (password) {
    db.prepare('UPDATE StaffAccount SET Password = ? WHERE EmployeeID = ?').run(hashPassword(password), employee.EmployeeID);
  }
  logUserActivity(db, ctx.user, 'Employee updated', `${name} (${role})`);
  ctx.flash('success', 'Employee updated.');
  return ctx.redirect('/admin/users');
}

/* 181: a salesperson who leaves usually cannot be deleted, because their name is
   on every sale they wrote. Switching the login off keeps the records and shuts
   the door, and an admin can switch it back on when they return. */
function employeeDeactivate(ctx) {
  const db = ctx.db;
  const employee = db
    .prepare('SELECT e.*, sa.DeactivatedAt FROM Employee e JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID WHERE e.EmployeeID = ?')
    .get(Number(ctx.params.id));
  if (!employee) return ctx.notFound();
  if (employee.EmployeeID === ctx.user.id) {
    ctx.flash('error', 'You cannot switch off your own account.');
    return ctx.redirect('/admin/users');
  }
  const off = !employee.DeactivatedAt;
  db.prepare('UPDATE StaffAccount SET DeactivatedAt = ? WHERE EmployeeID = ?').run(
    off ? nowString() : null,
    employee.EmployeeID,
  );
  logUserActivity(db, ctx.user, off ? 'Employee switched off' : 'Employee switched back on', `${employee.Name} (${employee.Email})`);
  ctx.flash('success', off ? `${employee.Name} can no longer sign in. Their sales stay on the records.` : `${employee.Name} can sign in again.`);
  return ctx.redirect('/admin/users');
}

function employeeDelete(ctx) {
  const db = ctx.db;
  const employee = db.prepare('SELECT * FROM Employee WHERE EmployeeID = ?').get(Number(ctx.params.id));
  if (!employee) return ctx.notFound();
  if (employee.EmployeeID === ctx.user.id) {
    ctx.flash('error', 'You cannot delete your own account.');
    return ctx.redirect('/admin/users');
  }
  if (db.prepare('SELECT 1 FROM LiveSale WHERE EmployeeID = ?').get(employee.EmployeeID)) {
    ctx.flash('error', 'This employee has recorded sales, so the account is kept for the records.');
    return ctx.redirect('/admin/users');
  }
  db.prepare('DELETE FROM StaffAccount WHERE EmployeeID = ?').run(employee.EmployeeID);
  db.prepare('DELETE FROM Employee WHERE EmployeeID = ?').run(employee.EmployeeID);
  logUserActivity(db, ctx.user, 'Employee deleted', `${employee.Name} (${employee.Email})`);
  ctx.flash('success', 'Employee deleted.');
  return ctx.redirect('/admin/users');
}

function customerDelete(ctx) {
  const db = ctx.db;
  const customer = db.prepare('SELECT * FROM Customer WHERE CustomerID = ?').get(Number(ctx.params.id));
  if (!customer) return ctx.notFound();
  const used =
    db.prepare('SELECT 1 FROM LiveSale WHERE CustomerID = ?').get(customer.CustomerID) ||
    db.prepare('SELECT 1 FROM TestDrive WHERE CustomerID = ?').get(customer.CustomerID) ||
    db.prepare('SELECT 1 FROM Maintenance WHERE CustomerID = ?').get(customer.CustomerID);
  if (used) {
    ctx.flash('error', 'This customer has sales, test drives or service records, so the account is kept for the records.');
    return ctx.redirect('/admin/users');
  }
  db.prepare('DELETE FROM Customer WHERE CustomerID = ?').run(customer.CustomerID);
  logUserActivity(db, ctx.user, 'Customer deleted', `${customer.Name} (${customer.Email})`);
  ctx.flash('success', 'Customer deleted.');
  return ctx.redirect('/admin/users');
}

/* ---------------------------------------------------------------------------
 * Branches
 * ------------------------------------------------------------------------- */

function branchesPage(ctx, errors = {}, values = {}) {
  const db = ctx.db;
  const rows = db
    .prepare(
      `SELECT b.*,
              (SELECT COUNT(*) FROM Car c WHERE c.BranchID = b.BranchID) AS Cars,
              (SELECT COUNT(*) FROM Employee e WHERE e.BranchID = b.BranchID) AS Employees
       FROM Branch b ORDER BY b.BranchID`,
    )
    .all();

  const table = rows
    .map(
      (branch) => `<tr>
        <td><strong>${h(branch.Name)}</strong>${branch.ClosedAt ? ' <span class="pill pill-warn">Closed</span>' : ''}</td>
        <td>${h(branch.Location)}</td>
        <td>${ui.phoneText(branch.Phone)}</td>
        <td class="num">${branch.Cars}</td>
        <td class="num">${branch.Employees}</td>
        <td class="row-actions">
          <form method="post" action="/admin/branches/${branch.BranchID}/close" class="inline"${branch.ClosedAt ? '' : ' data-confirm="Close this branch? Its cars, sales and staff stay on the books."'}>
            ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">${branch.ClosedAt ? 'Reopen' : 'Close'}</button>
          </form>
          <form method="post" action="/admin/branches/${branch.BranchID}" class="inline">
            ${csrfField(ctx)}
            <input class="input input-sm" name="name" value="${h(branch.Name)}" aria-label="Name">
            <input class="input input-sm" name="location" value="${h(branch.Location)}" aria-label="Location">
            <input class="input input-sm" name="phone" value="${h(branch.Phone)}" aria-label="Phone">
            <button class="btn btn-ghost btn-sm" type="submit">Save</button>
          </form>
          <form method="post" action="/admin/branches/${branch.BranchID}/delete" class="inline" data-confirm="Delete this branch?">
            ${csrfField(ctx)}<button class="btn btn-danger btn-sm" type="submit">Delete</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');

  /* 456: where the branches are. The drawing is the country, not a road map, and
     the legend under it names each pin with its stock count, in the same order -
     five branches, four of them inside thirty kilometres, so numbered pins and a
     list read better than five labels piled on top of each other. */
  const drawn = map.branchMap(rows);
  const legend = drawn.pins.length
    ? `<ol class="map-legend">${drawn.pins
        .map(
          (pin) =>
            `<li><span class="map-legend-number">${pin.number}</span> <a href="/b/${h(pin.branch.BranchID)}">${h(pin.branch.Name)}</a> <span class="muted small">${pin.branch.Cars} car${pin.branch.Cars === 1 ? '' : 's'}</span></li>`,
        )
        .join('')}</ol>`
    : '<p class="muted">No branch has a position on record yet.</p>';
  const missing = drawn.missing.length
    ? `<p class="muted small">No position on record for ${drawn.missing.map((branch) => h(branch.Name)).join(', ')}, so ${drawn.missing.length === 1 ? 'it has' : 'they have'} no pin.</p>`
    : '';
  const mapCard = `<section class="card">
    <div class="card-head"><h2>Where the branches are</h2></div>
    ${drawn.svg}
    ${legend}
    ${missing}
    <p class="muted small">Each pin is the latitude and longitude on the branch record, drawn on a plain outline of Egypt rather than a road map. Pins that land on top of one another are nudged a few pixels apart so every number can be read; the list above names the branch behind each one. Distances between pins are true to the coordinates; the roads, the city limits and the coastline are not.</p>
  </section>`;

  const body = `
  ${mapCard}
  <section class="card">
    <div class="card-head"><h2>Add a branch</h2></div>
    <form method="post" action="/admin/branches" class="form-grid form-grid-inline">
      ${csrfField(ctx)}
      ${ui.textField({ label: 'Name', name: 'name', value: values.name || '', error: errors.name })}
      ${ui.textField({ label: 'Location', name: 'location', value: values.location || '', error: errors.location })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || '', error: errors.phone })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Add branch</button></div>
    </form>
  </section>

  <section class="card">
    <div class="card-head"><h2>Branches</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Name</th><th>Location</th><th>Phone</th><th class="num">Cars</th><th class="num">Employees</th><th>Edit</th></tr></thead>
        <tbody>${table || '<tr><td colspan="6" class="muted">No branches yet. Add the first one above.</td></tr>'}</tbody>
      </table>
    </div>
  </section>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Branches', subtitle: 'Showroom locations', body, active: '/admin/branches', actions: ui.printButton() }));
}

function branchCreate(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const name = form.text('name', 'Name', { max: 100 });
  const location = form.text('location', 'Location', { max: 200 });
  const phone = form.phone('phone', 'Phone');
  if (!form.valid()) return branchesPage(ctx, form.errors, form.values);

  const result = db.prepare('INSERT INTO Branch (Name, Location, Phone) VALUES (?, ?, ?)').run(name, location, phone);
  logUserActivity(db, ctx.user, 'Branch added', `${name} at ${location}`);
  ctx.flash('success', 'Branch added.');
  return ctx.redirect('/admin/branches');
}

function branchUpdate(ctx) {
  const db = ctx.db;
  const branch = db.prepare('SELECT * FROM Branch WHERE BranchID = ?').get(Number(ctx.params.id));
  if (!branch) return ctx.notFound();
  const form = new Form(ctx.body);
  const name = form.text('name', 'Name', { max: 100 });
  const location = form.text('location', 'Location', { max: 200 });
  const phone = form.phone('phone', 'Phone');
  if (!form.valid()) {
    ctx.flash('error', firstErrors(form.errors));
    return ctx.redirect('/admin/branches');
  }
  db.prepare('UPDATE Branch SET Name = ?, Location = ?, Phone = ? WHERE BranchID = ?').run(name, location, phone, branch.BranchID);
  logUserActivity(db, ctx.user, 'Branch updated', `${name} at ${location}`);
  ctx.flash('success', 'Branch updated.');
  return ctx.redirect('/admin/branches');
}

/* 190: a branch closes instead of being deleted. Deleting is refused while it
   holds cars or staff, and it takes the history with it; closing keeps every
   row and only stops the branch being offered for new work. */
function branchClose(ctx) {
  const db = ctx.db;
  const branch = db.prepare('SELECT * FROM Branch WHERE BranchID = ?').get(Number(ctx.params.id));
  if (!branch) return ctx.notFound();
  if (branch.ClosedAt) {
    db.prepare('UPDATE Branch SET ClosedAt = NULL WHERE BranchID = ?').run(branch.BranchID);
    logUserActivity(db, ctx.user, 'Branch reopened', branch.Name);
    ctx.flash('success', 'Branch reopened.');
    return ctx.redirect('/admin/branches');
  }
  const open = db.prepare("SELECT COUNT(*) AS n FROM Car WHERE BranchID = ? AND Status = 'Available'").get(branch.BranchID).n;
  db.prepare('UPDATE Branch SET ClosedAt = ? WHERE BranchID = ?').run(nowString(), branch.BranchID);
  logUserActivity(db, ctx.user, 'Branch closed', `${branch.Name} (${open} available car(s) still on its floor)`);
  ctx.flash('success', open ? 'Branch closed. Its cars and sales stay on the books.' : 'Branch closed.');
  return ctx.redirect('/admin/branches');
}

function branchDelete(ctx) {
  const db = ctx.db;
  const branch = db.prepare('SELECT * FROM Branch WHERE BranchID = ?').get(Number(ctx.params.id));
  if (!branch) return ctx.notFound();
  const used =
    db.prepare('SELECT 1 FROM Car WHERE BranchID = ?').get(branch.BranchID) ||
    db.prepare('SELECT 1 FROM Employee WHERE BranchID = ?').get(branch.BranchID);
  if (used) {
    ctx.flash('error', 'This branch still has cars or employees. Move them first.');
    return ctx.redirect('/admin/branches');
  }
  db.prepare('DELETE FROM Branch WHERE BranchID = ?').run(branch.BranchID);
  logUserActivity(db, ctx.user, 'Branch deleted', branch.Name);
  ctx.flash('success', 'Branch deleted.');
  return ctx.redirect('/admin/branches');
}

/* ---------------------------------------------------------------------------
 * Activity log
 * ------------------------------------------------------------------------- */

function activityPage(ctx) {
  const db = ctx.db;
  const action = typeof ctx.query.action === 'string' ? ctx.query.action : '';
  const actions = db.prepare('SELECT DISTINCT Action FROM ActivityLog ORDER BY Action').all();
  let sql = 'SELECT * FROM ActivityLog WHERE 1 = 1';
  const params = [];
  if (action) {
    sql += ' AND Action = ?';
    params.push(action);
  }
  sql += ' ORDER BY CreatedAt DESC, LogID DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params);

  const table = rows
    .map(
      (row) => `<tr>
        <td>${h(fmtDateTime(row.CreatedAt))}</td>
        <td>${h(row.ActorName)}<div class="muted small">${h(row.ActorType)}</div></td>
        <td>${h(row.Action)}</td>
        <td>${h(row.Details)}</td>
      </tr>`,
    )
    .join('');

  const body = `
  <form class="toolbar" method="get" action="/admin/activity">
    <select class="input" name="action" aria-label="Action">
      <option value="">Every action</option>
      ${actions.map((row) => `<option value="${h(row.Action)}"${action === row.Action ? ' selected' : ''}>${h(row.Action)}</option>`).join('')}
    </select>
    <button class="btn btn-ghost" type="submit">Filter</button>
    <span class="muted small">${rows.length} entries</span>
  </form>
  <div class="card">
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead>
        <tbody>${table || '<tr><td colspan="4" class="muted">No activity yet.</td></tr>'}</tbody>
      </table>
    </div>
  </div>
  <p class="muted small">Every sale, car change, booking and account change is written here automatically.</p>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Activity log', subtitle: 'Audit trail of sales and data changes', body, active: '/admin/activity' }));
}

module.exports = function registerAdmin(app) {
  /* Every admin page lives under /admin, but the root of that tree had no page,
     so anyone who typed the obvious URL landed on the 404. It is guarded like
     the pages under it: a visitor is sent to the login page, a customer is
     refused, and an admin lands on the console. */
  app.get('/admin', requireAdmin((ctx) => ctx.redirect('/staff')));
  app.get('/admin/users', requireAdmin((ctx) => usersPage(ctx)));
  app.post('/admin/users', requireAdmin(employeeCreate));
  app.get('/admin/users/:id/edit', requireAdmin(employeeEdit));
  app.post('/admin/users/:id/deactivate', requireAdmin(employeeDeactivate));
  app.post('/admin/users/:id', requireAdmin(employeeUpdate));
  app.post('/admin/users/:id/delete', requireAdmin(employeeDelete));
  app.post('/admin/customers/:id/delete', requireAdmin(customerDelete));
  app.get('/admin/branches', requireAdmin((ctx) => branchesPage(ctx)));
  app.post('/admin/branches', requireAdmin(branchCreate));
  app.post('/admin/branches/:id', requireAdmin(branchUpdate));
  app.post('/admin/branches/:id/close', requireAdmin(branchClose));
  app.post('/admin/branches/:id/delete', requireAdmin(branchDelete));
  app.get('/admin/activity', requireAdmin(activityPage));
};
