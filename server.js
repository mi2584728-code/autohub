'use strict';
/**
 * Auto Hub - Car Showroom Management System
 * Entry point: opens the SQLite database, builds the app and starts the HTTP server.
 *
 * Run:  npm start          -> http://localhost:3000
 *       node server.js --reset   -> wipe the database and re-seed the demo data
 */
const path = require('node:path');
const { openDatabase, resetDatabase } = require('./src/db');
const { App } = require('./src/app');
const { SessionStore } = require('./src/app');
const registerPublic = require('./src/routes/public');
const registerCustomer = require('./src/routes/customer');
const registerStaff = require('./src/routes/staff');
const registerAdmin = require('./src/routes/admin');
const registerOperations = require('./src/routes/operations');
const registerGrowth = require('./src/routes/growth');
const registerApi = require('./src/routes/api');
const registerEngage = require('./src/routes/engage');
const registerCommerce = require('./src/routes/commerce');
const registerBranch = require('./src/routes/branch');
const registerSeo = require('./src/routes/seo');
const registerInsights = require('./src/routes/insights');
const { startScheduler } = require('./src/backup');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

if (process.argv.includes('--reset')) {
  resetDatabase();
  console.log('Database reset and re-seeded.');
}

const db = openDatabase();
const sessions = new SessionStore();

const app = new App({
  db,
  sessions,
  publicDir: path.join(__dirname, 'public'),
});

// Each module registers its own routes on the shared router.
registerPublic(app);
registerCustomer(app);
registerStaff(app);
registerAdmin(app);
registerOperations(app);
registerGrowth(app);
registerApi(app);
registerEngage(app);
registerCommerce(app);
registerBranch(app);
registerSeo(app);
registerInsights(app);

const server = app.listen(PORT, HOST, () => {
  console.log('');
  console.log('  Auto Hub is running');
  console.log(`  http://localhost:${PORT}`);
  console.log('');
  console.log('  Demo logins');
  console.log('    Admin            admin@autohub.eg      / Admin@123');
  console.log('    Sales employee   karim@autohub.eg      / Sales@123');
  console.log('    Customer         customer@autohub.eg   / Customer@123');
  console.log('');
});

// If the port is taken, say so in plain words instead of printing a stack trace.
server.on('error', (error) => {
  if (error && error.code === 'EADDRINUSE') {
    console.error('');
    console.error(`  Port ${PORT} is already in use, so Auto Hub cannot start.`);
    console.error('  Auto Hub is probably already running - open it in your browser:');
    console.error(`  http://localhost:${PORT}`);
    console.error('  To start fresh, close the other window and try again.');
    console.error('');
    process.exit(1);
  }
  throw error;
});

// A backup every 24 hours while the app is running (approved extra 31).
startScheduler(db, { hours: 24, log: (message) => console.log(`  ${message}`) });

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
