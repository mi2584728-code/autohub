#!/usr/bin/env node
/**
 * 450: seed a demo database from a JSON file.
 *
 * The seeded showroom is fixed in src/seed.js, which is right for the demo and
 * wrong for showing the app to somebody with their own stock. This reads a small
 * JSON file and puts branches and cars into a database - the same tables the app
 * reads, so nothing else has to know.
 *
 *   node scripts/seed-json.mjs --file showroom.json
 *   node scripts/seed-json.mjs --file showroom.json --db /tmp/demo.db --dry-run
 *
 * The file looks like this, and only name is required on a branch:
 *
 *   {
 *     "branches": [{ "name": "Alexandria", "location": "Smouha", "phone": "03 425 7788" }],
 *     "cars": [{ "brand": "Toyota", "model": "Corolla", "year": 2024, "price": 1150000,
 *                "color": "White", "branch": "Alexandria", "mileage": 12000 }]
 *   }
 *
 * A car that is already there - same brand, model, year and branch - is skipped
 * rather than added twice, so running it again is safe. Every row goes in inside
 * one transaction: a file with a bad entry writes nothing at all, and says which
 * entry was wrong.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.findIndex((arg) => arg === `--${name}` || arg.startsWith(`--${name}=`));
  if (at < 0) return '';
  if (args[at].includes('=')) return args[at].slice(args[at].indexOf('=') + 1);
  const next = args[at + 1];
  return next && !next.startsWith('--') ? next : '';
};
const has = (name) => args.includes(`--${name}`);

const file = flag('file');
if (!file || has('help')) {
  console.log('Usage: node scripts/seed-json.mjs --file <showroom.json> [--db <path>] [--dry-run]');
  process.exit(file ? 0 : 2);
}

let data;
try {
  data = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
} catch (error) {
  console.error(`Could not read ${file}: ${error.message}`);
  process.exit(1);
}

/** Every problem in the file, so one run reports all of them. */
const problems = [];
const branches = Array.isArray(data.branches) ? data.branches : [];
const cars = Array.isArray(data.cars) ? data.cars : [];
if (!Array.isArray(data.cars)) problems.push('the file has no "cars" list');

branches.forEach((branch, i) => {
  if (!branch || typeof branch.name !== 'string' || !branch.name.trim()) problems.push(`branches[${i}] has no name`);
});

const TEXT = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
cars.forEach((car, i) => {
  const where = `cars[${i}]`;
  if (!car || typeof car !== 'object') return problems.push(`${where} is not an object`);
  for (const key of ['brand', 'model', 'color']) if (!TEXT(car[key])) problems.push(`${where} has no ${key}`);
  const year = Number(car.year);
  if (!Number.isInteger(year) || year < 1950 || year > 2100) problems.push(`${where} has a year of "${car.year}", which is not between 1950 and 2100`);
  const price = Number(car.price);
  if (!Number.isFinite(price) || price < 0) problems.push(`${where} has a price of "${car.price}"`);
  if (car.mileage !== undefined && car.mileage !== null && (!Number.isFinite(Number(car.mileage)) || Number(car.mileage) < 0)) {
    problems.push(`${where} has a mileage of "${car.mileage}"`);
  }
  if (car.status && !['Available', 'Reserved', 'Sold', 'In Maintenance'].includes(car.status)) {
    problems.push(`${where} has a status of "${car.status}"`);
  }
  if (car.branch && !branches.some((branch) => TEXT(branch && branch.name) === TEXT(car.branch))) {
    problems.push(`${where} names the branch "${car.branch}", which is not in the file's branches`);
  }
});

if (problems.length) {
  console.error(`Nothing was written. ${problems.length} problem${problems.length === 1 ? '' : 's'} in ${file}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// The database path is read once, when src/db.js loads, so --db has to be in the
// environment before that require or the script would quietly use the app's own file.
if (flag('db')) process.env.AUTOHUB_DB = path.resolve(flag('db'));
const { openDatabase } = require('../src/db.js');
const db = openDatabase({ quiet: true });

const findBranch = db.prepare('SELECT BranchID FROM Branch WHERE Name = ?');
const insertBranch = db.prepare('INSERT INTO Branch (Name, Location, Phone, DeliveryDays) VALUES (?, ?, ?, ?)');
const findCar = db.prepare('SELECT CarID FROM Car WHERE Brand = ? AND Model = ? AND Year = ? AND BranchID = ? AND DeletedAt IS NULL');
const insertCar = db.prepare(
  `INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID, ArrivalDate, Mileage, Plate, PlateCountry)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);

let addedBranches = 0;
let addedCars = 0;
let skipped = 0;
const dryRun = has('dry-run');
db.exec('BEGIN');
try {
  for (const branch of branches) {
    const name = TEXT(branch.name);
    if (findBranch.get(name)) continue;
    insertBranch.run(name, TEXT(branch.location) || name, TEXT(branch.phone) || '', Number(branch.deliveryDays) || 7);
    addedBranches += 1;
  }
  for (const car of cars) {
    const branchName = TEXT(car.branch);
    const branch = branchName
      ? findBranch.get(branchName)
      : db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID LIMIT 1').get();
    if (!branch) throw new Error(`there is no branch to put ${car.brand} ${car.model} in`);
    const brand = TEXT(car.brand);
    const model = TEXT(car.model);
    const year = Number(car.year);
    if (findCar.get(brand, model, year, branch.BranchID)) {
      skipped += 1;
      continue;
    }
    insertCar.run(
      brand,
      model,
      year,
      TEXT(car.color),
      Number(car.price),
      TEXT(car.status) || 'Available',
      branch.BranchID,
      TEXT(car.arrivalDate) || new Date().toISOString().slice(0, 10),
      car.mileage === undefined || car.mileage === null ? null : Number(car.mileage),
      TEXT(car.plate),
      TEXT(car.plateCountry) || 'EG',
    );
    addedCars += 1;
  }
  if (dryRun) {
    db.exec('ROLLBACK');
  } else {
    db.exec('COMMIT');
  }
} catch (error) {
  db.exec('ROLLBACK');
  db.close();
  console.error(`Nothing was written: ${error.message}`);
  process.exit(1);
}
db.close();

console.log(
  `${dryRun ? 'Would add' : 'Added'} ${addedCars} car${addedCars === 1 ? '' : 's'} and ${addedBranches} branch${addedBranches === 1 ? '' : 'es'}` +
    `${skipped ? `, skipped ${skipped} already there` : ''}.`,
);
