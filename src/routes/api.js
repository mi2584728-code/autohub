'use strict';
/**
 * The REST API (approved extra 5).
 *
 * A JSON API over the same data the web interface uses, for a mobile client or
 * for an integration. Authentication is a bearer token from POST /api/token,
 * not the browser session cookie, so these routes skip the CSRF check: a
 * request that carries no ambient credentials cannot be forged by another site.
 *
 *   POST   /api/token              email + password -> { token }
 *   GET    /api                    the endpoint list
 *   GET    /api/cars               filters: status (Available, Reserved, Sold, In Maintenance or all),
 *                                  brand, model, q, branch, limit, offset
 *   GET    /api/cars/:id           one car with its photos
 *   POST   /api/cars               create (admin)
 *   PUT    /api/cars/:id           update (admin)
 *   DELETE /api/cars/:id           delete (admin, refused while a sale exists)
 *   GET    /api/branches           the branches
 *   GET    /api/sales              sales, branch-scoped for a sales employee
 *   GET    /api/test-drives        test drives, same scoping
 *   POST   /api/test-drives        book a test drive (customer)
 *   GET    /api/maintenance        service jobs
 *   GET    /api/reports/summary    the numbers behind the reports page
 */
const { CAR_STATUSES, API_ANY_STATUS, isCarStatus } = require('../statuses');
const { API_VERSION } = require('../api-version');
const crypto = require('node:crypto');
const { verifyPassword } = require('../auth');
const { refreshCarStatus, nowString, releaseExpiredHolds, driveConflict } = require('../cars');
const { logActivity } = require('../activity');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const tokens = new Map();

function issueToken(user) {
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, { ...user, expiresAt: Date.now() + TOKEN_TTL_MS });
  return token;
}

function currentUser(ctx) {
  const header = String((ctx.req && ctx.req.headers && ctx.req.headers.authorization) || '');
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const found = token ? tokens.get(token) : null;
  if (!found) return null;
  if (found.expiresAt < Date.now()) {
    tokens.delete(token);
    return null;
  }
  return found;
}

/* 330: a client that is still working does not have to ask for the password
   again. Presenting a valid token returns a fresh one and retires the old, so a
   long-running import keeps going while a stolen token still dies on time. */
function refreshToken(ctx) {
  const header = String((ctx.req && ctx.req.headers && ctx.req.headers.authorization) || '');
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const found = token ? tokens.get(token) : null;
  if (!found || found.expiresAt < Date.now()) {
    if (token) tokens.delete(token);
    return send(ctx, { error: 'unauthorized', message: 'That token is not valid. Get a new one from POST /api/token.' }, 401);
  }
  tokens.delete(token);
  const { expiresAt, ...user } = found;
  return send(ctx, {
    token: issueToken(user),
    role: user.role,
    name: user.name,
    expiresIn: TOKEN_TTL_MS / 1000,
  });
}

function guard(handler, roles) {
  return (ctx) => {
    const user = currentUser(ctx);
    if (!user) {
      return send(
        ctx,
        {
          error: 'unauthorized',
          message: 'Get a token from POST /api/token and send it as "Authorization: Bearer <token>".',
        },
        401,
      );
    }
    if (roles && !roles.includes(user.role)) {
      return send(ctx, { error: 'forbidden', message: `This endpoint needs one of: ${roles.join(', ')}.` }, 403);
    }
    ctx.apiUser = user;
    return handler(ctx);
  };
}

const bad = (ctx, message, status = 400) => send(ctx, { error: 'invalid_request', message }, status);
const num = (value) => (value === undefined || value === null || value === '' ? null : Number(value));

function carRow(row) {
  return {
    id: row.CarID,
    brand: row.Brand,
    model: row.Model,
    year: row.Year,
    colour: row.Color,
    price: row.Price,
    status: row.Status,
    branch: row.BranchName,
    branchId: row.BranchID,
    photo: row.PhotoUrl || null,
  };
}

/* ---------------------------------------------------------------- handlers */

/**
 * Idea 68: every answer says which version of the API produced it.
 *
 * Wrapping ctx.json in one helper means a new endpoint cannot forget the
 * stamp, and a client that pins a version finds the field on every reply.
 */
function send(ctx, body, status = 200) {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return ctx.json({ apiVersion: API_VERSION, ...body }, status);
  }
  return ctx.json(body, status);
}

function index(ctx) {
  return send(ctx, {
    name: 'Auto Hub API',
    apiVersion: API_VERSION,
    documentation: '/docs/api.md',
    authentication: 'POST /api/token with { "email": "...", "password": "..." }, then send Authorization: Bearer <token>.',
    endpoints: [
      { method: 'GET', path: '/api', auth: 'none', description: 'This list' },
      { method: 'POST', path: '/api/token', auth: 'none', description: 'Get a token' },
      { method: 'GET', path: '/api/cars', auth: 'none', description: `List cars (status: ${CAR_STATUSES.join(', ')} or ${API_ANY_STATUS}; brand, model, q, branch, limit, offset)` },
      { method: 'GET', path: '/api/cars/:id', auth: 'none', description: 'One car with its photos' },
      { method: 'POST', path: '/api/cars', auth: 'admin', description: 'Create a car' },
      { method: 'PUT', path: '/api/cars/:id', auth: 'admin', description: 'Update a car' },
      { method: 'DELETE', path: '/api/cars/:id', auth: 'admin', description: 'Delete a car' },
      { method: 'GET', path: '/api/branches', auth: 'none', description: 'List branches' },
      { method: 'GET', path: '/api/sales', auth: 'staff', description: 'List sales' },
      { method: 'GET', path: '/api/test-drives', auth: 'staff', description: 'List test drives' },
      { method: 'POST', path: '/api/test-drives', auth: 'customer', description: 'Book a test drive' },
      { method: 'GET', path: '/api/maintenance', auth: 'staff', description: 'List service jobs' },
      { method: 'GET', path: '/api/reports/summary', auth: 'staff', description: 'Sales, stock and service totals' },
    ],
  });
}

function token(ctx) {
  const email = String(ctx.body.email || '').trim().toLowerCase();
  const password = String(ctx.body.password || '');
  if (!email || !password) return bad(ctx, 'Send { "email": "...", "password": "..." }.');

  const staff = ctx.db
    .prepare(
      `SELECT e.EmployeeID AS id, e.Name AS name, e.Role AS role, e.BranchID AS branchId, sa.Password AS hash
       FROM StaffAccount sa JOIN Employee e ON e.EmployeeID = sa.EmployeeID
       WHERE lower(sa.Email) = ?`,
    )
    .get(email);
  if (staff && verifyPassword(password, staff.hash)) {
    const role = staff.role === 'Admin' ? 'admin' : 'sales';
    return send(ctx, {
      token: issueToken({ role, id: staff.id, name: staff.name, branchId: staff.branchId }),
      role,
      name: staff.name,
      expiresIn: TOKEN_TTL_MS / 1000,
    });
  }

  const customer = ctx.db
    .prepare('SELECT CustomerID AS id, Name AS name, Password AS hash FROM Customer WHERE lower(Email) = ?')
    .get(email);
  if (customer && verifyPassword(password, customer.hash)) {
    return send(ctx, {
      token: issueToken({ role: 'customer', id: customer.id, name: customer.name, branchId: null }),
      role: 'customer',
      name: customer.name,
      expiresIn: TOKEN_TTL_MS / 1000,
    });
  }

  return send(ctx, { error: 'invalid_credentials', message: 'Email or password is not correct.' }, 401);
}

function listCars(ctx) {
  // 99: an expired hold is released before the list is read, so an API client
  // never sees a car as Reserved after the timer that held it has run out.
  releaseExpiredHolds(ctx.db);
  const where = [];
  const params = [];
  const query = ctx.query;
  if (query.status && query.status !== API_ANY_STATUS) {
    // The status list is the one the pages use. An unknown value is a mistake
    // in the request, not an empty result set, so it comes back as a 400.
    if (!isCarStatus(query.status)) {
      return bad(ctx, `status must be one of: ${CAR_STATUSES.join(', ')}, or ${API_ANY_STATUS}`);
    }
    where.push('c.Status = ?');
    params.push(String(query.status));
  }
  if (query.brand) {
    where.push('c.Brand = ?');
    params.push(String(query.brand));
  }
  if (query.model) {
    where.push('c.Model LIKE ?');
    params.push(`%${String(query.model).slice(0, 40)}%`);
  }
  if (query.q) {
    const term = `%${String(query.q).slice(0, 60)}%`;
    where.push('(c.Brand LIKE ? OR c.Model LIKE ? OR c.Color LIKE ?)');
    params.push(term, term, term);
  }
  if (query.branch) {
    where.push('c.BranchID = ?');
    params.push(Number(query.branch));
  }
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
  const offset = Math.max(0, Number(query.offset) || 0);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = ctx.db
    .prepare(`SELECT COUNT(*) AS c FROM Car c JOIN Branch b ON b.BranchID = c.BranchID ${whereSql}`)
    .get(...params).c;
  const rows = ctx.db
    .prepare(
      `SELECT c.*, b.Name AS BranchName,
              (SELECT p.Url FROM CarPhoto p WHERE p.CarID = c.CarID ORDER BY p.IsPrimary DESC, p.SortOrder LIMIT 1) AS PhotoUrl
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       ${whereSql} ORDER BY c.CarID LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);
  return send(ctx, { count: rows.length, total, limit, offset, cars: rows.map(carRow) });
}

function getCar(ctx) {
  const row = ctx.db
    .prepare(
      `SELECT c.*, b.Name AS BranchName,
              (SELECT p.Url FROM CarPhoto p WHERE p.CarID = c.CarID ORDER BY p.IsPrimary DESC, p.SortOrder LIMIT 1) AS PhotoUrl
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?`,
    )
    .get(Number(ctx.params.id));
  if (!row) return send(ctx, { error: 'not_found', message: 'No car with that id.' }, 404);
  const photos = ctx.db
    .prepare('SELECT PhotoID AS id, Url AS url, Caption AS caption, IsPrimary AS isPrimary FROM CarPhoto WHERE CarID = ? ORDER BY IsPrimary DESC, SortOrder')
    .all(row.CarID);
  const history = ctx.db
    .prepare('SELECT MaintenanceID AS id, ServiceDate AS date, Description AS description, Cost AS cost FROM Maintenance WHERE CarID = ? ORDER BY ServiceDate DESC')
    .all(row.CarID);
  return send(ctx, { car: carRow(row), photos, serviceHistory: history });
}

function carFields(ctx) {
  const body = ctx.body || {};
  const brand = String(body.brand || '').trim();
  const model = String(body.model || '').trim();
  const year = Number(body.year);
  const colour = String(body.colour || body.color || '').trim();
  const price = Number(body.price);
  const branchId = Number(body.branchId || body.branch);
  if (!brand || !model) return { error: 'brand and model are required.' };
  if (!Number.isInteger(year) || year < 1950 || year > 2100) return { error: 'year must be a four digit year between 1950 and 2100.' };
  if (!colour) return { error: 'colour is required.' };
  if (!Number.isFinite(price) || price <= 0) return { error: 'price must be a positive number.' };
  const branch = ctx.db.prepare('SELECT BranchID FROM Branch WHERE BranchID = ?').get(branchId);
  if (!branch) return { error: 'branchId must be an existing branch.' };
  return { value: { brand, model, year, colour, price, branchId } };
}

function createCar(ctx) {
  const parsed = carFields(ctx);
  if (parsed.error) return bad(ctx, parsed.error);
  const { brand, model, year, colour, price, branchId } = parsed.value;
  const info = ctx.db
    .prepare('INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(brand, model, year, colour, price, 'Available', branchId);
  const id = Number(info.lastInsertRowid);
  logActivity(ctx.db, {
    actorType: 'api',
    actorId: ctx.apiUser.id,
    actorName: ctx.apiUser.name,
    action: 'api_car_create',
    details: `${brand} ${model} (#${id})`,
  });
  return send(ctx, { car: carRow(ctx.db.prepare('SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?').get(id)) }, 201);
}

function updateCar(ctx) {
  const id = Number(ctx.params.id);
  const existing = ctx.db.prepare('SELECT * FROM Car WHERE CarID = ?').get(id);
  if (!existing) return send(ctx, { error: 'not_found', message: 'No car with that id.' }, 404);
  const parsed = carFields(ctx);
  if (parsed.error) return bad(ctx, parsed.error);
  const { brand, model, year, colour, price, branchId } = parsed.value;
  ctx.db
    .prepare('UPDATE Car SET Brand = ?, Model = ?, Year = ?, Color = ?, Price = ?, BranchID = ? WHERE CarID = ?')
    .run(brand, model, year, colour, price, branchId, id);
  refreshCarStatus(ctx.db, id);
  logActivity(ctx.db, {
    actorType: 'api',
    actorId: ctx.apiUser.id,
    actorName: ctx.apiUser.name,
    action: 'api_car_update',
    details: `#${id} ${brand} ${model}`,
  });
  return send(ctx, { car: carRow(ctx.db.prepare('SELECT c.*, b.Name AS BranchName FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?').get(id)) });
}

function deleteCar(ctx) {
  const id = Number(ctx.params.id);
  const existing = ctx.db.prepare('SELECT * FROM Car WHERE CarID = ?').get(id);
  if (!existing) return send(ctx, { error: 'not_found', message: 'No car with that id.' }, 404);
  const sale = ctx.db.prepare('SELECT SaleID FROM LiveSale WHERE CarID = ?').get(id);
  if (sale) {
    return send(ctx, { error: 'conflict', message: 'This car has a sale, so it cannot be deleted. Cancel the sale first.' }, 409);
  }
  ctx.db.prepare('DELETE FROM CarPhoto WHERE CarID = ?').run(id);
  ctx.db.prepare('DELETE FROM Car WHERE CarID = ?').run(id);
  logActivity(ctx.db, {
    actorType: 'api',
    actorId: ctx.apiUser.id,
    actorName: ctx.apiUser.name,
    action: 'api_car_delete',
    details: `#${id} ${existing.Brand} ${existing.Model}`,
  });
  return send(ctx, { deleted: true, id });
}

function branches(ctx) {
  const rows = ctx.db
    .prepare(
      `SELECT b.BranchID AS id, b.Name AS name, b.Location AS location, b.Phone AS phone,
              (SELECT COUNT(*) FROM Car c WHERE c.BranchID = b.BranchID) AS cars
       FROM Branch b ORDER BY b.Name`,
    )
    .all();
  return send(ctx, { count: rows.length, branches: rows });
}

function sales(ctx) {
  const user = ctx.apiUser;
  const scope = user.role === 'sales' ? 'WHERE c.BranchID = ?' : '';
  const params = user.role === 'sales' ? [user.branchId] : [];
  const rows = ctx.db
    .prepare(
      `SELECT s.SaleID AS id, s.SaleDate AS date, s.Amount AS amount, s.PaymentMethod AS paymentMethod,
              cu.Name AS customer, e.Name AS employee, b.Name AS branch,
              (c.Brand || ' ' || c.Model || ' ' || c.Year) AS car
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID
       JOIN Employee e ON e.EmployeeID = s.EmployeeID
       ${scope} ORDER BY s.SaleDate DESC`,
    )
    .all(...params);
  const revenue = rows.reduce((sum, row) => sum + row.amount, 0);
  return send(ctx, { count: rows.length, revenue, sales: rows });
}

function testDrives(ctx) {
  const user = ctx.apiUser;
  const scope = user.role === 'sales' ? 'WHERE c.BranchID = ?' : '';
  const params = user.role === 'sales' ? [user.branchId] : [];
  const rows = ctx.db
    .prepare(
      `SELECT t.TestDriveID AS id, t.DriveDate AS date, t.Status AS status,
              cu.Name AS customer, (c.Brand || ' ' || c.Model) AS car, b.Name AS branch
       FROM TestDrive t
       JOIN Car c ON c.CarID = t.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Customer cu ON cu.CustomerID = t.CustomerID
       ${scope} ORDER BY t.DriveDate DESC`,
    )
    .all(...params);
  return send(ctx, { count: rows.length, testDrives: rows });
}

function bookTestDrive(ctx) {
  const user = ctx.apiUser;
  const carId = Number(ctx.body.carId);
  const date = String(ctx.body.date || '').trim();
  if (!carId) return bad(ctx, 'carId is required.');
  if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2})?$/.test(date)) {
    return bad(ctx, 'date must look like 2026-12-20 or "2026-12-20 11:00".');
  }
  const car = ctx.db.prepare('SELECT * FROM Car WHERE CarID = ?').get(carId);
  if (!car) return send(ctx, { error: 'not_found', message: 'No car with that id.' }, 404);
  if (car.Status !== 'Available') {
    return send(ctx, { error: 'conflict', message: `That car is ${car.Status} and cannot be booked.` }, 409);
  }
  const when = date.length === 10 ? `${date} 10:00` : date.replace('T', ' ');
  // 136: the same rule as the site: one car, one drive at a time.
  const clash = driveConflict(ctx.db, { carId, customerId: user.id, when });
  if (clash) {
    const message = clash.kind === 'car'
      ? `That car is already booked for a test drive at ${clash.when}.`
      : `You already have a test drive at ${clash.when}.`;
    return send(ctx, { error: 'conflict', message }, 409);
  }
  const info = ctx.db
    .prepare('INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)')
    .run(carId, user.id, when, 'Pending');
  refreshCarStatus(ctx.db, carId);
  return send(ctx, { testDrive: { id: Number(info.lastInsertRowid), carId, date: when, status: 'Pending' } }, 201);
}

function maintenance(ctx) {
  const rows = ctx.db
    .prepare(
      `SELECT m.MaintenanceID AS id, m.ServiceDate AS date, m.Description AS description, m.Cost AS cost,
              COALESCE(s.Status, 'Scheduled') AS status,
              cu.Name AS customer, (c.Brand || ' ' || c.Model) AS car, b.Name AS branch
       FROM Maintenance m
       LEFT JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
       JOIN Car c ON c.CarID = m.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Customer cu ON cu.CustomerID = m.CustomerID
       ORDER BY m.ServiceDate DESC`,
    )
    .all();
  return send(ctx, { count: rows.length, maintenance: rows });
}

function summary(ctx) {
  const user = ctx.apiUser;
  const scope = user.role === 'sales' ? 'WHERE c.BranchID = ?' : '';
  const params = user.role === 'sales' ? [user.branchId] : [];
  const totals = ctx.db
    .prepare(
      `SELECT COUNT(*) AS sales, COALESCE(SUM(s.Amount), 0) AS revenue
       FROM LiveSale s JOIN Car c ON c.CarID = s.CarID ${scope}`,
    )
    .get(...params);
  const stock = ctx.db
    .prepare(
      `SELECT COUNT(*) AS cars,
              SUM(CASE WHEN c.Status = 'Available' THEN 1 ELSE 0 END) AS available,
              COALESCE(SUM(c.Price), 0) AS value
       FROM Car c ${scope}`,
    )
    .get(...params);
  const byBranch = ctx.db
    .prepare(
      `SELECT b.Name AS branch, COUNT(s.SaleID) AS sales, COALESCE(SUM(s.Amount), 0) AS revenue
       FROM Branch b
       LEFT JOIN Car c ON c.BranchID = b.BranchID
       LEFT JOIN LiveSale s ON s.CarID = c.CarID
       ${user.role === 'sales' ? 'WHERE b.BranchID = ?' : ''}
       GROUP BY b.BranchID, b.Name ORDER BY revenue DESC`,
    )
    .all(...params);
  return send(ctx, {
    generatedAt: nowString(),
    sales: totals.sales,
    revenue: totals.revenue,
    cars: stock.cars,
    carsAvailable: stock.available,
    stockValue: stock.value,
    byBranch,
  });
}

/* -------------------------------------------------------------- registration */

function health(ctx) {
  const startedAt = Date.now();
  let database = { ok: false };
  try {
    const row = ctx.db.prepare('SELECT COUNT(*) AS cars FROM Car').get();
    const staff = ctx.db.prepare('SELECT COUNT(*) AS people FROM StaffAccount').get();
    database = {
      ok: true,
      cars: Number(row.cars),
      staff: Number(staff.people),
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    database = { ok: false, message: 'The database could not be read.' };
  }
  const body = {
    status: database.ok ? 'ok' : 'degraded',
    uptimeSeconds: Math.round(process.uptime()),
    database,
  };
  return send(ctx, body, database.ok ? 200 : 503);
}

module.exports = function registerApi(app) {
  /**
   * Idea 75: a health check that looks at the database, not just at the process.
   *
   * A web service can be up while the file behind it is unreadable - a locked
   * database, a half-written migration, a full disk. This answers 503 when the
   * database cannot be read, so a monitor sees the difference between "the app
   * is running" and "the app can serve a page".
   */
  app.get('/health', health);

  app.get('/api', index);
  app.post('/api/token', token);
  app.post('/api/token/refresh', refreshToken);

  app.get('/api/cars', listCars);
  app.get('/api/cars/:id', getCar);
  app.post('/api/cars', guard(createCar, ['admin']));
  app.put('/api/cars/:id', guard(updateCar, ['admin']));
  app.delete('/api/cars/:id', guard(deleteCar, ['admin']));

  app.get('/api/branches', branches);
  app.get('/api/sales', guard(sales, ['admin', 'sales']));
  app.get('/api/test-drives', guard(testDrives, ['admin', 'sales']));
  app.post('/api/test-drives', guard(bookTestDrive, ['customer']));
  app.get('/api/maintenance', guard(maintenance, ['admin', 'sales']));
  app.get('/api/reports/summary', guard(summary, ['admin', 'sales']));
};

module.exports.tokens = tokens;
