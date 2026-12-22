'use strict';
/**
 * Reports, and the two export formats.
 *
 * Every report is defined once here as a title, a list of columns and a query.
 * The staff page renders it as a table, the Excel export writes the same rows
 * with src/xlsx.js, and the PDF export lays them out with src/pdf.js, so the
 * three can never drift apart.
 *
 * The PDF writer prints Latin text only (it uses the built-in Helvetica font),
 * so an exported PDF is in English even when the console is in Arabic. The
 * Excel file carries the same columns, and the on-screen table follows the
 * chosen language.
 */
const { PdfDoc } = require('./pdf');
const { buildWorkbook } = require('./xlsx');
const { driveStatusLabel } = require('./statuses');
const time = require('./time');

/* The day a report is dated, in Cairo, from the one module that knows the zone. */
const today = () => time.today();

/* ---------------------------------------------------------------------------
 * Report definitions
 * ------------------------------------------------------------------------- */

const REPORTS = {
  sales: {
    title: 'Sales',
    description: 'Every sale, with the car, the customer, the employee and the branch.',
    columns: ['Sale #', 'Date', 'Car', 'Customer', 'Sales employee', 'Branch', 'Amount (EGP)', 'Payment'],
    query: (db) =>
      db
        .prepare(
          `SELECT s.SaleID, s.SaleDate, c.Brand || ' ' || c.Model AS Car, cu.Name AS Customer,
                  e.Name AS Employee, b.Name AS Branch, s.Amount, s.PaymentMethod
           FROM Sale s
           JOIN Car c ON c.CarID = s.CarID
           JOIN Customer cu ON cu.CustomerID = s.CustomerID
           JOIN Employee e ON e.EmployeeID = s.EmployeeID
           JOIN Branch b ON b.BranchID = c.BranchID
           WHERE s.VoidedAt IS NULL
           ORDER BY s.SaleDate DESC`,
        )
        .all()
        .map((row) => [row.SaleID, String(row.SaleDate).slice(0, 10), row.Car, row.Customer, row.Employee, row.Branch, Number(row.Amount), row.PaymentMethod]),
  },
  inventory: {
    title: 'Inventory',
    description: 'What is on the floor right now, how long it has been there and what it cost.',
    columns: ['Car #', 'Brand', 'Model', 'Year', 'Body', 'Fuel', 'Price (EGP)', 'Status', 'Branch', 'Arrived', 'Days in stock'],
    query: (db) =>
      db
        .prepare(
          `SELECT c.CarID, c.Brand, c.Model, c.Year, sp.BodyType, sp.Fuel, c.Price, c.Status, b.Name AS Branch,
                  i.ArrivedAt, CAST(julianday('now') - julianday(i.ArrivedAt) AS INTEGER) AS Days
           FROM Car c
           JOIN Branch b ON b.BranchID = c.BranchID
           LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
           LEFT JOIN CarIntake i ON i.CarID = c.CarID
           ORDER BY Days DESC, c.CarID`,
        )
        .all()
        .map((row) => [row.CarID, row.Brand, row.Model, row.Year, row.BodyType || '', row.Fuel || '', Number(row.Price), row.Status, row.Branch, String(row.ArrivedAt || '').slice(0, 10), row.Days]),
  },
  testdrives: {
    title: 'Test drives',
    description: 'Booked, confirmed and completed test drives.',
    columns: ['Drive #', 'When', 'Car', 'Customer', 'Branch', 'Status'],
    query: (db) =>
      db
        .prepare(
          `SELECT t.TestDriveID, t.DriveDate, c.Brand || ' ' || c.Model AS Car, cu.Name AS Customer, b.Name AS Branch, t.Status
           FROM TestDrive t
           JOIN Car c ON c.CarID = t.CarID
           JOIN Customer cu ON cu.CustomerID = t.CustomerID
           JOIN Branch b ON b.BranchID = c.BranchID
           ORDER BY t.DriveDate DESC`,
        )
        .all()
        .map((row) => [row.TestDriveID, row.DriveDate, row.Car, row.Customer, row.Branch, driveStatusLabel(row.Status)]),
  },
  profit: {
    title: 'Profit per car',
    description: 'Sale price against what the car cost the showroom. A car with no recorded cost shows no profit rather than a guess.',
    columns: ['Sale #', 'Car', 'Branch', 'Sold', 'Sale price (EGP)', 'Cost (EGP)', 'Profit (EGP)', 'Margin %'],
    /* 238 and 239: the cost has to be a recorded figure. This report used to
       fall back to 88% of the list price when no intake cost existed, which
       printed a confident profit for a car whose cost nobody knew. A missing
       cost now prints as "not recorded" and the two derived columns stay
       empty, because a margin on an invented cost is worse than a blank. */
    query: (db) =>
      db
        .prepare(
          `SELECT s.SaleID, c.Brand || ' ' || c.Model AS Car, b.Name AS Branch, s.SaleDate, s.Amount,
                  i.Cost AS Cost
           FROM Sale s
           JOIN Car c ON c.CarID = s.CarID
           JOIN Branch b ON b.BranchID = c.BranchID
           LEFT JOIN CarIntake i ON i.CarID = c.CarID
           WHERE s.VoidedAt IS NULL
           ORDER BY s.SaleDate DESC`,
        )
        .all()
        .map((row) => {
          const amount = Math.round(Number(row.Amount));
          if (row.Cost === null || row.Cost === undefined) {
            return [row.SaleID, row.Car, row.Branch, String(row.SaleDate).slice(0, 10), amount, 'Not recorded', '', ''];
          }
          const cost = Math.round(Number(row.Cost));
          const profit = amount - cost;
          return [
            row.SaleID,
            row.Car,
            row.Branch,
            String(row.SaleDate).slice(0, 10),
            amount,
            cost,
            profit,
            Number(((profit / (amount || 1)) * 100).toFixed(1)),
          ];
        }),
  },
  turnover: {
    title: 'Inventory turnover',
    description: 'Units sold in the last year against the average stock held, per branch.',
    columns: ['Branch', 'Sold (12 months)', 'In stock now', 'Turnover ratio'],
    query: (db) =>
      db
        .prepare(
          `SELECT b.Name AS Branch,
                  (SELECT COUNT(*) FROM LiveSale s JOIN Car c2 ON c2.CarID = s.CarID
                    WHERE c2.BranchID = b.BranchID AND s.SaleDate >= date('now', '-365 day')) AS Sold,
                  (SELECT COUNT(*) FROM Car c3 WHERE c3.BranchID = b.BranchID) AS InStock
           FROM Branch b ORDER BY b.BranchID`,
        )
        .all()
        .map((row) => [row.Branch, row.Sold, row.InStock, Number((row.Sold / Math.max(1, row.InStock)).toFixed(2))]),
  },
  deadstock: {
    title: 'Dead stock',
    description: 'Cars that have sat in the showroom for more than 90 days.',
    columns: ['Car #', 'Car', 'Branch', 'Price (EGP)', 'Arrived', 'Days in stock'],
    query: (db) =>
      db
        .prepare(
          `SELECT c.CarID, c.Brand || ' ' || c.Model AS Car, b.Name AS Branch, c.Price, i.ArrivedAt,
                  CAST(julianday('now') - julianday(i.ArrivedAt) AS INTEGER) AS Days
           FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
           LEFT JOIN CarIntake i ON i.CarID = c.CarID
           WHERE c.Status = 'Available'
             AND i.ArrivedAt IS NOT NULL
             AND julianday('now') - julianday(i.ArrivedAt) > 90
           ORDER BY Days DESC LIMIT 200`,
        )
        .all()
        .map((row) => [row.CarID, row.Car, row.Branch, Number(row.Price), String(row.ArrivedAt).slice(0, 10), row.Days]),
  },
  /* 243 and 244: the two gaps a customer notices first. A car with no photo
     shows the placeholder artwork instead of the car, and a car with no price
     cannot be listed for sale at all. Both reports read the cars still on the
     floor, so the list is work to do rather than history. */
  nophoto: {
    title: 'Cars with no photo',
    description: 'Cars on the floor with no photo uploaded, the 500 that have waited longest first.',
    columns: ['Car #', 'Car', 'Branch', 'Status', 'Price (EGP)', 'Arrived', 'Days in stock'],
    query: (db) =>
      db
        .prepare(
          `SELECT c.CarID, c.Brand || ' ' || c.Model AS Car, b.Name AS Branch, c.Status, c.Price, i.ArrivedAt,
                  CAST(julianday('now') - julianday(i.ArrivedAt) AS INTEGER) AS Days
           FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
           LEFT JOIN CarIntake i ON i.CarID = c.CarID
           WHERE c.DeletedAt IS NULL AND c.Status <> 'Sold'
             AND NOT EXISTS (SELECT 1 FROM CarPhoto p WHERE p.CarID = c.CarID)
           ORDER BY Days DESC NULLS LAST, c.CarID LIMIT 500`,
        )
        .all()
        .map((row) => [row.CarID, row.Car, row.Branch, row.Status, Number(row.Price), row.ArrivedAt ? String(row.ArrivedAt).slice(0, 10) : 'Not recorded', row.Days === null ? 'Not recorded' : row.Days]),
  },
  noprice: {
    title: 'Cars with no price',
    description: 'Cars on the floor whose price is still zero, the 500 that have waited longest first.',
    columns: ['Car #', 'Car', 'Branch', 'Status', 'Arrived', 'Days in stock'],
    query: (db) =>
      db
        .prepare(
          `SELECT c.CarID, c.Brand || ' ' || c.Model AS Car, b.Name AS Branch, c.Status, i.ArrivedAt,
                  CAST(julianday('now') - julianday(i.ArrivedAt) AS INTEGER) AS Days
           FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
           LEFT JOIN CarIntake i ON i.CarID = c.CarID
           WHERE c.DeletedAt IS NULL AND c.Status <> 'Sold' AND (c.Price IS NULL OR c.Price = 0)
           ORDER BY Days DESC NULLS LAST, c.CarID LIMIT 500`,
        )
        .all()
        .map((row) => [row.CarID, row.Car, row.Branch, row.Status, row.ArrivedAt ? String(row.ArrivedAt).slice(0, 10) : 'Not recorded', row.Days === null ? 'Not recorded' : row.Days]),
  },
  /* 245: a customer with no phone number cannot be called back about a car, so
     the gap is a work item. Phone is NOT NULL in the table, so "missing" means
     empty or only spaces - which a form can still produce. */
  nophone: {
    title: 'Customers with no phone',
    description: 'Customers whose phone number is empty, so nobody can call them back about a car.',
    columns: ['Customer #', 'Name', 'Email'],
    query: (db) =>
      db
        .prepare(
          `SELECT CustomerID, Name, Email
           FROM Customer
           WHERE Phone IS NULL OR TRIM(Phone) = ''
           ORDER BY CustomerID DESC LIMIT 500`,
        )
        .all()
        .map((row) => [row.CustomerID, row.Name, row.Email]),
  },
  /* 256: what each member of staff did on each day. The log stores a UTC time,
     so the day is worked out in Cairo before grouping - a save at 00:30 belongs
     to the new day, which is the one the manager reading it counts. */
  staffactivity: {
    title: 'Staff activity per day',
    description: 'How many actions each member of staff recorded on each day, newest first, over the last 90 days.',
    columns: ['Day', 'Staff member', 'Actions', 'What they did'],
    query: (db) => {
      const rows = db
        .prepare(
          `SELECT ActorName, Action, CreatedAt
           FROM ActivityLog
           WHERE ActorType = 'employee' AND CreatedAt >= datetime('now', '-90 day')
           ORDER BY CreatedAt DESC`,
        )
        .all();
      const byDay = new Map();
      for (const row of rows) {
        const day = time.isoDate(row.CreatedAt);
        const who = row.ActorName || 'System';
        const key = `${day}|${who}`;
        const entry = byDay.get(key) || { day, who, actions: 0, what: new Set() };
        entry.actions += 1;
        entry.what.add(row.Action);
        byDay.set(key, entry);
      }
      return [...byDay.values()]
        .sort((a, b) => (a.day === b.day ? b.actions - a.actions : a.day < b.day ? 1 : -1))
        .slice(0, 500)
        .map((entry) => [entry.day, entry.who, entry.actions, [...entry.what].sort().join(', ')]);
    },
  },
  /* 258: the emails that have failed to log in. The table keeps a counter per
     email rather than a list of attempts, so this report can say how many times
     and since when, and whether the door is shut - not which password was
     tried. An email that has never failed is left out. */
  failedlogins: {
    title: 'Failed logins',
    description: 'Emails that have failed to sign in, most failures first, with the time the first one came and whether the door is shut.',
    columns: ['Email', 'Failures', 'First failure', 'Locked until'],
    query: (db) =>
      db
        .prepare(
          `SELECT Email, Fails, FirstAt, LockedUntil
           FROM LoginAttempt
           WHERE Fails > 0
           ORDER BY Fails DESC, FirstAt DESC
           LIMIT 500`,
        )
        .all()
        .map((row) => [row.Email, Number(row.Fails), String(row.FirstAt).slice(0, 16), row.LockedUntil ? String(row.LockedUntil).slice(0, 16) : 'Not locked']),
  },
  requests: {
    title: 'Customer requests',
    description: 'Alerts, import requests, trade-ins and finance applications in one list.',
    columns: ['Type', 'Customer', 'Phone', 'Detail', 'Status', 'Received'],
    query: (db) => {
      const rows = [];
      for (const row of db.prepare('SELECT * FROM StockAlert').all()) {
        rows.push(['Stock alert', row.Name, row.Phone, [row.Brand, row.Model].filter(Boolean).join(' ') || 'Any car', row.Status, row.CreatedAt]);
      }
      for (const row of db.prepare('SELECT p.*, c.Brand, c.Model FROM PriceAlert p JOIN Car c ON c.CarID = p.CarID').all()) {
        rows.push(['Price alert', '—', row.Phone, `${row.Brand} ${row.Model}`, row.Status, row.CreatedAt]);
      }
      for (const row of db.prepare('SELECT * FROM ImportRequest').all()) {
        rows.push(['Import request', row.Name, row.Phone, `${row.Brand} ${row.Model}`, row.Status, row.CreatedAt]);
      }
      for (const row of db.prepare('SELECT * FROM TradeIn').all()) {
        rows.push(['Trade-in', row.Name, row.Phone, `${row.Brand} ${row.Model} ${row.ModelYear}`, row.Status, row.CreatedAt]);
      }
      for (const row of db.prepare('SELECT * FROM FinanceApplication').all()) {
        rows.push(['Finance application', row.Name, row.Phone, `${row.DownPayment} down / ${row.Months} months`, row.Status, row.CreatedAt]);
      }
      return rows.map((row) => [row[0], row[1], row[2], row[3], row[4], String(row[5] || '').slice(0, 16)]);
    },
  },
};

function getReport(db, key) {
  const report = REPORTS[key];
  if (!report) return null;
  return { key, title: report.title, description: report.description, columns: report.columns, rows: report.query(db) };
}

function listReports() {
  return Object.entries(REPORTS).map(([key, report]) => ({ key, title: report.title, description: report.description }));
}

/* ---------------------------------------------------------------------------
 * Excel and PDF
 * ------------------------------------------------------------------------- */

function toXlsx(report) {
  const widths = report.columns.map((column) => Math.min(34, Math.max(12, column.length + 6)));
  return buildWorkbook({
    title: `${report.title} ${today()}`,
    columns: report.columns,
    rows: report.rows,
    widths,
  });
}

function toPdf(report) {
  const doc = new PdfDoc();
  doc.text('Auto Hub', 48, 58, { size: 20, bold: true });
  doc.text(report.title, 48, 84, { size: 15, bold: true });
  doc.text(report.description, 48, 104, { size: 9 });
  doc.text(`Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · ${report.rows.length} rows`, 48, 120, { size: 9 });
  doc.line(48, 130, 548, 130);

  // Column widths follow the header text; the page is 595 points wide, so the
  // widest column is trimmed until the row fits inside the margins.
  let widths = report.columns.map((column) => Math.max(46, Math.min(150, column.length * 5.2 + 16)));
  const available = 500;
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total > available) widths = widths.map((width) => Math.floor((width / total) * available));

  let y = 148;
  const header = doc.resolveRow(report.columns, { gap: 6 });
  doc.row(header, y, { size: 8, bold: true });
  y += 16;
  for (const row of report.rows.slice(0, 620)) {
    if (y > 790) {
      doc.text('... continued in the Excel export', 48, y, { size: 8 });
      break;
    }
    const cells = row.map((value) =>
      typeof value === 'number' ? value.toLocaleString('en-US') : String(value === null || value === undefined ? '' : value),
    );
    doc.row(doc.resolveRow(cells, { gap: 6 }), y, { size: 8 });
    y += 13;
  }
  doc.text('Auto Hub - car showroom management system', 48, 812, { size: 8 });
  return doc.build();
}

module.exports = { REPORTS, getReport, listReports, toXlsx, toPdf };
