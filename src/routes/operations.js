'use strict';
const time = require('../time');
/**
 * Operations (approved extras): suppliers and purchase orders, inventory
 * import/export, database backups, price change history, insurance and licence
 * tracking, and cancellation reasons.
 *
 * Everything here works on the extra tables in PART 3 of db/schema.sql, so the
 * seven entities of the assignment's diagram are untouched.
 */
const fs = require('node:fs');
const { Form } = require('../validate');
const exportPolicy = require('../exports');
const ui = require('../ui');
const { h, money, fmtDate, statusPill, csrfField } = ui;
const { requireStaff, requireAdmin } = require('../auth');
const { logUserActivity } = require('../activity');
const { refreshCarStatus } = require('../cars');
const backups = require('../backup');

const ORDER_STATUSES = ['Ordered', 'Received', 'Cancelled'];
const CANCEL_REASONS = [
  'Customer changed their mind',
  'Finance not approved',
  'Price too high',
  'Found another car',
  'Delivery took too long',
  'Duplicate booking',
  'Other',
];

function pad(n) {
  return String(n).padStart(2, '0');
}

function nowString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function todayString(date = new Date()) {
  return date ? time.isoDate(date) : time.today();
}

function daysUntil(dateString) {
  if (!dateString) return null;
  const target = Date.parse(`${String(dateString).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target)) return null;
  const today = Date.parse(`${todayString()}T00:00:00`);
  return Math.round((target - today) / (24 * 60 * 60 * 1000));
}

/** A small pill for a date that has to stay valid (insurance, licence). */
function expiryPill(dateString) {
  const days = daysUntil(dateString);
  if (days === null) return '<span class="pill pill-muted">Not recorded</span>';
  if (days < 0) return `<span class="pill pill-red">Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago</span>`;
  if (days <= 30) return `<span class="pill pill-amber">Expires in ${days} day${days === 1 ? '' : 's'}</span>`;
  return '<span class="pill pill-green">Valid</span>';
}

function scopeBranch(ctx) {
  return ctx.user.role === 'admin' ? null : ctx.user.branchId;
}

function branches(db) {
  return db.prepare('SELECT * FROM Branch ORDER BY Name').all();
}

function suppliers(db) {
  return db.prepare('SELECT * FROM Supplier ORDER BY Name').all();
}

function orderTotals(db, orderId) {
  const row = db
    .prepare('SELECT COALESCE(SUM(Quantity * UnitCost), 0) AS total FROM PurchaseOrderItem WHERE PurchaseOrderID = ?')
    .get(orderId);
  db.prepare('UPDATE PurchaseOrder SET TotalAmount = ? WHERE PurchaseOrderID = ?').run(row.total, orderId);
  return row.total;
}

/* ---------------------------------------------------------------------------
 * Suppliers
 * ------------------------------------------------------------------------- */

function suppliersPage(ctx, errors = {}, values = {}) {
  const db = ctx.db;
  const rows = db
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM PurchaseOrder po WHERE po.SupplierID = s.SupplierID) AS Orders,
              (SELECT COALESCE(SUM(po.TotalAmount), 0) FROM PurchaseOrder po WHERE po.SupplierID = s.SupplierID) AS Spent
       FROM Supplier s ORDER BY s.Name`,
    )
    .all();

  const table = rows.length
    ? rows
        .map(
          (row) => `<tr>
        <td><strong>${h(row.Name)}</strong><div class="muted small">${h(row.Category || '')}</div></td>
        <td>${h(row.ContactPerson || '-')}</td>
        <td>${
          // 230: the phone number is the reason this list exists, so it is its own
          // column and it can be dialled rather than copied out by hand.
          row.Phone
            ? `<a href="tel:${h(String(row.Phone).replace(/\s+/g, ''))}" dir="ltr">${h(row.Phone)}</a>`
            : '-'
        }</td>
        <td>${h(row.Email || '-')}<div class="muted small">${h(row.Address || '')}</div></td>
        <td class="num">${row.Orders}</td>
        <td class="num">${money(row.Spent)}</td>
        <td class="row-actions">
          <form method="post" action="/staff/suppliers/${row.SupplierID}/delete" class="inline" data-confirm="Delete this supplier?">
            ${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit" ${row.Orders ? 'disabled title="This supplier has purchase orders"' : ''}>Delete</button>
          </form>
        </td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="7" class="muted">No suppliers yet. Add the first one below.</td></tr>';

  const body = `
  <div class="card">
    <div class="card-head"><h2>Suppliers</h2></div>
    <p class="muted small">Where the showroom buys stock: cars from dealers, parts and consumables from local suppliers.</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Supplier</th><th>Contact</th><th>Phone</th><th>Email and address</th><th class="num">Orders</th><th class="num">Total ordered</th><th></th></tr></thead>
        <tbody>${table}</tbody>
      </table>
    </div>
  </div>

  <section class="card">
    <div class="card-head"><h2>Add a supplier</h2></div>
    <form method="post" action="/staff/suppliers" class="form-grid">
      ${csrfField(ctx)}
      ${ui.textField({ label: 'Name', name: 'name', value: values.name || '', error: errors.name, required: true })}
      ${ui.textField({ label: 'Contact person', name: 'contact', value: values.contact || '', error: errors.contact })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || '', error: errors.phone })}
      ${ui.textField({ label: 'Email', name: 'email', value: values.email || '', error: errors.email, type: 'email' })}
      ${ui.textField({ label: 'Address', name: 'address', value: values.address || '', error: errors.address })}
      ${ui.textField({ label: 'Category', name: 'category', value: values.category || '', error: errors.category, hint: 'Vehicles, spare parts, tyres, consumables' })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Add supplier</button></div>
    </form>
  </section>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Suppliers', subtitle: 'Who the showroom buys from', body, active: '/staff/suppliers', actions: ui.printButton() }));
}

function supplierCreate(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const name = form.text('name', 'Name', { max: 150 });
  const contact = form.text('contact', 'Contact person', { required: false, max: 120 });
  const phone = form.text('phone', 'Phone', { required: false, max: 30 });
  const email = form.text('email', 'Email', { required: false, max: 150 });
  const address = form.text('address', 'Address', { required: false, max: 200 });
  const category = form.text('category', 'Category', { required: false, max: 60 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return suppliersPage(ctx, form.errors, form.values);
  }
  db.prepare('INSERT INTO Supplier (Name, ContactPerson, Phone, Email, Address, Category, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    name,
    contact,
    phone,
    email,
    address,
    category,
    nowString(),
  );
  logUserActivity(db, ctx.user, 'Supplier added', name);
  ctx.flash('success', `${name} added.`);
  return ctx.redirect('/staff/suppliers');
}

function supplierDelete(ctx) {
  const db = ctx.db;
  const id = Number(ctx.params.id);
  const used = db.prepare('SELECT COUNT(*) AS c FROM PurchaseOrder WHERE SupplierID = ?').get(id);
  if (used.c) {
    ctx.flash('error', 'This supplier has purchase orders, so it cannot be deleted.');
    return ctx.redirect('/staff/suppliers');
  }
  db.prepare('DELETE FROM Supplier WHERE SupplierID = ?').run(id);
  logUserActivity(db, ctx.user, 'Supplier deleted', `Supplier #${id}`);
  ctx.flash('success', 'Supplier deleted.');
  return ctx.redirect('/staff/suppliers');
}

/* ---------------------------------------------------------------------------
 * Purchase orders
 * ------------------------------------------------------------------------- */

function purchaseOrdersPage(ctx, errors = {}, values = {}) {
  const db = ctx.db;
  const orders = db
    .prepare(
      `SELECT po.*, s.Name AS SupplierName, b.Name AS BranchName,
              (SELECT COUNT(*) FROM PurchaseOrderItem i WHERE i.PurchaseOrderID = po.PurchaseOrderID) AS Items
       FROM PurchaseOrder po
       JOIN Supplier s ON s.SupplierID = po.SupplierID
       JOIN Branch b ON b.BranchID = po.BranchID
       ORDER BY po.OrderDate DESC, po.PurchaseOrderID DESC`,
    )
    .all();

  const rows = orders.length
    ? orders
        .map(
          (order) => `<tr>
        <td><a href="/staff/purchase-orders/${order.PurchaseOrderID}"><strong>PO-${String(order.PurchaseOrderID).padStart(4, '0')}</strong></a>
          <div class="muted small">${order.Items} line${order.Items === 1 ? '' : 's'}</div></td>
        <td>${h(order.SupplierName)}</td>
        <td>${h(order.BranchName)}</td>
        <td>${fmtDate(order.OrderDate)}<div class="muted small">expected ${fmtDate(order.ExpectedDate)}</div></td>
        <td>${statusPill(order.Status)}</td>
        <td class="num">${money(order.TotalAmount)}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="6" class="muted">No purchase orders yet. Raise the first one above.</td></tr>';

  const supplierOptions = suppliers(db).map((supplier) => ({ value: supplier.SupplierID, label: supplier.Name }));
  const branchOptions = branches(db).map((branch) => ({ value: branch.BranchID, label: branch.Name }));

  const body = `
  <div class="card">
    <div class="card-head"><h2>Purchase orders</h2></div>
    <p class="muted small">What the showroom has ordered from its suppliers, and what has arrived.</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Order</th><th>Supplier</th><th>Branch</th><th>Dates</th><th>Status</th><th class="num">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>

  <section class="card">
    <div class="card-head"><h2>New purchase order</h2></div>
    <form method="post" action="/staff/purchase-orders" class="form-grid">
      ${csrfField(ctx)}
      ${ui.selectField({ label: 'Supplier', name: 'supplierId', value: values.supplierId || '', options: supplierOptions, error: errors.supplierId })}
      ${ui.selectField({ label: 'Deliver to', name: 'branchId', value: values.branchId || '', options: branchOptions, error: errors.branchId })}
      ${ui.textField({ label: 'Expected date', name: 'expectedDate', value: values.expectedDate || todayString(), type: 'date', error: errors.expectedDate, attrs: 'data-when' })}
      ${ui.textField({ label: 'First line: description', name: 'description', value: values.description || '', error: errors.description })}
      ${ui.textField({ label: 'Quantity', name: 'quantity', value: values.quantity || '1', type: 'number', error: errors.quantity })}
      ${ui.textField({ label: 'Unit cost (EGP)', name: 'unitCost', value: values.unitCost || '', type: 'number', error: errors.unitCost })}
      ${ui.textField({ label: 'Notes', name: 'notes', value: values.notes || '', error: errors.notes })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Create order</button></div>
    </form>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, { title: 'Purchase orders', subtitle: 'Orders sent to suppliers', body, active: '/staff/purchase-orders', actions: ui.printButton() }),
  );
}

function purchaseOrderCreate(ctx) {
  const db = ctx.db;
  const form = new Form(ctx.body);
  const supplierId = form.int('supplierId', 'Supplier', { min: 1 });
  const branchId = form.int('branchId', 'Branch', { min: 1 });
  const expectedDate = form.text('expectedDate', 'Expected date', { required: false, max: 10 });
  const description = form.text('description', 'Description', { max: 200 });
  const quantity = form.int('quantity', 'Quantity', { min: 1, max: 1000 });
  const unitCost = form.money('unitCost', 'Unit cost', { min: 1 });
  const notes = form.text('notes', 'Notes', { required: false, max: 300 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return purchaseOrdersPage(ctx, form.errors, form.values);
  }
  const result = db
    .prepare('INSERT INTO PurchaseOrder (SupplierID, BranchID, OrderDate, ExpectedDate, Status, TotalAmount, Notes, CreatedBy) VALUES (?, ?, ?, ?, ?, 0, ?, ?)')
    .run(supplierId, branchId, todayString(), expectedDate || null, 'Ordered', notes, ctx.user.id);
  const orderId = Number(result.lastInsertRowid);
  db.prepare('INSERT INTO PurchaseOrderItem (PurchaseOrderID, Description, Quantity, UnitCost) VALUES (?, ?, ?, ?)').run(
    orderId,
    description,
    quantity,
    unitCost,
  );
  orderTotals(db, orderId);
  logUserActivity(db, ctx.user, 'Purchase order created', `PO-${String(orderId).padStart(4, '0')} for supplier #${supplierId}`);
  ctx.flash('success', `PO-${String(orderId).padStart(4, '0')} created.`);
  return ctx.redirect(`/staff/purchase-orders/${orderId}`);
}

function purchaseOrderPage(ctx) {
  const db = ctx.db;
  const id = Number(ctx.params.id);
  const order = db
    .prepare(
      `SELECT po.*, s.Name AS SupplierName, s.ContactPerson, s.Phone AS SupplierPhone, s.Email AS SupplierEmail,
              b.Name AS BranchName
       FROM PurchaseOrder po
       JOIN Supplier s ON s.SupplierID = po.SupplierID
       JOIN Branch b ON b.BranchID = po.BranchID
       WHERE po.PurchaseOrderID = ?`,
    )
    .get(id);
  if (!order) return ctx.notFound();

  const items = db.prepare('SELECT * FROM PurchaseOrderItem WHERE PurchaseOrderID = ? ORDER BY ItemID').all(id);
  const itemRows = items
    .map(
      (item) => `<tr>
      <td>${h(item.Description)}</td>
      <td class="num">${item.Quantity}</td>
      <td class="num">${money(item.UnitCost)}</td>
      <td class="num">${money(item.Quantity * item.UnitCost)}</td>
    </tr>`,
    )
    .join('');

  const statusButtons = ORDER_STATUSES.filter((status) => status !== order.Status)
    .map(
      (status) => `<form method="post" action="/staff/purchase-orders/${order.PurchaseOrderID}/status" class="inline">
        ${csrfField(ctx)}<input type="hidden" name="status" value="${status}">
        <button class="btn ${status === 'Received' ? 'btn-primary' : 'btn-ghost'} btn-sm" type="submit">Mark ${status.toLowerCase()}</button>
      </form>`,
    )
    .join(' ');

  const body = `

  <div class="stat-row">
    <div class="stat"><span class="stat-label">Status</span><strong>${statusPill(order.Status)}</strong></div>
    <div class="stat"><span class="stat-label">Lines</span><strong>${items.length}</strong></div>
    <div class="stat"><span class="stat-label">Total</span><strong>${money(order.TotalAmount)}</strong></div>
  </div>

  <div class="card">
    <div class="card-head"><h2>Items</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Line total</th></tr></thead>
        <tbody>${itemRows || '<tr><td colspan="4" class="muted">No items yet.</td></tr>'}</tbody>
      </table>
    </div>
    ${order.Notes ? `<p class="muted small">Notes: ${h(order.Notes)}</p>` : ''}
    <p class="muted small">Supplier contact: ${h(order.ContactPerson || '-')} &middot; ${h(order.SupplierPhone || '')} &middot; ${h(order.SupplierEmail || '')}</p>
  </div>

  <section class="card">
    <div class="card-head"><h2>Add an item</h2></div>
    <form method="post" action="/staff/purchase-orders/${order.PurchaseOrderID}/items" class="form-grid form-grid-inline">
      ${csrfField(ctx)}
      ${ui.textField({ label: 'Description', name: 'description', value: '' })}
      ${ui.textField({ label: 'Quantity', name: 'quantity', value: '1', type: 'number' })}
      ${ui.textField({ label: 'Unit cost (EGP)', name: 'unitCost', value: '', type: 'number' })}
      <div class="form-actions"><button class="btn btn-primary" type="submit">Add line</button></div>
    </form>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: `PO-${String(order.PurchaseOrderID).padStart(4, '0')}`,
      subtitle: `${order.SupplierName} - ${order.BranchName} - ordered ${fmtDate(order.OrderDate)} - expected ${fmtDate(order.ExpectedDate)}`,
      body,
      active: '/staff/purchase-orders',
      actions: `${statusButtons}<a class="btn btn-ghost" href="/staff/purchase-orders">All orders</a>`,
    }),
  );
}

function purchaseOrderAddItem(ctx) {
  const db = ctx.db;
  const id = Number(ctx.params.id);
  const order = db.prepare('SELECT * FROM PurchaseOrder WHERE PurchaseOrderID = ?').get(id);
  if (!order) return ctx.notFound();
  const form = new Form(ctx.body);
  const description = form.text('description', 'Description', { max: 200 });
  const quantity = form.int('quantity', 'Quantity', { min: 1, max: 1000 });
  const unitCost = form.money('unitCost', 'Unit cost', { min: 1 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/purchase-orders/${id}`);
  }
  db.prepare('INSERT INTO PurchaseOrderItem (PurchaseOrderID, Description, Quantity, UnitCost) VALUES (?, ?, ?, ?)').run(id, description, quantity, unitCost);
  orderTotals(db, id);
  logUserActivity(db, ctx.user, 'Purchase order updated', `PO-${String(id).padStart(4, '0')}: added ${description}`);
  ctx.flash('success', 'Line added.');
  return ctx.redirect(`/staff/purchase-orders/${id}`);
}

function purchaseOrderStatus(ctx) {
  const db = ctx.db;
  const id = Number(ctx.params.id);
  const status = String((ctx.body && ctx.body.status) || '');
  const order = db.prepare('SELECT * FROM PurchaseOrder WHERE PurchaseOrderID = ?').get(id);
  if (!order) return ctx.notFound();
  if (!ORDER_STATUSES.includes(status)) {
    ctx.flash('error', 'Unknown order status.');
    return ctx.redirect(`/staff/purchase-orders/${id}`);
  }
  db.prepare('UPDATE PurchaseOrder SET Status = ? WHERE PurchaseOrderID = ?').run(status, id);
  logUserActivity(db, ctx.user, 'Purchase order status', `PO-${String(id).padStart(4, '0')} marked ${status}`);
  ctx.flash('success', `Order marked ${status.toLowerCase()}.`);
  return ctx.redirect(`/staff/purchase-orders/${id}`);
}

/* ---------------------------------------------------------------------------
 * Inventory: Excel-friendly export and import (CSV)
 * ------------------------------------------------------------------------- */

const CSV_COLUMNS = ['Brand', 'Model', 'Year', 'Color', 'Price', 'Branch', 'Status'];

function csvCell(value) {
  const text = String(value === null || value === undefined ? '' : value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function inventoryExport(ctx) {
  const db = ctx.db;
  /* 188: the stock file is an export like any other. */
  if (!exportPolicy.mayExport(db, ctx.user)) return ctx.forbidden();
  const cars = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Color, c.Price, c.Status, b.Name AS BranchName
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID ORDER BY c.CarID`,
    )
    .all();
  const lines = ['CarID,StockNumber,' + CSV_COLUMNS.join(',')];
  for (const car of cars) {
    lines.push(
      [
        car.CarID,
        `AH-${String(car.CarID).padStart(4, '0')}`,
        car.Brand,
        car.Model,
        car.Year,
        car.Color,
        car.Price,
        car.BranchName,
        car.Status,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  // The BOM makes Excel open the file as UTF-8, so Arabic text survives.
  const body = Buffer.from('\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
  logUserActivity(db, ctx.user, 'Inventory exported', `${cars.length} cars to CSV`);
  exportPolicy.record(db, ctx.user, { reportKey: 'inventory', reportName: 'Inventory', format: 'csv', rows: cars.length });
  return {
    kind: 'binary',
    status: 200,
    body,
    contentType: 'text/csv; charset=utf-8',
    headers: { 'Content-Disposition': `attachment; filename="autohub-inventory-${todayString()}.csv"` },
  };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const input = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ''));
}

function inventoryImport(ctx) {
  const db = ctx.db;
  const file = (ctx.files || []).find((item) => item.field === 'file') || (ctx.files || [])[0];
  if (!file || !file.data || !file.data.length) {
    ctx.flash('error', 'Choose a CSV file exported from Excel first.');
    return ctx.redirect('/staff/inventory');
  }
  const rows = parseCsv(file.data.toString('utf8'));
  if (rows.length < 2) {
    ctx.flash('error', 'That file has a header row but no cars in it.');
    return ctx.redirect('/staff/inventory');
  }
  const header = rows[0].map((cell) => String(cell).trim().toLowerCase());
  const column = (name) => header.indexOf(name.toLowerCase());
  const required = ['brand', 'model', 'year', 'color', 'price', 'branch'];
  const missing = required.filter((name) => column(name) === -1);
  if (missing.length) {
    ctx.flash('error', `The file is missing these columns: ${missing.join(', ')}. Use the export as a template.`);
    return ctx.redirect('/staff/inventory');
  }

  const branchRows = branches(db);
  const findBranch = (name) => {
    const wanted = String(name || '').trim().toLowerCase();
    return branchRows.find((branch) => branch.Name.toLowerCase() === wanted) || branchRows.find((branch) => branch.Name.toLowerCase().includes(wanted));
  };

  const insert = db.prepare('INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES (?, ?, ?, ?, ?, ?, ?)');
  let added = 0;
  const problems = [];
  rows.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const brand = String(cells[column('brand')] || '').trim();
    const model = String(cells[column('model')] || '').trim();
    const year = Number(String(cells[column('year')] || '').trim());
    const color = String(cells[column('color')] || '').trim();
    const price = Number(String(cells[column('price')] || '').replace(/[^0-9.]/g, ''));
    const branch = findBranch(cells[column('branch')]);
    if (!brand || !model) return problems.push(`line ${line}: brand and model are required`);
    if (!Number.isInteger(year) || year < 1950 || year > 2100) return problems.push(`line ${line}: year ${cells[column('year')]} is not valid`);
    if (!Number.isFinite(price) || price <= 0) return problems.push(`line ${line}: price ${cells[column('price')]} is not valid`);
    if (!branch) return problems.push(`line ${line}: branch "${cells[column('branch')]}" not found`);
    insert.run(brand, model, year, color || 'Not specified', price, 'Available', branch.BranchID);
    added += 1;
  });

  logUserActivity(db, ctx.user, 'Inventory imported', `${added} cars added from ${file.filename || 'a CSV file'}`);
  if (added) ctx.flash('success', `${added} car${added === 1 ? '' : 's'} imported.`);
  if (problems.length) ctx.flash('error', `Skipped ${problems.length} line${problems.length === 1 ? '' : 's'}: ${problems.slice(0, 4).join('; ')}${problems.length > 4 ? '; ...' : ''}`);
  return ctx.redirect('/staff/inventory');
}

/* ---------------------------------------------------------------------------
 * Price change history
 * ------------------------------------------------------------------------- */

function priceHistoryPage(ctx) {
  const db = ctx.db;
  const carId = Number(ctx.params.id);
  const car = db
    .prepare('SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?')
    .get(carId);
  if (!car) return ctx.notFound();
  const rows = db
    .prepare(
      `SELECT ph.*, e.Name AS ChangedByName FROM CarPriceHistory ph
       LEFT JOIN Employee e ON e.EmployeeID = ph.ChangedBy
       WHERE ph.CarID = ? ORDER BY ph.ChangedAt DESC`,
    )
    .all(carId);

  const table = rows.length
    ? rows
        .map(
          (row) => `<tr>
        <td>${fmtDate(row.ChangedAt)}</td>
        <td class="num">${money(row.OldPrice)}</td>
        <td class="num">${money(row.NewPrice)}</td>
        <td class="num ${Number(row.NewPrice) >= Number(row.OldPrice) ? 'up' : 'down'}">${Number(row.NewPrice) >= Number(row.OldPrice) ? '+' : ''}${money(Number(row.NewPrice) - Number(row.OldPrice))}</td>
        <td>${h(row.Reason || '-')}</td>
        <td>${h(row.ChangedByName || 'System')}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="6" class="muted">This car has not changed price since it was added.</td></tr>';

  const body = `
  <div class="card">
    <div class="card-head"><h2>Every price change</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>When</th><th class="num">Old price</th><th class="num">New price</th><th class="num">Change</th><th>Reason</th><th>By</th></tr></thead>
        <tbody>${table}</tbody>
      </table>
    </div>
    <p class="muted small">A change is recorded automatically whenever the price is edited on the car form.</p>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Price history',
      subtitle: `${car.Brand} ${car.Model} ${car.Year} - stock AH-${String(car.CarID).padStart(4, '0')} - current price ${money(car.Price)}`,
      body,
      active: '/staff/cars',
      actions: `<a class="btn btn-ghost" href="/staff/cars/${car.CarID}/edit">Edit the car</a><a class="btn btn-ghost" href="/staff/cars">All cars</a>`,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * Insurance and licence tracking
 * ------------------------------------------------------------------------- */

function compliancePage(ctx) {
  const db = ctx.db;
  const branchId = scopeBranch(ctx);
  const cars = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Year, c.Price, c.Status, b.Name AS BranchName,
              cc.InsuranceProvider, cc.PolicyNumber, cc.InsuranceExpiry, cc.LicenceExpiry
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN CarCompliance cc ON cc.CarID = c.CarID
       ${branchId ? 'WHERE c.BranchID = ?' : ''}
       ORDER BY c.CarID`,
    )
    .all(...(branchId ? [branchId] : []));

  const editId = Number(ctx.query.car || 0);
  const editing = cars.find((car) => car.CarID === editId) || null;

  const rows = cars
    .map((car) => {
      const insuranceDays = daysUntil(car.InsuranceExpiry);
      const licenceDays = daysUntil(car.LicenceExpiry);
      const attention = (insuranceDays !== null && insuranceDays <= 30) || (licenceDays !== null && licenceDays <= 30);
      return `<tr${attention ? ' class="row-attention"' : ''}>
        <td><strong>${h(car.Brand)} ${h(car.Model)}</strong><div class="muted small">AH-${String(car.CarID).padStart(4, '0')} &middot; ${h(car.BranchName)}</div></td>
        <td>${h(car.InsuranceProvider || '-')}<div class="muted small">${h(car.PolicyNumber || '')}</div></td>
        <td>${car.InsuranceExpiry ? fmtDate(car.InsuranceExpiry) : '-'}<div>${expiryPill(car.InsuranceExpiry)}</div></td>
        <td>${car.LicenceExpiry ? fmtDate(car.LicenceExpiry) : '-'}<div>${expiryPill(car.LicenceExpiry)}</div></td>
        <td class="row-actions"><a class="btn btn-ghost btn-sm" href="/staff/compliance?car=${car.CarID}">Edit</a></td>
      </tr>`;
    })
    .join('');

  const expired = cars.filter((car) => {
    const a = daysUntil(car.InsuranceExpiry);
    const b = daysUntil(car.LicenceExpiry);
    return (a !== null && a < 0) || (b !== null && b < 0);
  }).length;
  const soon = cars.filter((car) => {
    const a = daysUntil(car.InsuranceExpiry);
    const b = daysUntil(car.LicenceExpiry);
    return (a !== null && a >= 0 && a <= 30) || (b !== null && b >= 0 && b <= 30);
  }).length;

  const form = editing
    ? `<section class="card">
    <div class="card-head"><h2>Insurance and licence for ${h(editing.Brand)} ${h(editing.Model)}</h2></div>
    <form method="post" action="/staff/compliance/${editing.CarID}" class="form-grid">
      ${csrfField(ctx)}
      ${ui.textField({ label: 'Insurance provider', name: 'provider', value: editing.InsuranceProvider || '' })}
      ${ui.textField({ label: 'Policy number', name: 'policy', value: editing.PolicyNumber || '' })}
      ${ui.textField({ label: 'Insurance expiry', name: 'insuranceExpiry', value: editing.InsuranceExpiry || '', type: 'date', attrs: 'data-when' })}
      ${ui.textField({ label: 'Licence expiry', name: 'licenceExpiry', value: editing.LicenceExpiry || '', type: 'date', attrs: 'data-when' })}
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">Save dates</button>
        <a class="btn btn-ghost" href="/staff/compliance">Cancel</a>
      </div>
    </form>
  </section>`
    : '<p class="muted small">Choose a car to update its insurance and licence dates.</p>';

  const body = `
  <div class="stat-row">
    <div class="stat"><span class="stat-label">Cars tracked</span><strong>${cars.length}</strong></div>
    <div class="stat"><span class="stat-label">Expired</span><strong>${expired}</strong></div>
    <div class="stat"><span class="stat-label">Expiring in 30 days</span><strong>${soon}</strong></div>
  </div>
  <div class="card">
    <div class="card-head"><h2>Insurance and licence</h2></div>
    <p class="muted small">A car whose insurance or licence has expired should not be sold or test driven until it is renewed.</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Car</th><th>Provider</th><th>Insurance expiry</th><th>Licence expiry</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
  ${form}`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Insurance and licences', subtitle: 'Paperwork per car', body, active: '/staff/compliance' }));
}

function complianceUpdate(ctx) {
  const db = ctx.db;
  const carId = Number(ctx.params.id);
  const car = db.prepare('SELECT * FROM Car WHERE CarID = ?').get(carId);
  if (!car) return ctx.notFound();
  const form = new Form(ctx.body);
  const provider = form.text('provider', 'Insurance provider', { required: false, max: 120 });
  const policy = form.text('policy', 'Policy number', { required: false, max: 60 });
  const insuranceExpiry = form.text('insuranceExpiry', 'Insurance expiry', { required: false, max: 10 });
  const licenceExpiry = form.text('licenceExpiry', 'Licence expiry', { required: false, max: 10 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect(`/staff/compliance?car=${carId}`);
  }
  db.prepare(
    `INSERT INTO CarCompliance (CarID, InsuranceProvider, PolicyNumber, InsuranceExpiry, LicenceExpiry)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(CarID) DO UPDATE SET InsuranceProvider = excluded.InsuranceProvider,
       PolicyNumber = excluded.PolicyNumber, InsuranceExpiry = excluded.InsuranceExpiry,
       LicenceExpiry = excluded.LicenceExpiry`,
  ).run(carId, provider, policy, insuranceExpiry || null, licenceExpiry || null);
  logUserActivity(db, ctx.user, 'Compliance updated', `Car #${carId}: insurance ${insuranceExpiry || '-'}, licence ${licenceExpiry || '-'}`);
  ctx.flash('success', 'Dates saved.');
  return ctx.redirect('/staff/compliance');
}

/* ---------------------------------------------------------------------------
 * Cancellation reasons
 * ------------------------------------------------------------------------- */

function cancellationsPage(ctx) {
  const db = ctx.db;
  const sales = db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, c.Year, cu.Name AS CustomerName, e.Name AS EmployeeName
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID
       JOIN Employee e ON e.EmployeeID = s.EmployeeID
       ORDER BY s.SaleDate DESC`,
    )
    .all();
  const cancelled = db
    .prepare(
      `SELECT sc.*, c.Brand, c.Model, c.Year, cu.Name AS CustomerName, e.Name AS CancelledByName
       FROM SaleCancellation sc JOIN Car c ON c.CarID = sc.CarID
       LEFT JOIN Customer cu ON cu.CustomerID = sc.CustomerID
       LEFT JOIN Employee e ON e.EmployeeID = sc.CancelledBy
       ORDER BY sc.CancelledAt DESC`,
    )
    .all();

  const counts = new Map();
  for (const row of cancelled) counts.set(row.Reason, (counts.get(row.Reason) || 0) + 1);
  const reasonRows = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(
      (entry) =>
        `<tr><td>${h(entry[0])}</td><td class="num">${entry[1]}</td><td><div class="bar"><span style="width:${Math.round((entry[1] / cancelled.length) * 100)}%"></span></div></td></tr>`,
    )
    .join('');

  const byStaff = new Map();
  for (const row of cancelled) {
    const who = row.CancelledByName || 'Unknown';
    byStaff.set(who, (byStaff.get(who) || 0) + 1);
  }
  const staffRows = [...byStaff.entries()]
    .sort((a, b) => b[1] - a[1])
    .map((entry) => `<tr><td>${h(entry[0])}</td><td class="num">${entry[1]}</td></tr>`)
    .join('');

  const cancelledRows = cancelled.length
    ? cancelled
        .map(
          (row) => `<tr>
        <td>${fmtDate(row.CancelledAt)}</td>
        <td>${h(row.Brand)} ${h(row.Model)} ${row.Year}</td>
        <td>${h(row.CustomerName || '-')}</td>
        <td class="num">${money(row.Amount)}</td>
        <td>${h(row.Reason)}</td>
        <td>${h(row.CancelledByName || '-')}</td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="6" class="muted">No sale has been cancelled.</td></tr>';

  const saleOptions = [{ value: '', label: 'Choose a sale...' }].concat(sales.map((sale) => ({
    value: sale.SaleID,
    label: `${sale.Brand} ${sale.Model} ${sale.Year} - ${sale.CustomerName} - ${money(sale.Amount)}`,
  })));
  const reasonOptions = [{ value: '', label: 'Choose a reason...' }].concat(CANCEL_REASONS.map((reason) => ({ value: reason, label: reason })));

  const body = `
  <div class="card">
    <div class="card-head"><h2>Why sales are cancelled</h2></div>
    ${cancelled.length
      ? `<div class="table-wrap"><table class="data"><thead><tr><th>Reason</th><th class="num">Count</th><th>Share</th></tr></thead><tbody>${reasonRows}</tbody></table></div>`
      : '<p class="muted small">Nothing cancelled yet, so there is nothing to count.</p>'}
  </div>

  <div class="card">
    <div class="card-head"><h2>Voids per staff member</h2></div>
    ${cancelled.length
      ? `<div class="table-wrap"><table class="data"><thead><tr><th>Staff member</th><th class="num">Voids</th></tr></thead><tbody>${staffRows}</tbody></table></div>`
      : '<p class="muted small">Nobody has voided a sale yet.</p>'}
  </div>

  <section class="card">
    <div class="card-head"><h2>Cancel a sale</h2></div>
    <p class="muted small">The sale is voided, not deleted: it stays on the books marked as voided, the car goes back to available, and the reason is kept with it for the manager.</p>
    <form method="post" action="/staff/cancellations" class="form-grid">
      ${csrfField(ctx)}
      ${ui.selectField({ label: 'Sale', name: 'saleId', value: '', options: saleOptions })}
      ${ui.selectField({ label: 'Reason', name: 'reason', value: '', options: reasonOptions })}
      ${ui.textField({ label: 'Note (optional)', name: 'note', value: '' })}
      <div class="form-actions"><button class="btn btn-danger" type="submit" ${sales.length ? '' : 'disabled'}>Cancel the sale</button></div>
    </form>
  </section>

  <div class="card">
    <div class="card-head"><h2>Cancelled sales</h2></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>When</th><th>Car</th><th>Customer</th><th class="num">Amount</th><th>Reason</th><th>By</th></tr></thead>
        <tbody>${cancelledRows}</tbody>
      </table>
    </div>
  </div>`;

  return ctx.html(ui.staffLayout(ctx, { title: 'Cancellations', subtitle: 'Cancelled sales and why', body, active: '/staff/cancellations' }));
}

function cancellationCreate(ctx) {
  const db = ctx.db;
  /* 34: cancelling a sale takes the row away and puts the car back on the
     market. A sales account can do the paperwork; only an admin can undo a
     sale, so a mistaken click cannot rewrite someone's numbers. */
  if (!ctx.user || ctx.user.role !== 'admin') {
    ctx.flash('error', 'Only an admin can cancel a sale.');
    return ctx.redirect('/staff/cancellations');
  }
  const form = new Form(ctx.body);
  const saleId = form.int('saleId', 'Sale', { min: 1 });
  const reason = form.text('reason', 'Reason', { max: 60 });
  const note = form.text('note', 'Note', { required: false, max: 300 });
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors).join(' '));
    return ctx.redirect('/staff/cancellations');
  }
  // 155: the sale is read from Sale, not LiveSale - a voided sale is exactly
  // what this action must not touch twice.
  const sale = db.prepare('SELECT * FROM Sale WHERE SaleID = ?').get(saleId);
  if (!sale) {
    ctx.flash('error', 'That sale no longer exists.');
    return ctx.redirect('/staff/cancellations');
  }
  if (sale.VoidedAt) {
    ctx.flash('error', 'That sale is already voided.');
    return ctx.redirect('/staff/cancellations');
  }
  const when = nowString();
  db.prepare(
    'INSERT INTO SaleCancellation (CarID, CustomerID, EmployeeID, SaleDate, Amount, Reason, Note, CancelledBy, CancelledAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(sale.CarID, sale.CustomerID, sale.EmployeeID, String(sale.SaleDate).slice(0, 10), sale.Amount, reason, note, ctx.user.id, when);
  db.prepare('UPDATE Sale SET VoidedAt = ?, VoidedBy = ?, VoidReason = ?, VoidNote = ? WHERE SaleID = ?').run(
    when,
    ctx.user.id,
    reason,
    note || null,
    saleId,
  );
  refreshCarStatus(db, sale.CarID);
  logUserActivity(db, ctx.user, 'Sale voided', `Sale #${saleId} on car #${sale.CarID}: ${reason}`);
  ctx.flash('success', 'Sale voided and the car is available again.');
  return ctx.redirect('/staff/cancellations');
}

/* ---------------------------------------------------------------------------
 * Backups
 * ------------------------------------------------------------------------- */

function backupsPage(ctx) {
  const list = backups.listBackups();
  const rows = list.length
    ? list
        .map(
          (backup) => `<tr>
        <td><strong>${h(backup.fileName)}</strong></td>
        <td>${h(backup.kind)}</td>
        <td>${fmtDate(backup.modified)} ${String(backup.modified).slice(11, 16)}</td>
        <td class="num">${(backup.size / 1024).toFixed(0)} KB</td>
        <td class="row-actions"><a class="btn btn-ghost btn-sm" href="/admin/backups/${encodeURIComponent(backup.fileName)}">Download</a></td>
      </tr>`,
        )
        .join('')
    : '<tr><td colspan="5" class="muted">No backup yet. Take the first one above.</td></tr>';

  const body = `
  <p class="muted small">A copy of the database you can download and keep. A scheduled backup runs automatically every 24 hours while the app is running.</p>
  <div class="card">
    <div class="card-head"><h2>Put a backup file back</h2></div>
    <p class="muted small">Choose an Auto Hub database file. Nothing is replaced until you have seen what the file holds and said yes, and the database as it is now is backed up first.</p>
    <form method="post" action="/admin/backups/restore" enctype="multipart/form-data" class="form-row">
      ${csrfField(ctx)}
      <input class="input" type="file" name="backupfile" accept=".db,application/vnd.sqlite3,application/octet-stream" aria-label="Backup file to restore">
      <button class="btn btn-primary" type="submit">Look inside the file</button>
    </form>
  </div>
  <div class="card">
    <div class="card-head"><h2>Stored backups</h2></div>
    <p class="muted small">Kept in data/backups, newest first, and the oldest are deleted once there are more than ${backups.MAX_BACKUPS}.</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>File</th><th>Kind</th><th>Taken</th><th class="num">Size</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Backups',
      subtitle: 'Database copies',
      body,
      active: '/admin/backups',
      actions: `<form method="post" action="/admin/backups" class="inline">${csrfField(ctx)}<button class="btn btn-primary" type="submit">Back up now</button></form>`,
    }),
  );
}

/**
 * 486: a backup file uploaded from the console, looked at before it is used.
 *
 * The file is saved next to the other backups under a name this app chose, never
 * the one the browser sent, so an upload cannot name its own path. What it holds
 * is read and put beside what the database holds now; the swap is a second step
 * the person has to ask for.
 */
function backupRestoreUpload(ctx) {
  const file = (ctx.files || []).find((entry) => entry.field === 'backupfile');
  if (!file || !file.data || !file.data.length) {
    ctx.flash('error', 'Choose a backup file first.');
    return ctx.redirect('/admin/backups');
  }
  if (!backups.looksLikeSqlite(file.data)) {
    ctx.flash('error', 'That file is not a SQLite database, so it cannot be a backup of this showroom.');
    return ctx.redirect('/admin/backups');
  }
  const saved = backups.saveUpload(file.data);
  const inside = backups.inspectCandidate(saved.path);
  if (!inside.ok) {
    try {
      require('node:fs').rmSync(saved.path);
    } catch (err) {
      // A file we cannot delete is not worth a second error message.
    }
    ctx.flash('error', inside.reason);
    return ctx.redirect('/admin/backups');
  }
  ctx.session.restoreFile = saved.fileName;

  const live = (table) => {
    try {
      return Number(ctx.db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n);
    } catch (err) {
      return 0;
    }
  };
  /* The rows are named in the reader's language; the table itself is a
     database table, so the English name is what the query counts. */
  const TABLE_NAMES = { Car: 'Cars', Customer: 'Customers', Sale: 'Sales', Employee: 'Employees', Maintenance: 'Service jobs' };
  const rows = ['Car', 'Customer', 'Sale', 'Employee', 'Maintenance']
    .map((table) => {
      const before = live(table);
      const after = inside.counts[table];
      const word = after > before ? 'more' : after < before ? 'fewer' : 'the same';
      return `<tr><td>${h(TABLE_NAMES[table])}</td><td class="num">${before.toLocaleString('en-US')}</td><td class="num">${after.toLocaleString('en-US')}</td><td>${h(word)}</td></tr>`;
    })
    .join('');

  const body = `
  <section class="card">
    <div class="card-head"><h2>What this file holds</h2></div>
    <p class="muted small">Nothing has been replaced yet. ${h(saved.fileName)} was uploaded and read; the database is still the one you are using.</p>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Table</th><th class="num">In the database now</th><th class="num">In the file</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="muted small">${inside.tables} tables in the file, ${inside.schemaVersion} migrations recorded${inside.newestSale ? `, newest sale ${h(fmtDate(inside.newestSale))}` : ''}.</p>
    <form method="post" action="/admin/backups/restore/confirm">
      ${csrfField(ctx)}
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">Replace the database with this file</button>
        <a class="btn btn-ghost" href="/admin/backups">Cancel</a>
      </div>
    </form>
    <p class="muted small">A backup of the database as it is now is written first, so this can itself be undone.</p>
  </section>`;
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Backups',
      subtitle: 'Put a backup file back',
      body,
      active: '/admin/backups',
    }),
  );
}

/** 486: the second step. A safety backup, then the tables are copied in. */
function backupRestoreConfirm(ctx) {
  const fileName = ctx.session && ctx.session.restoreFile;
  const filePath = fileName ? backups.uploadPath(fileName) : null;
  if (!filePath) {
    ctx.flash('error', 'That uploaded file is no longer here. Upload it again.');
    return ctx.redirect('/admin/backups');
  }
  const inside = backups.inspectCandidate(filePath);
  if (!inside.ok) {
    ctx.flash('error', inside.reason);
    return ctx.redirect('/admin/backups');
  }

  let safety;
  try {
    safety = backups.createBackup(ctx.db, 'manual');
  } catch (err) {
    ctx.flash('error', `The database was not replaced: the safety backup failed (${err.message}).`);
    return ctx.redirect('/admin/backups');
  }

  let copied;
  try {
    copied = backups.replaceFrom(ctx.db, filePath);
  } catch (err) {
    ctx.flash('error', `The database was not replaced: ${err.message}. The safety backup ${safety.fileName} is still there.`);
    return ctx.redirect('/admin/backups');
  }
  ctx.session.restoreFile = null;
  try {
    require('node:fs').rmSync(filePath);
  } catch (err) {
    // The restore worked; a leftover upload is not a failure.
  }
  logUserActivity(ctx.db, ctx.user, 'Database restored from a file', `${fileName}, ${copied.length} tables; the database before it was saved as ${safety.fileName}`);
  ctx.flash('success', `Database restored from ${fileName}. The database as it was is saved as ${safety.fileName}.`);
  return ctx.redirect('/admin/backups');
}

/**
 * 491: what the browser is told on every page, checked rather than claimed.
 *
 * The list is the same array the request handler sends, so this page cannot show
 * a header the app does not set. The headers that are missing are listed with the
 * reason, because a check page that only shows what passes is a page nobody can
 * use.
 */
function securityPage(ctx) {
  const { SENT, NOT_SENT } = require('../security-headers');
  const sentRows = SENT.map(
    ([name, value, why]) => `<tr>
        <td><code>${h(name)}</code></td>
        <td><code>${h(value)}</code></td>
        <td>${h(why)}</td>
      </tr>`,
  ).join('');
  const missingRows = NOT_SENT.map(
    ([name, why]) => `<tr>
        <td><code>${h(name)}</code></td>
        <td>${h(why)}</td>
      </tr>`,
  ).join('');

  const body = `
  <section class="card">
    <div class="card-head"><h2>Headers sent on every page</h2></div>
    <p class="muted">The request handler reads this list and sends it, and a test reads a real page back and fails if any of these is missing or different.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Header</th><th>Value</th><th>What it stops</th></tr></thead>
      <tbody>${sentRows}</tbody>
    </table></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>Headers this app does not send</h2></div>
    <p class="muted">Each with the reason it is missing, so the gap is written down instead of found later.</p>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Header</th><th>Why it is not there</th></tr></thead>
      <tbody>${missingRows}</tbody>
    </table></div>
  </section>

  <section class="card">
    <div class="card-head"><h2>Two-factor sign-in</h2></div>
    <p class="muted">Not built. The switch below is off and does nothing: it is here so the gap is visible to whoever picks this up, not hidden behind a promise.</p>
    <form class="stack">
      <label class="field"><span>Ask for a code after the password</span>
        <input class="input" type="text" value="Off - not built yet" disabled>
      </label>
      <p class="muted small">What it would take: a secret per person stored with the account, a code checked on every sign-in, and a way to lose the phone without losing the account. It is also off on purpose here: the demo signs people in with one press, and a second factor in front of a one-press login would be a lock on a door with no wall.</p>
    </form>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Security',
      subtitle: 'What the browser is told, and what is missing',
      body,
      active: '/admin/security',
      actions: ui.printButton(),
    }),
  );
}

/**
 * 498: the app's own health, on a page rather than in a JSON body.
 *
 * The JSON answer at /health is for a monitor. This is the same reading for a
 * person: whether the database can be read and how long it took, how long the
 * process has been up, what is in the tables, and when the last backup was taken.
 */
function statusPage(ctx) {
  const db = ctx.db;
  const startedAt = process.hrtime.bigint();
  let database = { ok: true };
  try {
    db.prepare('SELECT 1 AS one').get();
    database = { ok: true, ms: Number(process.hrtime.bigint() - startedAt) / 1e6 };
  } catch (err) {
    database = { ok: false };
  }
  const count = (sql) => {
    try {
      return Number(db.prepare(sql).get().n).toLocaleString('en-US');
    } catch (err) {
      return '-';
    }
  };
  const last = backups.listBackups()[0];
  const uptime = Math.round(process.uptime());
  const hours = Math.floor(uptime / 3600);
  const minutes = Math.floor((uptime % 3600) / 60);

  const body = `
  <section class="card">
    <div class="card-head"><h2>The app right now</h2></div>
    <div class="table-wrap"><table class="data">
      <tbody>
        <tr><td>Database</td><td>${database.ok ? `Readable, in ${database.ms < 0.1 ? 'under 0.1' : database.ms.toFixed(1)} ms` : 'Could not be read'}</td></tr>
        <tr><td>Up for</td><td>${hours} hours, ${minutes} minutes</td></tr>
        <tr><td>Node</td><td>${h(process.version)}</td></tr>
        <tr><td>Memory in use</td><td>${Math.round(process.memoryUsage().rss / 1048576)} MB</td></tr>
        <tr><td>Last backup</td><td>${last ? `${h(last.fileName)} - ${h(fmtDate(last.modified))}` : 'No backup taken yet'}</td></tr>
      </tbody>
    </table></div>
    <p class="muted small"><span>A monitor reads the same thing as JSON at</span> <code>/health</code><span>, which answers 503 when the database cannot be read.</span></p>
  </section>

  <section class="card">
    <div class="card-head"><h2>What is in the tables</h2></div>
    <div class="table-wrap"><table class="data">
      <tbody>
        <tr><td>Cars on the floor</td><td class="num">${count("SELECT COUNT(*) AS n FROM Car WHERE DeletedAt IS NULL")}</td></tr>
        <tr><td>Sales recorded</td><td class="num">${count('SELECT COUNT(*) AS n FROM LiveSale')}</td></tr>
        <tr><td>Customers</td><td class="num">${count('SELECT COUNT(*) AS n FROM Customer')}</td></tr>
        <tr><td>Employees</td><td class="num">${count('SELECT COUNT(*) AS n FROM Employee')}</td></tr>
        <tr><td>Activity entries</td><td class="num">${count('SELECT COUNT(*) AS n FROM ActivityLog')}</td></tr>
      </tbody>
    </table></div>
  </section>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Status',
      subtitle: "The app's own health, read from the app",
      body,
      active: '/admin/status',
      actions: ui.printButton(),
    }),
  );
}

function backupCreate(ctx) {
  try {
    const backup = backups.createBackup(ctx.db, 'manual');
    logUserActivity(ctx.db, ctx.user, 'Backup taken', backup.fileName);
    ctx.flash('success', `Backup written: ${backup.fileName}`);
  } catch (err) {
    ctx.flash('error', `The backup failed: ${err.message}`);
  }
  return ctx.redirect('/admin/backups');
}

function backupDownload(ctx) {
  const filePath = backups.backupPath(ctx.params.fileName);
  if (!filePath) return ctx.notFound();
  return {
    kind: 'binary',
    status: 200,
    body: fs.readFileSync(filePath),
    contentType: 'application/octet-stream',
    headers: { 'Content-Disposition': `attachment; filename="${ctx.params.fileName}"` },
  };
}

/* ---------------------------------------------------------------------------
 * Registration
 * ------------------------------------------------------------------------- */

module.exports = function registerOperations(app) {
  app.get('/staff/suppliers', requireStaff((ctx) => suppliersPage(ctx)));
  app.post('/staff/suppliers', requireStaff(supplierCreate));
  app.post('/staff/suppliers/:id/delete', requireStaff(supplierDelete));

  app.get('/staff/purchase-orders', requireStaff((ctx) => purchaseOrdersPage(ctx)));
  app.post('/staff/purchase-orders', requireStaff(purchaseOrderCreate));
  app.get('/staff/purchase-orders/:id', requireStaff(purchaseOrderPage));
  app.post('/staff/purchase-orders/:id/items', requireStaff(purchaseOrderAddItem));
  app.post('/staff/purchase-orders/:id/status', requireStaff(purchaseOrderStatus));

  app.get('/staff/inventory/export.csv', requireStaff(inventoryExport));
  app.post('/staff/inventory/import', requireStaff(inventoryImport));

  app.get('/staff/cars/:id/price-history', requireStaff(priceHistoryPage));

  app.get('/staff/compliance', requireStaff(compliancePage));
  app.post('/staff/compliance/:id', requireStaff(complianceUpdate));

  app.get('/staff/cancellations', requireStaff(cancellationsPage));
  app.post('/staff/cancellations', requireStaff(cancellationCreate));

  app.get('/admin/security', requireAdmin(securityPage));
  app.get('/admin/status', requireAdmin(statusPage));
  app.get('/admin/backups', requireAdmin(backupsPage));
  app.post('/admin/backups', requireAdmin(backupCreate));
  app.get('/admin/backups/:fileName', requireAdmin(backupDownload));
  app.post('/admin/backups/restore', requireAdmin(backupRestoreUpload));
  app.post('/admin/backups/restore/confirm', requireAdmin(backupRestoreConfirm));
};
