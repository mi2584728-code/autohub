'use strict';
/**
 * Customer requests and the chat assistant.
 *
 * Six things a customer can ask the showroom for without phoning, and the
 * screens the staff use to work through them:
 *
 *   notify me when it is available   StockAlert
 *   tell me when the price drops     PriceAlert
 *   import a model we do not stock   ImportRequest
 *   value my current car             TradeIn
 *   apply for instalments            FinanceApplication
 *   ask a question                   ChatThread / ChatMessage
 *
 * Everything here is a form, a row and a status. No third-party service is
 * involved, so it works the moment the demo starts.
 */
const { Form } = require('../validate');
const { requireStaff } = require('../auth');
const ui = require('../ui');
const { h, money, fmtDate, fmtDateTime, csrfField, statusPill, emptyState, textField, selectField, textArea } = ui;
const bot = require('../bot');

function pad(value) {
  return String(value).padStart(2, '0');
}

function nowString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isStaff(ctx) {
  return Boolean(ctx.user && (ctx.user.role === 'admin' || ctx.user.role === 'employee' || ctx.user.role === 'manager'));
}

function isCustomer(ctx) {
  return Boolean(ctx.user && ctx.user.role === 'customer');
}

/** A plain page with a heading, an optional intro and a card of content. */
function page(ctx, { title, intro, body, actions = '' }) {
  const html = `
  <section class="page-head">
    <div>
      <h1>${h(title)}</h1>
      ${intro ? `<p class="muted">${h(intro)}</p>` : ''}
    </div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ''}
  </section>
  <div class="stack">${body}</div>`;
  return ctx.html(ui.layout(ctx, { title, body: html }));
}

/* ---------------------------------------------------------------------------
 * Notify me when it is available
 * ------------------------------------------------------------------------- */

function notifyMeForm(ctx, { errors = {}, values = {} } = {}) {
  const db = ctx.db;
  const brands = db
    .prepare('SELECT DISTINCT Brand AS v FROM Car ORDER BY Brand')
    .all()
    .map((row) => row.v);
  const branches = db.prepare('SELECT BranchID AS value, Name AS label FROM Branch ORDER BY Name').all();
  const body = `
  <form class="card form" method="post" action="/notify-me">
    ${csrfField(ctx)}
    <p class="muted">We will call you when a car like this reaches a branch. No account needed.</p>
    <div class="field-row">
      ${ui.textField({ label: 'Your name', name: 'name', value: values.name || '', error: errors.name })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || (ctx.user ? ctx.user.phone : ''), error: errors.phone, placeholder: '01xxxxxxxxx' })}
    </div>
    <div class="field-row">
      ${ui.selectField({ label: 'Brand', name: 'brand', value: values.brand || '', options: [{ value: '', label: 'Any brand' }].concat(brands) })}
      ${ui.textField({ label: 'Model', name: 'model', value: values.model || '', error: errors.model, placeholder: 'Tiggo 8' })}
    </div>
    <div class="field-row">
      ${ui.selectField({ label: 'Body type', name: 'body', value: values.body || '', options: [{ value: '', label: 'Any body type' }, 'Sedan', 'SUV', 'Hatchback', 'Coupe', 'Pickup', 'Van', 'MPV', 'Wagon'] })}
      ${ui.selectField({ label: 'Branch', name: 'branch', value: values.branch || '', options: [{ value: '', label: 'Any branch' }].concat(branches) })}
    </div>
    <button class="btn btn-primary" type="submit">Tell me when it is here</button>
  </form>`;
  return page(ctx, { title: 'Notify me when it is available', intro: 'Leave your number and we call you the day the model you want arrives.', body });
}

function notifyMeSubmit(ctx) {
  const form = new Form(ctx.body);
  const name = form.text('name', 'Your name', { max: 120 });
  const phone = form.phone('phone', 'Phone');
  const model = form.text('model', 'Model', { required: false, max: 80 });
  const brand = form.text('brand', 'Brand', { required: false, max: 60 });
  const bodyType = form.text('body', 'Body type', { required: false, max: 30 });
  const branchId = form.int('branch', 'Branch', { required: false, min: 1, max: 999 });
  if (!form.valid()) return notifyMeForm(ctx, { errors: form.errors, values: form.values });
  ctx.db
    .prepare(
      'INSERT INTO StockAlert (CustomerID, Name, Phone, Brand, Model, BodyType, BranchID, CreatedAt, Status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(isCustomer(ctx) ? ctx.user.id : null, name, phone, brand || null, model || null, bodyType || null, branchId || null, nowString(), 'Waiting');
  ctx.flash('success', `Thanks ${name}. We will call ${phone} when a matching car arrives.`);
  return ctx.redirect('/cars');
}

/* ---------------------------------------------------------------------------
 * Import request
 * ------------------------------------------------------------------------- */

function importForm(ctx, { errors = {}, values = {} } = {}) {
  const body = `
  <form class="card form" method="post" action="/import-request">
    ${csrfField(ctx)}
    <p class="muted">Ask for a model we do not stock in Egypt. A buyer will come back with a price and a delivery date.</p>
    <div class="field-row">
      ${ui.textField({ label: 'Your name', name: 'name', value: values.name || (ctx.user ? ctx.user.name : ''), error: errors.name })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || (ctx.user ? ctx.user.phone : ''), error: errors.phone })}
    </div>
    <div class="field-row">
      ${ui.textField({ label: 'Brand', name: 'brand', value: values.brand || '', error: errors.brand, placeholder: 'Volkswagen' })}
      ${ui.textField({ label: 'Model', name: 'model', value: values.model || '', error: errors.model, placeholder: 'Golf GTI' })}
    </div>
    <div class="field-row">
      ${ui.textField({ label: 'Model year', name: 'modelYear', type: 'number', value: values.modelYear || '', error: errors.modelYear, attrs: 'min="1990" max="2030"' })}
      ${ui.textField({ label: 'Budget (EGP)', name: 'budget', type: 'number', value: values.budget || '', error: errors.budget, attrs: 'min="0" step="50000"' })}
    </div>
    ${ui.textArea({ label: 'Anything else we should know?', name: 'notes', value: values.notes || '', placeholder: 'Colour, gearbox, options, delivery city' })}
    <button class="btn btn-primary" type="submit">Send the request</button>
  </form>`;
  return page(ctx, { title: 'Request an import', intro: 'If we do not have it in Egypt, we can quote it for you.', body });
}

function importSubmit(ctx) {
  const form = new Form(ctx.body);
  const name = form.text('name', 'Your name', { max: 120 });
  const phone = form.phone('phone', 'Phone');
  const brand = form.text('brand', 'Brand', { max: 60 });
  const model = form.text('model', 'Model', { max: 80 });
  const modelYear = form.int('modelYear', 'Model year', { required: false, min: 1990, max: 2030 });
  const budget = form.money('budget', 'Budget', { required: false });
  const notes = form.text('notes', 'Notes', { required: false, max: 600 });
  if (!form.valid()) return importForm(ctx, { errors: form.errors, values: form.values });
  ctx.db
    .prepare(
      'INSERT INTO ImportRequest (CustomerID, Name, Phone, Brand, Model, ModelYear, Budget, Notes, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(isCustomer(ctx) ? ctx.user.id : null, name, phone, brand, model, modelYear || null, budget || null, notes || null, 'New', nowString());
  ctx.flash('success', `Request sent. We will call ${phone} with a quote for the ${brand} ${model}.`);
  return ctx.redirect('/cars');
}

/* ---------------------------------------------------------------------------
 * Trade-in valuation
 * ------------------------------------------------------------------------- */

const CONDITION_FACTOR = { Excellent: 1.08, Good: 1.0, Fair: 0.9, Rough: 0.78 };

function tradeInForm(ctx, { errors = {}, values = {} } = {}) {
  const body = `
  <form class="card form" method="post" action="/trade-in">
    ${csrfField(ctx)}
    <p class="muted">Tell us about your current car and get a price range immediately. A buyer confirms it after seeing the car.</p>
    <div class="field-row">
      ${ui.textField({ label: 'Your name', name: 'name', value: values.name || (ctx.user ? ctx.user.name : ''), error: errors.name })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || (ctx.user ? ctx.user.phone : ''), error: errors.phone })}
    </div>
    <div class="field-row">
      ${ui.textField({ label: 'Brand', name: 'brand', value: values.brand || '', error: errors.brand, placeholder: 'Hyundai' })}
      ${ui.textField({ label: 'Model', name: 'model', value: values.model || '', error: errors.model, placeholder: 'Elantra' })}
    </div>
    <div class="field-row">
      ${ui.textField({ label: 'Model year', name: 'modelYear', type: 'number', value: values.modelYear || '', error: errors.modelYear, attrs: 'min="1990" max="2027"' })}
      ${ui.textField({ label: 'Mileage (km)', name: 'mileage', type: 'number', value: values.mileage || '', error: errors.mileage, attrs: 'min="0" max="900000" step="1000"' })}
    </div>
    ${ui.selectField({ label: 'Condition', name: 'condition', value: values.condition || 'Good', options: ['Excellent', 'Good', 'Fair', 'Rough'] })}
    <button class="btn btn-primary" type="submit">Value my car</button>
  </form>`;
  return page(ctx, { title: 'Value your current car', intro: 'Part exchange against anything in the showroom.', body });
}

/** What the demo pays for a used car: a share of the new price, aged and worn. */
function tradeInOffer(db, { brand, model, modelYear, mileage, condition }) {
  const row = db
    .prepare('SELECT MAX(Price) AS price FROM Car WHERE Brand = ? AND Model = ?')
    .get(brand, model);
  const newPrice = (row && row.price) || 900000;
  const age = Math.max(0, new Date().getFullYear() - Number(modelYear || 2020));
  const ageFactor = Math.max(0.18, 0.72 - age * 0.055);
  const km = Math.max(0, Number(mileage) || 0);
  const wear = Math.max(0.6, 1 - (km / 300000) * 0.45);
  const conditionFactor = CONDITION_FACTOR[condition] || 1;
  const mid = newPrice * ageFactor * wear * conditionFactor;
  return {
    newPrice,
    low: Math.round((mid * 0.9) / 5000) * 5000,
    high: Math.round((mid * 1.05) / 5000) * 5000,
  };
}

function tradeInSubmit(ctx) {
  const form = new Form(ctx.body);
  const name = form.text('name', 'Your name', { max: 120 });
  const phone = form.phone('phone', 'Phone');
  const brand = form.text('brand', 'Brand', { max: 60 });
  const model = form.text('model', 'Model', { max: 80 });
  const modelYear = form.int('modelYear', 'Model year', { min: 1990, max: 2027 });
  const mileage = form.int('mileage', 'Mileage', { min: 0, max: 900000 });
  const condition = form.oneOf('condition', 'Condition', Object.keys(CONDITION_FACTOR));
  if (!form.valid()) return tradeInForm(ctx, { errors: form.errors, values: form.values });
  const offer = tradeInOffer(ctx.db, { brand, model, modelYear, mileage, condition });
  const result = ctx.db
    .prepare(
      'INSERT INTO TradeIn (CustomerID, Name, Phone, Brand, Model, ModelYear, Mileage, Condition, OfferLow, OfferHigh, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      isCustomer(ctx) ? ctx.user.id : null,
      name,
      phone,
      brand,
      model,
      modelYear,
      mileage,
      condition,
      offer.low,
      offer.high,
      'Estimated',
      nowString(),
    );
  const body = `
  <div class="card stack">
    <h2>Your estimate</h2>
    <p class="big-price">${money(offer.low)} – ${money(offer.high)}</p>
    <p class="muted">A ${modelYear} ${h(brand)} ${h(model)} with ${Number(mileage).toLocaleString('en-US')} km in ${h(condition.toLowerCase())} condition.
    A new one lists at ${money(offer.newPrice)}. The range is what the buying desk expects to pay; the final figure follows an inspection at the branch.</p>
    <p class="muted small">Reference ${h(String(result.lastInsertRowid))} · we will call ${h(phone)} to arrange the inspection.</p>
    <div class="row-actions">
      <a class="btn btn-primary" href="/cars">Use it against a car</a>
      <a class="btn btn-ghost" href="/account/requests">See my requests</a>
    </div>
  </div>`;
  return page(ctx, { title: 'Valuation ready', body });
}

/* ---------------------------------------------------------------------------
 * Finance application
 * ------------------------------------------------------------------------- */

function financeForm(ctx, { errors = {}, values = {} } = {}) {
  const db = ctx.db;
  const carId = Number((values.carId || ctx.query.car || 0)) || null;
  const car = carId ? db.prepare('SELECT CarID, Brand, Model, Price FROM Car WHERE CarID = ?').get(carId) : null;
  const body = `
  <form class="card form" method="post" action="/finance">
    ${csrfField(ctx)}
    <input type="hidden" name="carId" value="${car ? car.CarID : ''}">
    ${car ? `<p class="muted">Applying for the ${h(car.Brand)} ${h(car.Model)} at ${money(car.Price)}.</p>` : '<p class="muted">Tell us which car you are interested in and how much you can put down.</p>'}
    <div class="field-row">
      ${ui.textField({ label: 'Your name', name: 'name', value: values.name || (ctx.user ? ctx.user.name : ''), error: errors.name })}
      ${ui.textField({ label: 'Phone', name: 'phone', value: values.phone || (ctx.user ? ctx.user.phone : ''), error: errors.phone })}
    </div>
    <div class="field-row">
      ${ui.textField({ label: 'Down payment (EGP)', name: 'downPayment', type: 'number', value: values.downPayment || '', error: errors.downPayment, attrs: 'min="0" step="10000"' })}
      ${ui.selectField({ label: 'Years', name: 'months', value: values.months || '60', options: [{ value: '24', label: '2 years' }, { value: '36', label: '3 years' }, { value: '48', label: '4 years' }, { value: '60', label: '5 years' }, { value: '72', label: '6 years' }, { value: '84', label: '7 years' }] })}
    </div>
    <div class="field-row">
      ${ui.textField({ label: 'Monthly income (EGP)', name: 'monthlyIncome', type: 'number', value: values.monthlyIncome || '', error: errors.monthlyIncome, attrs: 'min="0" step="500"' })}
      ${ui.textField({ label: 'Employer', name: 'employer', value: values.employer || '', error: errors.employer, placeholder: 'Company or self-employed' })}
    </div>
    <p class="muted small">The application goes to the showroom's finance desk. Nothing is sent to a bank automatically.</p>
    <button class="btn btn-primary" type="submit">Send the application</button>
  </form>`;
  return page(ctx, { title: 'Apply for instalments', intro: 'The finance desk reviews every application by hand.', body });
}

function financeSubmit(ctx) {
  const form = new Form(ctx.body);
  const name = form.text('name', 'Your name', { max: 120 });
  const phone = form.phone('phone', 'Phone');
  const downPayment = form.money('downPayment', 'Down payment', { min: 0 });
  const months = form.int('months', 'Years', { min: 12, max: 84 });
  const monthlyIncome = form.money('monthlyIncome', 'Monthly income', { min: 0 });
  const employer = form.text('employer', 'Employer', { required: false, max: 160 });
  const carId = form.int('carId', 'Car', { required: false, min: 1 });
  if (!form.valid()) return financeForm(ctx, { errors: form.errors, values: form.values });
  ctx.db
    .prepare(
      'INSERT INTO FinanceApplication (CustomerID, CarID, Name, Phone, DownPayment, Months, MonthlyIncome, Employer, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      isCustomer(ctx) ? ctx.user.id : null,
      carId || null,
      name,
      phone,
      downPayment,
      months,
      monthlyIncome,
      employer || null,
      'Submitted',
      nowString(),
    );
  ctx.flash('success', `Application received. The finance desk will call ${phone}.`);
  return ctx.redirect('/cars');
}

/* ---------------------------------------------------------------------------
 * Price alerts
 * ------------------------------------------------------------------------- */

function priceAlertCreate(ctx) {
  const form = new Form(ctx.body);
  const carId = form.int('carId', 'Car', { min: 1 });
  const phone = form.phone('phone', 'Phone');
  const target = form.money('targetPrice', 'Target price', { required: false });
  const car = ctx.db.prepare('SELECT CarID, Brand, Model FROM Car WHERE CarID = ?').get(carId || 0);
  if (!car) return ctx.notFound();
  if (!form.valid()) {
    ctx.flash('error', Object.values(form.errors)[0]);
    return ctx.redirect(`/cars/${carId}`);
  }
  ctx.db
    .prepare('INSERT INTO PriceAlert (CustomerID, CarID, Phone, TargetPrice, CreatedAt, Status) VALUES (?, ?, ?, ?, ?, ?)')
    .run(isCustomer(ctx) ? ctx.user.id : null, carId, phone, target || null, nowString(), 'Watching');
  ctx.flash('success', `Watching the ${car.Brand} ${car.Model}. We call ${phone} when the price drops.`);
  return ctx.redirect(`/cars/${carId}`);
}

function priceAlertCancel(ctx) {
  const id = Number(ctx.params.id);
  const alert = ctx.db.prepare('SELECT * FROM PriceAlert WHERE PriceAlertID = ?').get(id);
  if (!alert) return ctx.notFound();
  if (!isStaff(ctx) && !(isCustomer(ctx) && alert.CustomerID === ctx.user.id)) return ctx.forbidden();
  ctx.db.prepare("UPDATE PriceAlert SET Status = 'Cancelled' WHERE PriceAlertID = ?").run(id);
  ctx.flash('success', 'Price alert cancelled.');
  return ctx.redirect(isStaff(ctx) ? '/staff/requests' : '/account/requests');
}

/* ---------------------------------------------------------------------------
 * The customer's own requests
 * ------------------------------------------------------------------------- */

function myRequests(ctx) {
  if (!isCustomer(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const id = ctx.user.id;
  const rows = (sql, ...params) => db.prepare(sql).all(...params);
  const stock = rows('SELECT * FROM StockAlert WHERE CustomerID = ? ORDER BY AlertID DESC', id);
  const prices = rows(
    `SELECT pa.*, c.Brand, c.Model, c.Price FROM PriceAlert pa JOIN Car c ON c.CarID = pa.CarID
     WHERE pa.CustomerID = ? ORDER BY pa.PriceAlertID DESC`,
    id,
  );
  const imports = rows('SELECT * FROM ImportRequest WHERE CustomerID = ? ORDER BY ImportRequestID DESC', id);
  const trades = rows('SELECT * FROM TradeIn WHERE CustomerID = ? ORDER BY TradeInID DESC', id);
  const finance = rows(
    `SELECT f.*, c.Brand, c.Model FROM FinanceApplication f LEFT JOIN Car c ON c.CarID = f.CarID
     WHERE f.CustomerID = ? ORDER BY f.FinanceID DESC`,
    id,
  );
  const payments = rows('SELECT * FROM Payment WHERE CustomerID = ? ORDER BY PaymentID DESC', id);

  const section = (title, table) =>
    table ? `<div class="card"><h2 class="card-title">${h(title)}</h2>${table}</div>` : '';
  const table = (head, body) =>
    `<div class="table-wrap"><table class="table data"><thead><tr>${head.map((c) => `<th>${h(c)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;

  const body = `
  ${section(
    'Stock alerts',
    stock.length
      ? table(
          ['Car', 'When', 'Status'],
          stock
            .map(
              (row) =>
                `<tr><td>${h([row.Brand, row.Model].filter(Boolean).join(' ') || 'Any car')}</td><td>${h(fmtDate(row.CreatedAt))}</td><td>${statusPill(row.Status)}</td></tr>`,
            )
            .join(''),
        )
      : emptyState('No stock alerts', 'Ask us to call you when a model arrives.'),
  )}
  ${section(
    'Price alerts',
    prices.length
      ? table(
          ['Car', 'Now', 'Your target', 'Status', ''],
          prices
            .map(
              (row) =>
                `<tr><td><a href="/cars/${row.CarID}">${h(row.Brand)} ${h(row.Model)}</a></td><td>${money(row.Price)}</td><td>${row.TargetPrice ? money(row.TargetPrice) : 'Any drop'}</td><td>${statusPill(row.Status)}</td>
                 <td>${row.Status === 'Watching' ? `<form method="post" action="/price-alerts/${row.PriceAlertID}/cancel">${csrfField(ctx)}<button class="btn btn-ghost btn-sm" type="submit">Cancel</button></form>` : ''}</td></tr>`,
            )
            .join(''),
        )
      : emptyState('No price alerts', 'Open a car and ask us to watch its price.'),
  )}
  ${section(
    'Import requests',
    imports.length
      ? table(
          ['Car', 'Budget', 'Status', 'Sent'],
          imports
            .map(
              (row) =>
                `<tr><td>${h(row.Brand)} ${h(row.Model)}${row.ModelYear ? ` (${h(row.ModelYear)})` : ''}</td><td>${row.Budget ? money(row.Budget) : '—'}</td><td>${statusPill(row.Status)}</td><td>${h(fmtDate(row.CreatedAt))}</td></tr>`,
            )
            .join(''),
        )
      : emptyState('No import requests', 'Ask for a model we do not stock.'),
  )}
  ${section(
    'Trade-in valuations',
    trades.length
      ? table(
          ['Car', 'Estimate', 'Status', 'Asked'],
          trades
            .map(
              (row) =>
                `<tr><td>${h(row.Brand)} ${h(row.Model)} ${h(row.ModelYear)}</td><td>${money(row.OfferLow)} – ${money(row.OfferHigh)}</td><td>${statusPill(row.Status)}</td><td>${h(fmtDate(row.CreatedAt))}</td></tr>`,
            )
            .join(''),
        )
      : emptyState('No valuations yet', 'Value your current car in a minute.'),
  )}
  ${section(
    'Finance applications',
    finance.length
      ? table(
          ['Car', 'Down payment', 'Years', 'Status'],
          finance
            .map(
              (row) =>
                `<tr><td>${h([row.Brand, row.Model].filter(Boolean).join(' ') || '—')}</td><td>${money(row.DownPayment)}</td><td>${h(String(Math.round(row.Months / 12)))}</td><td>${statusPill(row.Status)}</td></tr>`,
            )
            .join(''),
        )
      : emptyState('No applications', 'Apply for instalments from any car page.'),
  )}
  ${section(
    'Deposit transfers',
    payments.length
      ? table(
          ['Amount', 'Method', 'Reference', 'Status', 'Sent'],
          payments
            .map(
              (row) =>
                `<tr><td>${money(row.Amount)}</td><td>${h(row.Method)}</td><td>${h(row.Reference || '—')}</td><td>${statusPill(row.Status)}</td><td>${h(fmtDate(row.CreatedAt))}</td></tr>`,
            )
            .join(''),
        )
      : emptyState('No transfers', 'Pay a deposit from a car page when you are ready.'),
  )}`;
  return page(ctx, {
    title: 'My requests',
    intro: 'Everything you have asked the showroom for, and where each one stands.',
    body,
    actions: '<a class="btn btn-ghost" href="/account">Back to my account</a>',
  });
}

/* ---------------------------------------------------------------------------
 * Chat assistant
 * ------------------------------------------------------------------------- */

function chatPage(ctx) {
  const db = ctx.db;
  const thread = threadFor(ctx);
  const messages = thread
    ? db.prepare('SELECT * FROM ChatMessage WHERE ThreadID = ? ORDER BY ChatMessageID').all(thread.ThreadID)
    : [];
  const body = `
  <div class="card chat" data-chat>
    <div class="chat-log" data-chat-log>
      ${messages
        .map(
          (message) =>
            `<div class="chat-line chat-${h(message.Author.toLowerCase())}"><span class="chat-author">${h(message.Author)}</span><p>${h(message.Body)}</p><time>${h(fmtDateTime(message.CreatedAt))}</time></div>`,
        )
        .join('') || '<p class="muted">Ask about a price, an instalment, a branch, a test drive or a trade-in. An Arabic or English question both work.</p>'}
    </div>
    <form class="chat-form" data-chat-form method="post" action="/chat/messages">
      ${csrfField(ctx)}
      <input class="input" name="message" aria-label="Message" placeholder="Ask anything, for example: قسط تيجو 8 كام؟" autocomplete="off" required maxlength="500">
      <button class="btn btn-primary" type="submit">Send</button>
    </form>
    <p class="muted small">The assistant answers from the showroom's own stock. When it cannot, a person takes over and the thread appears in the staff console.</p>
  </div>`;
  return page(ctx, { title: 'Chat with the showroom', body });
}

function threadFor(ctx) {
  const db = ctx.db;
  if (isCustomer(ctx)) {
    return db
      .prepare("SELECT * FROM ChatThread WHERE CustomerID = ? AND Status != 'Closed' ORDER BY ThreadID DESC LIMIT 1")
      .get(ctx.user.id);
  }
  return db.prepare("SELECT * FROM ChatThread WHERE GuestKey = ? AND Status != 'Closed' ORDER BY ThreadID DESC LIMIT 1").get(ctx.sid);
}

function chatSend(ctx) {
  const db = ctx.db;
  const text = String((ctx.body && ctx.body.message) || '').trim().slice(0, 500);
  if (!text) return ctx.json({ error: 'Type a message first.' }, 400);
  let thread = threadFor(ctx);
  const stamp = nowString();
  if (!thread) {
    const created = db
      .prepare('INSERT INTO ChatThread (CustomerID, GuestKey, Name, Phone, Status, CreatedAt, UpdatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(
        isCustomer(ctx) ? ctx.user.id : null,
        isCustomer(ctx) ? null : ctx.sid,
        isCustomer(ctx) ? ctx.user.name : null,
        isCustomer(ctx) ? ctx.user.phone : null,
        'Bot',
        stamp,
        stamp,
      );
    thread = db.prepare('SELECT * FROM ChatThread WHERE ThreadID = ?').get(Number(created.lastInsertRowid));
  }
  db.prepare('INSERT INTO ChatMessage (ThreadID, Author, Body, CreatedAt) VALUES (?, ?, ?, ?)').run(thread.ThreadID, 'Customer', text, stamp);
  const reply = bot.answer(db, text);
  db.prepare('INSERT INTO ChatMessage (ThreadID, Author, Body, CreatedAt) VALUES (?, ?, ?, ?)').run(thread.ThreadID, 'Bot', reply.reply, stamp);
  const status = reply.handoff ? 'Waiting for staff' : thread.Status === 'Answered' ? 'Answered' : 'Bot';
  db.prepare('UPDATE ChatThread SET Status = ?, UpdatedAt = ? WHERE ThreadID = ?').run(status, stamp, thread.ThreadID);
  return ctx.json({ reply: reply.reply, handoff: reply.handoff, threadId: thread.ThreadID });
}

function staffChat(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const threads = db
    .prepare(
      `SELECT t.*, (SELECT COUNT(*) FROM ChatMessage m WHERE m.ThreadID = t.ThreadID) AS Messages,
              (SELECT Body FROM ChatMessage m WHERE m.ThreadID = t.ThreadID ORDER BY ChatMessageID DESC LIMIT 1) AS LastBody,
              (SELECT CreatedAt FROM ChatMessage m WHERE m.ThreadID = t.ThreadID ORDER BY ChatMessageID DESC LIMIT 1) AS LastAt
       FROM ChatThread t ORDER BY (t.Status = 'Waiting for staff') DESC, t.UpdatedAt DESC LIMIT 40`,
    )
    .all();
  const rows = threads
    .map(
      (thread) => `<tr>
      <td><a href="/staff/chat/${thread.ThreadID}">#${thread.ThreadID} ${h(thread.Name || 'Visitor')}</a></td>
      <td>${statusPill(thread.Status)}</td>
      <td class="cell-clip">${h(String(thread.LastBody || '').slice(0, 90))}</td>
      <td>${h(fmtDateTime(thread.LastAt || thread.UpdatedAt))}</td>
    </tr>`,
    )
    .join('');
  const body = threads.length
    ? `<div class="table-wrap"><table class="table data"><thead><tr><th>Thread</th><th>Status</th><th>Last message</th><th>When</th></tr></thead><tbody>${rows}</tbody></table></div>`
    : emptyState('No conversations yet', 'Customer questions from the chat page land here.');
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Chat inbox',
      subtitle: 'Questions the assistant could not answer, waiting for a person.',
      active: '/staff/chat',
      body: `<div class="card">${body}</div>`,
    }),
  );
}

function staffChatThread(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const thread = db.prepare('SELECT * FROM ChatThread WHERE ThreadID = ?').get(Number(ctx.params.id));
  if (!thread) return ctx.notFound();
  const messages = db.prepare('SELECT * FROM ChatMessage WHERE ThreadID = ? ORDER BY ChatMessageID').all(thread.ThreadID);
  const body = `
  <div class="card chat">
    <div class="chat-log">
      ${messages
        .map(
          (message) =>
            `<div class="chat-line chat-${h(message.Author.toLowerCase())}"><span class="chat-author">${h(message.Author)}</span><p>${h(message.Body)}</p><time>${h(fmtDateTime(message.CreatedAt))}</time></div>`,
        )
        .join('')}
    </div>
    <form class="chat-form" method="post" action="/staff/chat/${thread.ThreadID}">
      ${csrfField(ctx)}
      <input class="input" name="message" aria-label="Message" placeholder="Write the reply" required maxlength="500">
      <button class="btn btn-primary" type="submit">Reply</button>
    </form>
    <form method="post" action="/staff/chat/${thread.ThreadID}">
      ${csrfField(ctx)}
      <input type="hidden" name="close" value="1">
      <button class="btn btn-ghost btn-sm" type="submit">Close the conversation</button>
    </form>
  </div>`;
  return ctx.html(
    ui.staffLayout(ctx, {
      title: `Conversation #${thread.ThreadID}`,
      subtitle: thread.Name || 'Visitor',
      active: '/staff/chat',
      body,
      actions: '<a class="btn btn-ghost" href="/staff/chat">All conversations</a>',
    }),
  );
}

function staffChatReply(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const thread = db.prepare('SELECT * FROM ChatThread WHERE ThreadID = ?').get(Number(ctx.params.id));
  if (!thread) return ctx.notFound();
  const stamp = nowString();
  if (ctx.body && ctx.body.close) {
    db.prepare("UPDATE ChatThread SET Status = 'Closed', UpdatedAt = ? WHERE ThreadID = ?").run(stamp, thread.ThreadID);
    ctx.flash('success', 'Conversation closed.');
    return ctx.redirect('/staff/chat');
  }
  const text = String((ctx.body && ctx.body.message) || '').trim().slice(0, 500);
  if (text) {
    db.prepare('INSERT INTO ChatMessage (ThreadID, Author, Body, CreatedAt) VALUES (?, ?, ?, ?)').run(thread.ThreadID, 'Staff', text, stamp);
    db.prepare("UPDATE ChatThread SET Status = 'Answered', UpdatedAt = ? WHERE ThreadID = ?").run(stamp, thread.ThreadID);
  }
  return ctx.redirect(`/staff/chat/${thread.ThreadID}`);
}

/* ---------------------------------------------------------------------------
 * The staff desk for every request type
 * ------------------------------------------------------------------------- */

const REQUEST_TABLES = {
  stock: {
    table: 'StockAlert',
    key: 'AlertID',
    title: 'Stock alerts',
    statuses: ['Waiting', 'Notified', 'Closed'],
    sql: `SELECT s.*, b.Name AS BranchName FROM StockAlert s LEFT JOIN Branch b ON b.BranchID = s.BranchID ORDER BY s.AlertID DESC LIMIT 60`,
    row: (row) =>
      `<tr><td>${h(row.Name)}<br><span class="muted small">${ui.phoneText(row.Phone)}</span></td>
       <td>${h([row.Brand, row.Model].filter(Boolean).join(' ') || 'Any car')}<br><span class="muted small">${h([row.BodyType, row.BranchName].filter(Boolean).join(' · ') || 'Any branch')}</span></td>
       <td>${h(fmtDate(row.CreatedAt))}</td>`,
  },
  price: {
    table: 'PriceAlert',
    key: 'PriceAlertID',
    title: 'Price alerts',
    statuses: ['Watching', 'Notified', 'Cancelled'],
    sql: `SELECT p.*, c.Brand, c.Model, c.Price FROM PriceAlert p JOIN Car c ON c.CarID = p.CarID ORDER BY p.PriceAlertID DESC LIMIT 60`,
    row: (row) =>
      `<tr><td>${h(row.Brand)} ${h(row.Model)}<br><span class="muted small">${ui.phoneText(row.Phone)}</span></td>
       <td>${money(row.Price)}${row.TargetPrice ? `<br><span class="muted small">target ${money(row.TargetPrice)}</span>` : ''}</td>
       <td>${h(fmtDate(row.CreatedAt))}</td>`,
  },
  imports: {
    table: 'ImportRequest',
    key: 'ImportRequestID',
    title: 'Import requests',
    statuses: ['New', 'Quoted', 'Ordered', 'Closed'],
    sql: 'SELECT * FROM ImportRequest ORDER BY ImportRequestID DESC LIMIT 60',
    row: (row) =>
      `<tr><td>${h(row.Brand)} ${h(row.Model)}${row.ModelYear ? ` (${h(row.ModelYear)})` : ''}<br><span class="muted small">${h(row.Notes || '')}</span></td>
       <td>${h(row.Name)}<br><span class="muted small">${ui.phoneText(row.Phone)}</span></td>
       <td>${row.Budget ? money(row.Budget) : '—'}</td>`,
    /* 515: an import the shop ordered is a car on its way, and when it lands the
       stock list has to hear about it. The link opens the ordinary add-car form
       with what the request already knows, so the price and the branch are the
       desk's and the same checks run - the same shape as the trade-in (514). */
    extra: (row) =>
      row.Status === 'Ordered'
        ? `<a class="btn btn-ghost btn-sm" href="/staff/cars/new?fromImport=${row.ImportRequestID}">Add to stock</a>`
        : '',
  },
  tradeins: {
    table: 'TradeIn',
    key: 'TradeInID',
    title: 'Trade-in valuations',
    statuses: ['Estimated', 'Inspected', 'Accepted', 'Declined'],
    sql: 'SELECT * FROM TradeIn ORDER BY TradeInID DESC LIMIT 60',
    row: (row) =>
      `<tr><td>${h(row.Brand)} ${h(row.Model)} ${h(row.ModelYear)}<br><span class="muted small">${h(Number(row.Mileage).toLocaleString('en-US'))} km · ${h(row.Condition)}</span></td>
       <td>${money(row.OfferLow)} – ${money(row.OfferHigh)}</td>
       <td>${h(row.Name)}<br><span class="muted small">${ui.phoneText(row.Phone)}</span></td>`,
    /* 514: a valuation the shop accepted is a car it now owns. The link opens the
       ordinary add-car form with what the valuation already knows, so the desk
       fills the colour and the asking price and the stock list hears about it -
       one creation path, not a second one that skips the checks. */
    extra: (row) =>
      row.Status === 'Accepted'
        ? `<a class="btn btn-ghost btn-sm" href="/staff/cars/new?fromTradeIn=${row.TradeInID}">Add to stock</a>`
        : '',
  },
  finance: {
    table: 'FinanceApplication',
    key: 'FinanceID',
    title: 'Finance applications',
    statuses: ['Submitted', 'In review', 'Approved', 'Declined'],
    sql: `SELECT f.*, c.Brand, c.Model FROM FinanceApplication f LEFT JOIN Car c ON c.CarID = f.CarID ORDER BY f.FinanceID DESC LIMIT 60`,
    row: (row) =>
      `<tr><td>${h([row.Brand, row.Model].filter(Boolean).join(' ') || 'No car chosen')}<br><span class="muted small">${h(row.Employer || '')}</span></td>
       <td>${money(row.DownPayment)} down<br><span class="muted small">${h(String(Math.round(row.Months / 12)))} years · income ${money(row.MonthlyIncome)}</span></td>
       <td>${h(row.Name)}<br><span class="muted small">${ui.phoneText(row.Phone)}</span></td>`,
  },
};

function staffRequests(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const db = ctx.db;
  const tab = REQUEST_TABLES[ctx.query.tab] ? ctx.query.tab : 'stock';
  const config = REQUEST_TABLES[tab];
  const rows = db.prepare(config.sql).all();
  const tabs = Object.entries(REQUEST_TABLES)
    .map(([key, value]) => {
      const count = db.prepare(`SELECT COUNT(*) AS c FROM ${value.table}`).get().c;
      return `<a class="tab${key === tab ? ' is-active' : ''}" href="/staff/requests?tab=${key}">${h(value.title)} <span class="tab-count">${count}</span></a>`;
    })
    .join('');
  const table = rows.length
    ? `<div class="table-wrap"><table class="table data">
        <thead><tr><th>Request</th><th>Details</th><th>Customer</th><th>Status</th></tr></thead>
        <tbody>${rows
          .map(
            (row) => `${config.row(row).replace('</tr>', '')}
            <td><form class="inline-form" method="post" action="/staff/requests/${tab}/${row[config.key]}">
              ${csrfField(ctx)}
              <select class="input input-sm" name="status" aria-label="Request status">${config.statuses
                .map((status) => `<option value="${h(status)}"${status === row.Status ? ' selected' : ''}>${h(status)}</option>`)
                .join('')}</select>
              <button class="btn btn-ghost btn-sm" type="submit">Save</button>
            </form>${config.extra ? config.extra(row) : ''}</td></tr>`,
          )
          .join('')}</tbody></table></div>`
    : emptyState('Nothing here yet', 'Requests from customers appear on this tab as they arrive.');
  return ctx.html(
    ui.staffLayout(ctx, {
      title: 'Customer requests',
      subtitle: 'Alerts, imports, trade-ins and finance applications in one desk.',
      active: '/staff/requests',
      body: `<div class="tabs">${tabs}</div><div class="card">${table}</div>`,
    }),
  );
}

function staffRequestUpdate(ctx) {
  if (!isStaff(ctx)) return ctx.forbidden();
  const config = REQUEST_TABLES[ctx.params.kind];
  if (!config) return ctx.notFound();
  const status = String((ctx.body && ctx.body.status) || '');
  if (!config.statuses.includes(status)) {
    ctx.flash('error', 'Choose one of the listed statuses.');
    return ctx.redirect(`/staff/requests?tab=${ctx.params.kind}`);
  }
  ctx.db.prepare(`UPDATE ${config.table} SET Status = ? WHERE ${config.key} = ?`).run(status, Number(ctx.params.id));
  ctx.flash('success', 'Request updated.');
  return ctx.redirect(`/staff/requests?tab=${ctx.params.kind}`);
}

/* ---------------------------------------------------------------------------
 * Routes
 * ------------------------------------------------------------------------- */

module.exports = function registerEngage(app) {
  app.get('/notify-me', (ctx) => notifyMeForm(ctx));
  app.post('/notify-me', notifyMeSubmit);
  app.get('/import-request', (ctx) => importForm(ctx));
  app.post('/import-request', importSubmit);
  app.get('/trade-in', (ctx) => tradeInForm(ctx));
  app.post('/trade-in', tradeInSubmit);
  app.get('/finance', (ctx) => financeForm(ctx));
  app.post('/finance', financeSubmit);
  app.post('/price-alerts', priceAlertCreate);
  app.post('/price-alerts/:id/cancel', priceAlertCancel);
  app.get('/account/requests', myRequests);
  app.get('/chat', chatPage);
  app.post('/chat/messages', chatSend);
  // 170: the guard sits on the route, so a visitor who is not signed in is sent
  // to the login page instead of a 403 they cannot act on.
  app.get('/staff/requests', requireStaff(staffRequests));
  app.post('/staff/requests/:kind/:id', requireStaff(staffRequestUpdate));
  app.get('/staff/chat', requireStaff(staffChat));
  app.get('/staff/chat/:id', requireStaff(staffChatThread));
  app.post('/staff/chat/:id', requireStaff(staffChatReply));
};

module.exports.REQUEST_TABLES = REQUEST_TABLES;
module.exports.tradeInOffer = tradeInOffer;
