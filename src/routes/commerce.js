'use strict';
/**
 * Money, exports, the owner's dashboard and the plug-in points.
 *
 * What is real here:
 *   - a deposit paid by InstaPay or a mobile wallet: the customer sees the
 *     receiving number, transfers with their own app, and uploads the receipt;
 *     a member of staff checks it and marks the deposit confirmed
 *   - Excel and PDF exports of every report
 *   - the owner's dashboard: revenue, profit per car, dead stock, turnover,
 *     low-stock warnings
 *   - the settings the shop owner edits without touching code
 *
 * What is a plug-in point, and says so on screen:
 *   - WhatsApp Business messages: written into the outbox, marked "Not
 *     connected" until a Meta business account exists
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const exportPolicy = require('../exports');
const { Form } = require('../validate');
const ui = require('../ui');
const documents = require('../documents');
const { h, money, fmtDate, fmtDateTime, csrfField, statusPill, emptyState, textField, selectField } = ui;
const { translateText } = require('../i18n');
const reports = require('../reports');
const time = require('../time');
const { requireStaff, requireAdmin } = require('../auth');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads', 'receipts');
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };
const DEPOSIT_RATE = 0.05;
const DEPOSIT_MIN = 5000;

function pad(value) {
  return String(value).padStart(2, '0');
}

function nowString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isStaff(ctx) {
  return Boolean(ctx.user && (ctx.user.role === 'admin' || ctx.user.role === 'employee' || ctx.user.role === 'manager'));
}

function isAdmin(ctx) {
  return Boolean(ctx.user && ctx.user.role === 'admin');
}

/* ---------------------------------------------------------------------------
 * Settings - the values the owner edits
 * ------------------------------------------------------------------------- */

const SETTING_LABELS = {
  'site.name': 'Showroom name',
  'site.publicUrl': 'Website address',
  'payment.enabled': 'Accept deposit transfers (1 = on, 0 = off)',
  'payment.handle': 'InstaPay address / wallet number that receives deposits',
  'payment.bankName': 'Bank name shown with the transfer instructions',
  'whatsapp.connected': 'WhatsApp Business connected (1 = yes, 0 = no)',
  'whatsapp.businessNumber': 'WhatsApp Business number',
  'app.version': 'Version shown in the footer',
  // 165: what counts as a discount that needs a manager, and what happens to a
  // sale that goes over it.
  'discount.approvalLimit': 'Discount over this amount needs a manager (EGP, empty = no limit)',
  'discount.overLimit': 'A discount over the limit: approval (waits for a manager) or refuse (blocked)',
  // 188: who may download a report, as a comma list of roles.
  'reports.exportRoles': 'Who may export a report (comma list: admin, employee, manager)',
};

function getSetting(db, key, fallback = '') {
  const row = db.prepare('SELECT Value FROM Setting WHERE Key = ?').get(key);
  return row ? row.Value : fallback;
}

function setSetting(db, key, value) {
  db.prepare(
    `INSERT INTO Setting (Key, Value, UpdatedAt) VALUES (?, ?, ?)
     ON CONFLICT (Key) DO UPDATE SET Value = excluded.Value, UpdatedAt = excluded.UpdatedAt`,
  ).run(key, String(value), nowString());
}

/** Record a message that would go out on WhatsApp, with its real status. */
function queueMessage(db, { toPhone, template, body, relatedType = null, relatedId = null, note = '' }) {
  const connected = getSetting(db, 'whatsapp.connected', '0') === '1';
  const status = connected ? 'Queued' : 'Not connected';
  const result = db
    .prepare(
      'INSERT INTO Outbox (Channel, ToPhone, Template, Body, RelatedType, RelatedID, Status, CreatedAt, Note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('WhatsApp', toPhone, template, body, relatedType, relatedId, status, nowString(), note || (connected ? 'Waiting for the connector to send.' : 'No WhatsApp Business account connected yet.'));
  return { id: Number(result.lastInsertRowid), status };
}

/* ---------------------------------------------------------------------------
 * Deposit transfer (InstaPay / mobile wallet)
 * ------------------------------------------------------------------------- */

/**
 * 21: what a customer has already paid towards one car, and what is left.
 * Only a confirmed transfer counts; a receipt still waiting to be checked is
 * shown to the customer but not subtracted from the balance.
 */
function depositSummary(db, customerId, carId) {
  const car = db.prepare('SELECT Price FROM Car WHERE CarID = ?').get(carId);
  if (!car) return null;
  const paid = db
    .prepare(
      `SELECT COALESCE(SUM(p.Amount), 0) AS paid FROM Payment p
       JOIN PurchaseRequest r ON r.PurchaseRequestID = p.PurchaseRequestID
       WHERE r.CarID = ? AND p.CustomerID = ? AND p.Status = 'Confirmed'`,
    )
    .get(carId, customerId).paid;
  const waiting = db
    .prepare(
      `SELECT COALESCE(SUM(p.Amount), 0) AS waiting FROM Payment p
       JOIN PurchaseRequest r ON r.PurchaseRequestID = p.PurchaseRequestID
       WHERE r.CarID = ? AND p.CustomerID = ? AND p.Status = 'Awaiting review'`,
    )
    .get(carId, customerId).waiting;
  return {
    price: Number(car.Price),
    paid: Number(paid),
    waiting: Number(waiting),
    balance: Math.max(0, Number(car.Price) - Number(paid)),
  };
}

function depositPage(ctx, { errors = {}, values = {}, carId } = {}) {
  if (!ctx.user || ctx.user.role !== 'customer') return ctx.forbidden();
  const db = ctx.db;
  const car = db
    .prepare(
      `SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?`,
    )
    .get(Number(carId || ctx.params.carId));
  if (!car) return ctx.notFound();
  const enabled = getSetting(db, 'payment.enabled', '0') === '1';
  const handle = getSetting(db, 'payment.handle', '');
  const bank = getSetting(db, 'payment.bankName', '');
  const suggested = Math.max(DEPOSIT_MIN, Math.round((car.Price * DEPOSIT_RATE) / 1000) * 1000);
  const summary = depositSummary(db, ctx.user.id, car.CarID);

  const form = enabled
    ? `<form class="card form" method="post" action="/account/deposit/${car.CarID}" enctype="multipart/form-data">
        ${csrfField(ctx)}
        <div class="deposit-handle">
          <p class="muted small">Send the deposit to</p>
          <p class="deposit-number">${h(handle || 'Not set')}</p>
          <p class="muted small">InstaPay or any mobile wallet. ${bank ? `Bank: ${h(bank)}.` : ''} Put the car number ${h(String(car.CarID))} in the transfer note.</p>
        </div>
        <div class="field-row">
          ${ui.textField({ label: 'Amount you transferred (EGP)', name: 'amount', type: 'number', value: values.amount || String(suggested), error: errors.amount, attrs: 'min="1" step="500"' })}
          ${ui.selectField({ label: 'How you sent it', name: 'method', value: values.method || 'InstaPay', options: ['InstaPay', 'Vodafone Cash', 'Etisalat Cash', 'Orange Cash', 'Bank Transfer'] })}
        </div>
        ${ui.textField({ label: 'Transfer reference', name: 'reference', value: values.reference || '', error: errors.reference, placeholder: 'The reference your bank app shows' })}
        ${ui.field({
          label: 'Receipt picture',
          hint: 'A screenshot of the transfer, up to 5 MB (PNG, JPG or WebP).',
          error: errors.receipt,
          control: '<input class="input" type="file" name="receipt" accept="image/png,image/jpeg,image/webp">',
        })}
        <p class="muted small">Nothing is charged automatically. A member of staff opens the receipt and confirms the deposit against your order.</p>
        <button class="btn btn-primary" type="submit">Send the receipt</button>
      </form>`
    : `<div class="card stack">
        <p class="empty-title">Deposit transfers are switched off</p>
        <p class="muted">The showroom has not published a receiving number yet. Call the branch to pay a deposit, or ask the office to switch transfers on in Settings.</p>
        <a class="btn btn-ghost" href="/cars/${car.CarID}">Back to the car</a>
      </div>`;

  const body = `
  <section class="page-head"><div>
    <h1>Pay a deposit</h1>
    <p class="muted">${h(car.Brand)} ${h(car.Model)} ${h(car.Year)} · ${money(car.Price)} · ${h(car.BranchName)}</p>
  </div></section>
  <section class="card deposit-summary">
    <div class="stat-row">
      <div class="stat"><span class="stat-label">ثمن العربية</span><strong>${money(summary.price)}</strong></div>
      <div class="stat"><span class="stat-label">مدفوع ومؤكد</span><strong>${money(summary.paid)}</strong>
        ${summary.waiting > 0 ? `<span class="muted small">${money(summary.waiting)}</span> <span class="muted small">لسه بيتأكد</span>` : ''}</div>
      <div class="stat"><span class="stat-label">المتبقي</span><strong>${money(summary.balance)}</strong>
        <span class="muted small">قبل التحويل ده</span></div>
    </div>
  </section>
  ${form}`;
  return ctx.html(ui.layout(ctx, { title: 'Pay a deposit', body }));
}

function saveReceipt(file) {
  if (!file || !file.data || !file.data.length) return { error: 'Attach the transfer receipt so we can check it.' };
  const ext = RECEIPT_TYPES[file.contentType];
  if (!ext) return { error: 'The receipt must be a PNG, JPG or WebP picture.' };
  if (file.data.length > MAX_RECEIPT_BYTES) return { error: 'The receipt picture is larger than 5 MB.' };
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `receipt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.data);
  return { url: `/assets/uploads/receipts/${name}` };
}

function depositSubmit(ctx) {
  if (!ctx.user || ctx.user.role !== 'customer') return ctx.forbidden();
  if (getSetting(ctx.db, 'payment.enabled', '0') !== '1') {
    ctx.flash('error', 'Deposit transfers are switched off.');
    return ctx.redirect(`/cars/${Number(ctx.params.carId)}`);
  }
  const car = ctx.db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ?').get(Number(ctx.params.carId));
  if (!car) return ctx.notFound();
  const form = new Form(ctx.body);
  const amount = form.money('amount', 'Amount', { min: 1 });
  const method = form.oneOf('method', 'Method', ['InstaPay', 'Vodafone Cash', 'Etisalat Cash', 'Orange Cash', 'Bank Transfer']);
  const reference = form.text('reference', 'Transfer reference', { max: 80 });
  const receipt = saveReceipt((ctx.files || [])[0]);
  if (receipt.error) form.fail('receipt', receipt.error);
  if (!form.valid()) return depositPage(ctx, { errors: form.errors, values: form.values, carId: car.CarID });

  const payment = ctx.db
    .prepare(
      'INSERT INTO Payment (CustomerID, Method, Amount, Reference, ReceiptPath, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(ctx.user.id, method, amount, reference, receipt.url, 'Awaiting review', nowString());
  ctx.db
    .prepare('INSERT INTO Notification (Kind, Title, Body, Link, CreatedAt) VALUES (?, ?, ?, ?, ?)')
    .run(
      'payment',
      'Deposit receipt to check',
      `${ctx.user.name} sent ${money(amount)} for the ${car.Brand} ${car.Model}.`,
      '/staff/payments',
      nowString(),
    );
  ctx.flash('success', `Receipt received for the ${car.Brand} ${car.Model}. The showroom checks it and confirms your deposit. Reference ${Number(payment.lastInsertRowid)}.`);
  return ctx.redirect('/account/requests');
}

/* ---------------------------------------------------------------------------
 * Staff: payments
 * ------------------------------------------------------------------------- */

function staffPayments(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const rows = db
    .prepare(
      `SELECT p.*, cu.Name AS CustomerName, cu.Phone AS CustomerPhone,
              c.CarID, c.Brand, c.Model, c.Price AS CarPrice
       FROM Payment p JOIN Customer cu ON cu.CustomerID = p.CustomerID
       LEFT JOIN PurchaseRequest r ON r.PurchaseRequestID = p.PurchaseRequestID
       LEFT JOIN Car c ON c.CarID = r.CarID
       ORDER BY (p.Status = 'Awaiting review') DESC, p.PaymentID DESC LIMIT 60`,
    )
    .all();
  const awaiting = rows.filter((row) => row.Status === 'Awaiting review').length;
  const table = rows.length
    ? `<div class="table-wrap"><table class="table data">
        <thead><tr><th>العميل</th><th>العربية</th><th>المبلغ</th><th>المتبقي</th><th>طريقة الدفع</th><th>المرجع</th><th>الإيصال</th><th>الحالة</th><th>إجراء</th></tr></thead>
        <tbody>${rows
          .map(
            (row) => `<tr>
          <td>${h(row.CustomerName)}<br><span class="muted small">${ui.phoneText(row.CustomerPhone)}</span></td>
          <td>${
            row.CarID
              ? `<a href="/staff/cars/${row.CarID}/edit">${h(row.Brand)} ${h(row.Model)}</a>`
              : '<span class="muted small">—</span>'
          }</td>
          <td>${money(row.Amount)}<br><span class="muted small">${h(fmtDate(row.CreatedAt))}</span></td>
          <td>${
            row.CarPrice
              ? `${money(Math.max(0, Number(row.CarPrice) - depositSummary(db, row.CustomerID, row.CarID).paid))}
                 <br><span class="muted small">من ${money(row.CarPrice)}</span>`
              : '<span class="muted small">—</span>'
          }</td>
          <td>${h(row.Method)}</td>
          <td>${h(row.Reference || '—')}</td>
          <td>${row.ReceiptPath ? `<a href="${h(row.ReceiptPath)}" target="_blank" rel="noopener"><img class="receipt-thumb" src="${h(row.ReceiptPath)}" alt="Receipt"></a>` : '<span class="muted small">none</span>'}
            <div><a class="link small" href="/receipts/${row.PaymentID}">الإيصال</a></div></td>
          <td>${statusPill(row.Status)}</td>
          <td>${
            row.Status === 'Awaiting review'
              ? `<form class="inline-form" method="post" action="/staff/payments/${row.PaymentID}">
                   ${csrfField(ctx)}
                   <button class="btn btn-primary btn-sm" name="decision" value="Confirmed" type="submit">Confirm</button>
                   <button class="btn btn-ghost btn-sm" name="decision" value="Rejected" type="submit">Reject</button>
                 </form>`
              : `<span class="muted small">${h(row.ReviewedAt || '')}</span>`
          }</td>
        </tr>`,
          )
          .join('')}</tbody></table></div>`
    : emptyState('No transfers yet', 'Receipts customers upload appear here for checking.');
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Deposit transfers',
      subtitle: `${awaiting} receipt${awaiting === 1 ? '' : 's'} waiting to be checked.`,
      active: '/staff/payments',
      body: `<div class="card">${table}</div>`,
    }),
  );
}

function staffPaymentDecision(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const id = Number(ctx.params.id);
  const decision = String((ctx.body && ctx.body.decision) || '');
  const payment = ctx.db.prepare('SELECT * FROM Payment WHERE PaymentID = ?').get(id);
  if (!payment) return ctx.notFound();
  if (!['Confirmed', 'Rejected'].includes(decision)) {
    ctx.flash('error', 'Choose confirm or reject.');
    return ctx.redirect('/staff/payments');
  }
  ctx.db
    .prepare('UPDATE Payment SET Status = ?, ReviewedBy = ?, ReviewedAt = ?, Note = ? WHERE PaymentID = ?')
    .run(decision, ctx.user.id, nowString(), `Checked by ${ctx.user.name}`, id);
  ctx.flash('success', `Deposit ${decision.toLowerCase()}.`);
  return ctx.redirect('/staff/payments');
}

/* ---------------------------------------------------------------------------
 * Exports
 * ------------------------------------------------------------------------- */

/* 188: a role that may read a report is not automatically allowed to take it
   away as a file. The page says who decides, instead of a bare refusal. */
function exportsRefused(ctx) {
  const page = ui.errorPage(
    ctx,
    403,
    'Exports are not open to this account',
    'You can read the reports, but taking one out as a file is a separate permission. An admin turns it on for a role on the settings page.',
  );
  return { kind: 'html', status: 403, body: page };
}

function exportReport(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  if (!exportPolicy.mayExport(ctx.db, ctx.user)) return exportsRefused(ctx);
  // The router hands ":key.:format" back as one parameter, so the file name is
  // split here: the last dot separates the report from the format.
  const raw = String((ctx.params && (ctx.params['key.:format'] || ctx.params.key)) || '');
  const dot = raw.lastIndexOf('.');
  const key = dot > 0 ? raw.slice(0, dot) : raw;
  const format = (dot > 0 ? raw.slice(dot + 1) : String(ctx.params.format || 'xlsx')).toLowerCase();
  const report = reports.getReport(ctx.db, key);
  if (!report) return ctx.notFound();
  const stamp = new Date().toISOString().slice(0, 10);
  const base = `autohub-${report.key}-${stamp}`;
  // A file leaves the page, so the dictionary never reaches it: the headings are
  // translated here, while the rows keep the values as they are. An Arabic shop
  // opening its own sales sheet in Excel should not find English headings over
  // Arabic customers.
  const isAr = ctx.session && ctx.session.lang === 'ar';
  const titled = isAr ? { ...report, title: translateText(report.title), columns: report.columns.map((column) => translateText(column)) } : report;
  if (format === 'xlsx') {
    const body = reports.toXlsx(titled);
    exportPolicy.record(ctx.db, ctx.user, {
      reportKey: report.key,
      reportName: report.title,
      format,
      rows: report.rows.length,
    });
    return {
      kind: 'binary',
      body,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      headers: { 'Content-Disposition': `attachment; filename="${base}.xlsx"` },
    };
  }
  if (format === 'csv') {
    // A byte-order mark first, so Excel opens the Arabic columns correctly.
    const cell = (value) => {
      const text = String(value === null || value === undefined ? '' : value);
      return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    const lines = [titled.columns.map(cell).join(',')]
      .concat(report.rows.map((row) => row.map(cell).join(',')));
    exportPolicy.record(ctx.db, ctx.user, {
      reportKey: report.key,
      reportName: report.title,
      format,
      rows: report.rows.length,
    });
    return {
      kind: 'binary',
      body: '\uFEFF' + lines.join('\r\n') + '\r\n',
      contentType: 'text/csv; charset=utf-8',
      headers: { 'Content-Disposition': `attachment; filename="${base}.csv"` },
    };
  }
  if (format === 'pdf') {
    // A browser prints Arabic correctly; a server-side PDF writer without an
    // embedded, shaped Arabic font would not. So "PDF" opens the print view and
    // the browser's print dialog does the shaping.
    return ctx.redirect(`/staff/reports/${report.key}/print`);
  }
  return ctx.notFound();
}


/**
 * The printable version of a report. The browser prints it to PDF, which means
 * Arabic is shaped by the browser instead of by a font the server would have to
 * embed. Same rows as the Excel export.
 */
function reportPrint(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  if (!exportPolicy.mayExport(ctx.db, ctx.user)) return exportsRefused(ctx);
  const report = reports.getReport(ctx.db, String(ctx.params.key));
  if (!report) return ctx.notFound();
  /* The print view is the PDF route: the browser prints it, and the file that
     comes out is a copy of the books like any other (189). */
  exportPolicy.record(ctx.db, ctx.user, {
    reportKey: report.key,
    reportName: report.title,
    format: 'print',
    rows: report.rows.length,
  });
  const isAr = ctx.session && ctx.session.lang === 'ar';
  /* 251: the printed sheet stops at 500 rows. The stock report holds three
     thousand cars, and a sheet that long takes a while to render on a phone and
     is useless on paper - nobody reads page forty. The files keep every row, and
     the sheet says where it stopped, so a short sheet is never mistaken for the
     whole book. */
  const PRINT_LIMIT = 500;
  const shown = report.rows.slice(0, PRINT_LIMIT);
  const truncated = report.rows.length > PRINT_LIMIT;
  const head = report.columns.map((column) => `<th>${h(column)}</th>`).join('');
  /* A year is not a quantity: the stock sheet printed "2,026" in its Year column
     because every number went through the thousands separator. A four-digit
     number in the year range prints as itself; everything else keeps its
     separators. */
  const cell = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value !== 'number') return String(value);
    if (Number.isInteger(value) && value >= 1900 && value <= 2100) return String(value);
    return value.toLocaleString('en-US');
  };
  const rows = shown.map((row) => `<tr>${row.map((value) => `<td>${h(cell(value))}</td>`).join('')}</tr>`).join('');
  const cut = truncated
    ? `<p class="muted small">${isAr
        ? `الورقة بتعرض أول ${PRINT_LIMIT} صف من ${report.rows.length}. ملف الإكسل والـCSV فيهم كل الصفوف.`
        : `This sheet shows the first ${PRINT_LIMIT} of ${report.rows.length} rows. The Excel and CSV files carry every row.`}</p>`
    : '';
  const body = `
  <div class="print-toolbar no-print">
    <button class="btn btn-primary" type="button" onclick="window.print()">${isAr ? 'طباعة أو حفظ PDF' : 'Print or save as PDF'}</button>
    <a class="btn btn-ghost" href="/staff/reports?report=${h(report.key)}">${isAr ? 'رجوع للتقارير' : 'Back to reports'}</a>
    <a class="btn btn-ghost" href="/staff/export/${h(report.key)}.xlsx">Excel</a>
    <a class="btn btn-ghost" href="/staff/export/${h(report.key)}.csv">CSV</a>
  </div>
  <article class="print-sheet">
    <header class="print-head">
      <h1>${h(report.title)}</h1>
      <p class="muted">${h(report.description)}</p>
      <p class="muted small">Auto Hub &middot; ${h(new Date().toISOString().slice(0, 16).replace('T', ' '))} &middot; ${h(String(shown.length))} ${truncated ? `/ ${h(String(report.rows.length))} ` : ''}rows</p>
      ${cut}
    </header>
    <table class="print-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
  </article>`;
  /* A sheet that goes to a customer or a file should not carry the "welcome
     back" banner and the wake-up notice: they printed on a page of their own
     above the report. Taking the flash here spends it on nothing, so the sheet
     starts with its own heading. */
  if (typeof ctx.takeFlash === 'function') ctx.takeFlash();
  ctx.coldStart = false;
  return ctx.html(ui.layout(ctx, { title: report.title, body }));
}

/* ---------------------------------------------------------------------------
 * The owner's dashboard
 * ------------------------------------------------------------------------- */

function ownerDashboard(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const since = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  /* 238/239: a profit figure only where the cost is recorded. This dashboard
     used to fill a missing cost with 88% of the list price, which printed a
     confident profit for a car whose cost nobody knew. Profit and margin now
     count only the sales whose intake cost exists, and the page says how many
     were left out, so the total is smaller but true. */
  const sold = db
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(s.Amount), 0) AS revenue,
              COALESCE(SUM(CASE WHEN i.Cost IS NOT NULL THEN s.Amount - i.Cost END), 0) AS profit,
              COALESCE(SUM(CASE WHEN i.Cost IS NOT NULL THEN s.Amount END), 0) AS revenueWithCost,
              COALESCE(SUM(CASE WHEN i.Cost IS NOT NULL THEN 1 ELSE 0 END), 0) AS counted,
              COALESCE(SUM(CASE WHEN i.Cost IS NULL THEN 1 ELSE 0 END), 0) AS leftOut
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID LEFT JOIN CarIntake i ON i.CarID = c.CarID
       WHERE s.SaleDate >= ?`,
    )
    .get(since);
  const stock = db.prepare("SELECT COUNT(*) AS c FROM Car WHERE Status = 'Available'").get().c;
  const dead = db
    .prepare(
      `SELECT COUNT(*) AS c FROM Car c LEFT JOIN CarIntake i ON i.CarID = c.CarID
       WHERE c.Status = 'Available' AND i.ArrivedAt IS NOT NULL
         AND julianday('now') - julianday(i.ArrivedAt) > 90`,
    )
    .get().c;
  const avgDays = db
    .prepare(
      `SELECT COALESCE(AVG(julianday('now') - julianday(i.ArrivedAt)), 0) AS d
       FROM Car c JOIN CarIntake i ON i.CarID = c.CarID WHERE c.Status = 'Available'`,
    )
    .get().d;
  const topProfit = db
    .prepare(
      `SELECT c.Brand || ' ' || c.Model AS Car, b.Name AS Branch, s.SaleDate, s.Amount,
              i.Cost AS Cost
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID JOIN Branch b ON b.BranchID = c.BranchID
       JOIN CarIntake i ON i.CarID = c.CarID
       ORDER BY (s.Amount - i.Cost) DESC LIMIT 8`,
    )
    .all();
  const deadList = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Price, b.Name AS Branch,
              CAST(julianday('now') - julianday(i.ArrivedAt) AS INTEGER) AS Days
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID JOIN CarIntake i ON i.CarID = c.CarID
       WHERE c.Status = 'Available' ORDER BY Days DESC LIMIT 8`,
    )
    .all();
  const lowStock = db
    .prepare(
      `SELECT c.Brand, c.Model, COUNT(*) AS Units, MIN(c.Price) AS Price
       FROM Car c WHERE c.Status = 'Available'
       GROUP BY c.Brand, c.Model HAVING COUNT(*) <= 2 ORDER BY Units ASC, c.Brand LIMIT 10`,
    )
    .all();
  const branchRows = db
    .prepare(
      `SELECT b.Name AS Branch,
              (SELECT COUNT(*) FROM LiveSale s JOIN Car c2 ON c2.CarID = s.CarID WHERE c2.BranchID = b.BranchID AND s.SaleDate >= ?) AS Sold,
              (SELECT COUNT(*) FROM Car c3 WHERE c3.BranchID = b.BranchID AND c3.Status = 'Available') AS InStock
       FROM Branch b ORDER BY b.BranchID`,
    )
    .all(since);
  const margin = sold.revenueWithCost ? (sold.profit / sold.revenueWithCost) * 100 : 0;
  /* 259 and 260: how fresh the figures are, and a way to ask for them again.
     The dashboard is worked out on every request, so "calculated at" is the
     truth rather than a cache stamp; the refresh is a plain reload of the same
     page. The note appears when nothing has been sold for a week, because then
     the money above describes last week and not today. */
  const newest = db.prepare('SELECT MAX(SaleDate) AS at FROM LiveSale').get().at;
  const newestDay = newest ? time.isoDate(newest) : null;
  const daysSinceSale = newest
    ? Math.floor((Date.now() - new Date(`${String(newest).replace(' ', 'T')}Z`).getTime()) / 86400000)
    : null;
  const stale = daysSinceSale !== null && daysSinceSale >= 7;
  const freshness = `<p class="muted small">
      <span>Figures calculated at</span> <strong>${h(time.formatTime(new Date().toISOString()))}</strong>
      <a class="btn btn-ghost btn-sm" href="/staff/owner">Refresh</a>
    </p>
    ${stale ? `<p class="muted small"><span>The newest sale on record is from</span> <strong>${h(fmtDate(newest))}</strong> <span>so the profit above has not moved since then.</span></p>` : ''}`;
  const profitValue = Number(sold.counted) ? money(sold.profit) : 'Not recorded';
  const profitHint = Number(sold.counted)
    ? `${sold.counted} cars with a recorded cost, ${margin.toFixed(1)}% margin`
    : 'no sale has a recorded cost yet';
  const leftOutLine = Number(sold.leftOut)
    ? `<p class="muted small"><strong>${h(String(sold.leftOut))}</strong> <span>sales left out, no recorded cost</span></p>`
    : '';

  const stat = (label, value, hint = '') =>
    `<div class="stat"><p class="stat-label">${h(label)}</p><p class="stat-value">${h(value)}</p>${hint ? `<p class="muted small">${h(hint)}</p>` : ''}</div>`;

  const body = `
  <div class="stat-grid">
    ${stat('Revenue, 12 months', money(sold.revenue), `${sold.count} cars delivered`)}
    ${stat('Gross profit', profitValue, profitHint)}
    ${stat('Cars in stock', stock.toLocaleString('en-US'), `average ${Math.round(avgDays)} days on the floor`)}
    ${stat('Dead stock', Number(dead).toLocaleString('en-US'), 'over 90 days, still unsold')}
  </div>
  ${leftOutLine}
  ${freshness}

  <div class="card">
    <h2 class="card-title">The cars that made the most</h2>
    <div class="table-wrap"><table class="table data">
      <thead><tr><th>Car</th><th>Branch</th><th>Sold</th><th>Sale price</th><th>Cost</th><th>Profit</th></tr></thead>
      <tbody>${topProfit
        .map(
          (row) =>
            `<tr><td>${h(row.Car)}</td><td>${h(row.Branch)}</td><td>${h(fmtDate(row.SaleDate))}</td><td>${money(row.Amount)}</td><td>${money(row.Cost)}</td><td><strong>${money(Number(row.Amount) - Number(row.Cost))}</strong></td></tr>`,
        )
        .join('') || '<tr><td colspan="6" class="muted">No sales recorded yet.</td></tr>'}</tbody>
    </table></div>
  </div>

  <div class="card">
    <h2 class="card-title">Sitting the longest</h2>
    <div class="table-wrap"><table class="table data">
      <thead><tr><th>Car</th><th>Branch</th><th>Price</th><th>Days in stock</th></tr></thead>
      <tbody>${deadList
        .map(
          (row) =>
            `<tr><td><a href="/cars/${row.CarID}">${h(row.Brand)} ${h(row.Model)}</a></td><td>${h(row.Branch)}</td><td>${money(row.Price)}</td><td>${h(String(row.Days))}</td></tr>`,
        )
        .join('')}</tbody>
    </table></div>
  </div>

  <div class="card">
    <h2 class="card-title">Running low</h2>
    <p class="muted small">Models with two cars or fewer left in the whole group.</p>
    ${lowStock.length === 0 ? '<p class="muted">Every model has more than two cars in stock, so nothing needs ordering.</p>' : `<div class="table-wrap"><table class="table data">
      <thead><tr><th>Model</th><th>Units left</th><th>From</th></tr></thead>
      <tbody>${lowStock
        .map((row) => `<tr><td>${h(row.Brand)} ${h(row.Model)}</td><td>${h(String(row.Units))}</td><td>${money(row.Price)}</td></tr>`)
        .join('')}</tbody>
    </table></div>`}
  </div>

  <div class="card">
    <h2 class="card-title">Turnover by branch</h2>
    <div class="table-wrap"><table class="table data">
      <thead><tr><th>Branch</th><th>Sold, 12 months</th><th>In stock</th><th>Share of stock sold</th></tr></thead>
      <tbody>${branchRows
        .map((row) => {
          const share = (row.Sold / Math.max(1, row.InStock)) * 100;
          const label = share >= 1 ? `${share.toFixed(1)}%` : `${share.toFixed(1)}%`;
          return `<tr><td>${h(row.Branch)}</td><td>${h(String(row.Sold))}</td><td>${h(Number(row.InStock).toLocaleString('en-US'))}</td><td>${h(label)}</td></tr>`;
        })
        .join('')}</tbody>
    </table></div>
  </div>`;

  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Owner dashboard',
      subtitle: 'Revenue, profit, dead stock and turnover. Cost per car comes from the intake record, and a car with no recorded cost is left out of profit rather than given an assumed one.',
      active: '/staff/owner',
      actions: `<a class="btn btn-ghost" href="/staff/export/profit.xlsx">Profit to Excel</a>`,
      body,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * Integrations and the message outbox
 * ------------------------------------------------------------------------- */

const CONNECTORS = [
  {
    key: 'payment',
    title: 'InstaPay / mobile wallet deposits',
    state: (db) => (getSetting(db, 'payment.enabled', '0') === '1' ? 'On' : 'Off'),
    detail: (db) =>
      `Customers transfer to ${getSetting(db, 'payment.handle', 'not set')} and upload the receipt; staff confirm each one by hand.`,
    needs: 'Nothing to obtain. To take card payments later you would need a Paymob or Fawry merchant account.',
  },
  {
    key: 'whatsapp',
    title: 'WhatsApp Business messages',
    state: (db) => (getSetting(db, 'whatsapp.connected', '0') === '1' ? 'Connected' : 'Not connected'),
    detail: () =>
      'Booking confirmations and reminders are written to the message outbox and stay there, marked Not connected, until a business account exists.',
    needs:
      'A Meta Business account, a phone number verified for WhatsApp Business, the Cloud API access token, and approval for the message templates you send.',
  },
  {
    key: 'app',
    title: 'Mobile app',
    state: () => 'Installable web app',
    detail: () =>
      'The site installs to an Android or iPhone home screen and works offline for pages already visited. The JSON API is documented at /staff/api.',
    needs:
      'A Google Play developer account ($25 once) and an Apple Developer account ($99 a year) to publish a native build in the stores.',
  },
  {
    key: 'signature',
    title: 'Certified electronic signature',
    state: () => 'Not included',
    detail: () => 'Contracts are printed and signed in person. Nothing in the system pretends to be a certified signature.',
    needs: 'A provider such as DocuSign, Adobe Acrobat Sign or a local Egyptian certificate authority, with a paid plan.',
  },
];

function integrationsPage(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const rows = CONNECTORS.map((connector) => {
    const state = connector.state(db);
    const tone = /^(On|Connected|Installable)/.test(state) ? 'pill-good' : 'pill-warn';
    return `<tr>
      <td><strong>${h(connector.title)}</strong><br><span class="muted small">${h(connector.detail(db))}</span></td>
      <td><span class="pill ${tone}">${h(state)}</span></td>
      <td class="muted small">${h(connector.needs)}</td>
    </tr>`;
  }).join('');
  const settings = db
    .prepare('SELECT Key, Value FROM Setting ORDER BY Key')
    .all()
    .map(
      (row) =>
        `<tr><td>${h(SETTING_LABELS[row.Key] || row.Key)}</td><td><code>${h(row.Key)}</code></td><td>${h(row.Value || '(empty)')}</td></tr>`,
    )
    .join('');
  const body = `
  <div class="card">
    <h2 class="card-title">What is connected</h2>
    <div class="table-wrap"><table class="table data">
      <thead><tr><th>Service</th><th>State</th><th>What it needs</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </div>
  <div class="card">
    <h2 class="card-title">Settings</h2>
    <p class="muted small">These are the values the app reads at run time. Change them on the settings page; no code editing.</p>
    <div class="table-wrap"><table class="table data">
      <thead><tr><th>What it does</th><th>Key</th><th>Value</th></tr></thead>
      <tbody>${settings}</tbody>
    </table></div>
    ${isAdmin(ctx) ? '<a class="btn btn-primary" href="/admin/settings">Edit settings</a>' : ''}
  </div>`;
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Connections',
      subtitle: 'What is live, what is waiting for an account, and what each one needs.',
      active: '/staff/integrations',
      body,
    }),
  );
}

function messagesPage(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const connected = getSetting(db, 'whatsapp.connected', '0') === '1';
  const rows = db.prepare('SELECT * FROM Outbox ORDER BY OutboxID DESC LIMIT 60').all();
  const table = rows.length
    ? `<div class="table-wrap"><table class="table data">
        <thead><tr><th>To</th><th>Message</th><th>Template</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>${rows
          .map(
            (row) => `<tr>
          <td>${ui.phoneText(row.ToPhone)}</td>
          <td class="cell-clip">${h(row.Body)}</td>
          <td><code>${h(row.Template)}</code></td>
          <td>${statusPill(row.Status)}</td>
          <td>${h(fmtDateTime(row.CreatedAt))}</td>
        </tr>`,
          )
          .join('')}</tbody></table></div>`
    : emptyState('No messages yet', 'Booking confirmations and reminders are written here.');
  const body = `
  <div class="card">
    <p class="muted">${
      connected
        ? 'A WhatsApp Business account is marked as connected. Messages queue here for the connector.'
        : 'No WhatsApp Business account is connected, so nothing is sent. Each message is written here with the exact text it would carry, which is what a connector would send once the account exists.'
    }</p>
    ${table}
  </div>`;
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Message outbox',
      subtitle: 'Confirmation and reminder messages, and their real delivery state.',
      active: '/staff/messages',
      body,
    }),
  );
}

/* ---------------------------------------------------------------------------
 * Settings page (admin)
 * ------------------------------------------------------------------------- */

/* 189: the page the owner reads when the question is "who took a copy of the
   books, and when". Every file route writes a row here before it answers. */
function exportsPage(ctx) {
  const db = ctx.db;
  const rows = exportPolicy.recent(db, 100);
  const body = `
  <section class="card">
    <div class="card-head"><h2>Every file that left the shop</h2><span class="muted small">${rows.length ? `${rows.length} on record` : 'Nothing yet'}</span></div>
    <p class="muted small">Reading a report leaves no trace, and taking it out as a file does: who, what, how many rows and when. Times are Cairo time.</p>
    ${
      rows.length
        ? `<div class="table-wrap"><table class="data">
      <thead><tr><th>When</th><th>Who</th><th>What</th><th>Format</th><th>Rows</th></tr></thead>
      <tbody>
        ${rows
          .map(
            (row) => `<tr>
          <td data-label="When">${h(ui.fmtDateTime(row.At))}</td>
          <td data-label="Who">${h(row.StaffName)}</td>
          <td data-label="What">${h(row.ReportName)}</td>
          <td data-label="Format">${h(row.Format)}</td>
          <td data-label="Rows" class="num">${Number(row.Rows || 0)}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table></div>`
        : '<p class="muted">No file has been taken out of this shop yet.</p>'
    }
  </section>`;
  return ctx.html(
    ui.staffLayout(ctx, { title: 'Export log', subtitle: 'Who took a copy, and when.', active: '/admin/exports', body }),
  );
}

function settingsPage(ctx, { errors = {}, values = {} } = {}) {
  if (!isAdmin(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const rows = db.prepare('SELECT Key, Value FROM Setting ORDER BY Key').all();
  const fields = rows
    .map((row) =>
      ui.textField({
        label: SETTING_LABELS[row.Key] || row.Key,
        name: row.Key,
        value: values[row.Key] !== undefined ? values[row.Key] : row.Value,
        error: errors[row.Key],
        hint: row.Key,
      }),
    )
    .join('');
  const body = `<form class="card form" method="post" action="/admin/settings">
    ${csrfField(ctx)}
    <p class="muted">Every value here is read at run time. The deposit block only appears on car pages when "Accept deposit transfers" is 1.</p>
    ${fields}
    <button class="btn btn-primary" type="submit">Save settings</button>
  </form>`;
  return ctx.html(ui.staffLayout(ctx, { title: 'Settings', subtitle: 'Names, numbers and switches.', active: '/admin/settings', body }));
}

function settingsSave(ctx) {
  if (!isAdmin(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const keys = db.prepare('SELECT Key FROM Setting').all().map((row) => row.Key);
  for (const key of keys) {
    const value = String((ctx.body && ctx.body[key]) || '').slice(0, 600);
    setSetting(db, key, value);
  }
  ctx.flash('success', 'Settings saved.');
  return ctx.redirect('/staff/integrations');
}

/* ---------------------------------------------------------------------------
 * Routes
 * ------------------------------------------------------------------------- */

module.exports = function registerCommerce(app) {
  app.get('/account/deposit/:carId', (ctx) => depositPage(ctx));
  app.post('/account/deposit/:carId', depositSubmit);
  /* 170: the guard sits on the route, not only inside the handler. A handler
     that answers ctx.forbidden() when nobody is signed in turns away a visitor
     who should have been sent to the login page, and a page that is protected
     only from the inside is one refactor away from being open. */
  app.get('/staff/payments', requireStaff(staffPayments));
  // A receipt for one part payment, for the customer who sent it and for staff.
  app.get('/receipts/:id', documents.paymentReceipt);
  app.get('/receipts/:id/receipt.pdf', documents.paymentReceiptPdf);
  app.post('/staff/payments/:id', requireStaff(staffPaymentDecision));
  app.get('/staff/export/:key.:format', requireStaff(exportReport));
  app.get('/staff/reports/:key/print', requireStaff(reportPrint));
  app.get('/staff/owner', requireStaff(ownerDashboard));
  app.get('/staff/integrations', requireStaff(integrationsPage));
  app.get('/staff/messages', requireStaff(messagesPage));
  app.get('/admin/settings', requireAdmin((ctx) => settingsPage(ctx)));
  app.get('/admin/exports', requireAdmin((ctx) => exportsPage(ctx)));
  app.post('/admin/settings', requireAdmin(settingsSave));
};

module.exports.getSetting = getSetting;
module.exports.depositSummary = depositSummary;
module.exports.setSetting = setSetting;
module.exports.queueMessage = queueMessage;
module.exports.CONNECTORS = CONNECTORS;
