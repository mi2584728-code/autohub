'use strict';
/**
 * Demo data.
 *
 * Realistic sample content so every screen has something in it on a fresh
 * install: three branches, staff, customers, a stock of cars, sales spread
 * over recent months, purchase requests, test drives and service records.
 * Dates are relative to today, so the demo never looks stale.
 *
 * Car statuses are not written by hand: refreshAllCarStatuses() derives them
 * from the records, exactly like the running application does.
 */
const { hashPassword } = require('./auth');
const { refreshAllCarStatuses } = require('./cars');
const { expandCatalog } = require('./catalog');

function pad(n) {
  return String(n).padStart(2, '0');
}

/** A date/time string relative to today: at(-5, 14, 30) = five days ago at 2:30 PM. */
function at(dayOffset, hour = 10, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(hour)}:${pad(minute)}`;
}

/* 456: name, address, phone, and where it is on the map. The positions are the
   district each branch names, to two decimal places - enough for a pin on a
   country-sized drawing, and not a claim about the front door. */
const BRANCHES = [
  ['Auto Hub Alexandria', '14 El Nasr Street, Smouha, Alexandria', '+20 3 425 7788', 31.21, 29.94],
  ['Auto Hub Cairo', '22 Abbas El Akkad Street, Nasr City, Cairo', '+20 2 2670 1144', 30.06, 31.33],
  ['Auto Hub Giza', '5 Mehwar El Sheikh Zayed, Giza', '+20 2 3850 9922', 30.01, 30.97],
  ['Auto Hub New Cairo', '90th Street, Fifth Settlement, New Cairo', '+20 2 2560 4477', 30.03, 31.47],
  ['Auto Hub 6th of October', 'Central Axis, 6th of October City, Giza', '+20 2 3836 2211', 29.93, 30.92],
];

const EMPLOYEES = [
  // Name, Role, Salary, Phone, BranchID, login email, password
  ['Mohamed Ibrahem', 'Admin', 45000, '+20 100 111 2233', 1, 'admin@autohub.eg', 'Admin@123'],
  ['كريم عادل', 'Sales Employee', 18000, '+20 100 222 3344', 1, 'karim@autohub.eg', 'Sales@123'],
  ['سلمى يوسف', 'Sales Employee', 17500, '+20 100 333 4455', 2, 'salma@autohub.eg', 'Sales@123'],
  ['يوسف هاني', 'Sales Employee', 17000, '+20 100 444 5566', 3, 'youssef@autohub.eg', 'Sales@123'],
  ['عمر شريف', 'Sales Employee', 16500, '+20 100 555 6677', 2, 'omar@autohub.eg', 'Sales@123'],
  ['ندى فؤاد', 'Sales Employee', 16800, '+20 100 666 7788', 4, 'nada@autohub.eg', 'Sales@123'],
  ['هاني مصطفى', 'Sales Employee', 16400, '+20 100 777 8899', 5, 'hany@autohub.eg', 'Sales@123'],
  // 187: a manager reads the reports and the money, and edits the cars in their branch.
  ['مدير الفرع', 'Manager', 22000, '+20 100 888 9900', 1, 'manager@autohub.eg', 'Manager@123'],
  // 186: the account a visitor is given to walk the console without changing it.
  ['زائر العرض', 'Admin', 0, '+20 100 000 0000', 1, 'demo@autohub.eg', 'Demo@123'],
];

const CUSTOMERS = [
  // Name, Phone, Email, Password
  ['أحمد سمير', '+20 122 345 6789', 'customer@autohub.eg', 'Customer@123'],
  ['منى خالد', '+20 128 771 2345', 'mona.khaled@example.com', 'Customer@123'],
  ['حسن علي', '+20 111 908 4455', 'hassan.ali@example.com', 'Customer@123'],
  ['داليا فتحي', '+20 106 552 8899', 'dalia.fathy@example.com', 'Customer@123'],
  ['طارق نبيل', '+20 109 330 1122', 'tarek.nabil@example.com', 'Customer@123'],
  ['نورهان عادل', '+20 115 664 7788', 'nourhan.adel@example.com', 'Customer@123'],
  // 23 Dec: two customers who stop early, so the sales funnel on the dashboard
  // has a real drop-off instead of six customers who all did everything. Selma
  // asks and goes quiet; Omar drives and does not buy.
  ['سلمى ماهر', '+20 100 447 9901', 'salma.maher@example.com', 'Customer@123'],
  ['عمر شريف', '+20 106 219 3344', 'omar.sherif@example.com', 'Customer@123'],
];

const CARS = [
  // Brand, Model, Year, Color, Price, BranchID
  ['Toyota', 'Corolla', 2024, 'Pearl White', 1150000, 1],
  ['Toyota', 'Yaris', 2023, 'Silver', 890000, 1],
  ['Hyundai', 'Elantra', 2024, 'Grey', 1290000, 1],
  ['Hyundai', 'Tucson', 2024, 'Black', 1850000, 2],
  ['Kia', 'Sportage', 2024, 'White', 1950000, 2],
  ['Kia', 'Cerato', 2023, 'Blue', 1050000, 1],
  ['Nissan', 'Sunny', 2024, 'Silver', 780000, 3],
  ['Nissan', 'X-Trail', 2023, 'Grey', 2150000, 2],
  ['MG', '5', 2024, 'Red', 850000, 1],
  ['MG', 'ZS', 2024, 'White', 980000, 3],
  ['Chevrolet', 'Optra', 2023, 'Grey', 720000, 3],
  ['BMW', '320i', 2023, 'Black', 3250000, 2],
  ['BMW', 'X3', 2024, 'White', 4450000, 2],
  ['Mercedes-Benz', 'C180', 2023, 'Silver', 3900000, 1],
  ['Mercedes-Benz', 'GLA 250', 2024, 'Blue', 4100000, 2],
  ['Skoda', 'Octavia', 2023, 'Grey', 1480000, 3],
  ['Renault', 'Megane', 2023, 'Blue', 1190000, 1],
  ['Chery', 'Tiggo 7', 2024, 'Red', 1320000, 3],
  ['Fiat', 'Tipo', 2022, 'White', 690000, 3],
  ['Toyota', 'Fortuner', 2023, 'Black', 3150000, 2],
  ['Hyundai', 'Accent', 2024, 'Silver', 830000, 1],
  ['Kia', 'Seltos', 2024, 'White', 1420000, 3],
  ['Nissan', 'Juke', 2023, 'Yellow', 1180000, 2],
  ['MG', 'HS', 2024, 'Grey', 1380000, 1],
  ['Toyota', 'Land Cruiser', 2022, 'White', 6800000, 2],
  ['Chevrolet', 'Captiva', 2023, 'Blue', 1250000, 3],
];

/**
 * The specification of each of the cars above, in the same order:
 * [body type, fuel, transmission, seats, engine cc, power hp, origin].
 */
const ORIGINAL_SPECS = [
  ['Sedan', 'Petrol', 'CVT', 5, 1600, 122, 'Japan'],
  ['Hatchback', 'Petrol', 'Automatic', 5, 1500, 110, 'Japan'],
  ['Sedan', 'Petrol', 'CVT', 5, 1600, 128, 'Korea'],
  ['SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'Korea'],
  ['SUV', 'Petrol', 'Automatic', 5, 1600, 180, 'Korea'],
  ['Sedan', 'Petrol', 'CVT', 5, 1600, 128, 'Korea'],
  ['Sedan', 'Petrol', 'CVT', 5, 1600, 118, 'Egypt'],
  ['SUV', 'Petrol', 'CVT', 7, 2500, 181, 'Japan'],
  ['Sedan', 'Petrol', 'CVT', 5, 1500, 112, 'China'],
  ['SUV', 'Petrol', 'CVT', 5, 1500, 112, 'China'],
  ['Sedan', 'Petrol', 'Automatic', 5, 1500, 110, 'Egypt'],
  ['Sedan', 'Petrol', 'Automatic', 5, 2000, 184, 'Germany'],
  ['SUV', 'Petrol', 'Automatic', 5, 2000, 245, 'Germany'],
  ['Sedan', 'Petrol', 'Automatic', 5, 1500, 170, 'Germany'],
  ['SUV', 'Petrol', 'DCT', 5, 2000, 224, 'Germany'],
  ['Sedan', 'Petrol', 'DCT', 5, 1400, 150, 'Czechia'],
  ['Hatchback', 'Petrol', 'DCT', 5, 1300, 115, 'Turkey'],
  ['SUV', 'Petrol', 'DCT', 5, 1500, 147, 'China'],
  ['Sedan', 'Petrol', 'Automatic', 5, 1600, 110, 'Turkey'],
  ['SUV', 'Diesel', 'Automatic', 7, 2800, 204, 'Thailand'],
  ['Sedan', 'Petrol', 'CVT', 5, 1400, 100, 'India'],
  ['SUV', 'Petrol', 'CVT', 5, 1500, 115, 'India'],
  ['SUV', 'Petrol', 'DCT', 5, 1000, 117, 'UK'],
  ['SUV', 'Petrol', 'DCT', 5, 1500, 168, 'China'],
  ['SUV', 'Petrol', 'Automatic', 7, 4000, 271, 'Japan'],
  ['SUV', 'Petrol', 'CVT', 7, 1500, 145, 'China'],
];

/**
 * One photo per car, in the same order as CARS. The files live in
 * public/photos/cars and are part of the project.
 */
const CAR_PHOTO_FILES = [
  'car-01-toyota-corolla.jpg',
  'car-02-toyota-yaris.jpg',
  'car-03-hyundai-elantra.jpg',
  'car-04-hyundai-tucson.jpg',
  'car-05-kia-sportage.jpg',
  'car-06-kia-cerato.jpg',
  'car-07-nissan-sunny.jpg',
  'car-08-nissan-x-trail.jpg',
  'car-09-mg-5.jpg',
  'car-10-mg-zs.jpg',
  'car-11-chevrolet-optra.jpg',
  'car-12-bmw-320i.jpg',
  'car-13-bmw-x3.jpg',
  'car-14-mercedes-benz-c180.jpg',
  'car-15-mercedes-benz-gla-250.jpg',
  'car-16-skoda-octavia.jpg',
  'car-17-renault-megane.jpg',
  'car-18-chery-tiggo-7.jpg',
  'car-19-fiat-tipo.jpg',
  'car-20-toyota-fortuner.jpg',
  'car-21-hyundai-accent.jpg',
  'car-22-kia-seltos.jpg',
  'car-23-nissan-juke.jpg',
  'car-24-mg-hs.jpg',
  'car-25-toyota-land-cruiser.jpg',
  'car-26-chevrolet-captiva.jpg',
];

const SALES = [
  // CarID, CustomerID, EmployeeID, dayOffset, hour, Amount, PaymentMethod
  [1, 1, 2, -120, 11, 1150000, 'Bank Transfer'],
  [3, 2, 2, -95, 15, 1270000, 'Installments'],
  [5, 3, 3, -80, 12, 1950000, 'Cash'],
  [7, 4, 4, -60, 10, 780000, 'Card'],
  [12, 5, 3, -45, 16, 3200000, 'Bank Transfer'],
  [14, 1, 2, -30, 13, 3850000, 'Installments'],
  [16, 6, 4, -20, 11, 1460000, 'Cash'],
  [20, 2, 5, -12, 17, 3100000, 'Card'],
  [25, 3, 3, -5, 12, 6700000, 'Bank Transfer'],
  [22, 6, 4, -2, 14, 1400000, 'Card'],
  [24, 4, 2, -3, 15, 1350000, 'Card'],
  // 158: two sales today, on different branches and paid two ways, so the
  // takings card is not empty on the demo the day it is opened.
  [13, 5, 5, 0, 10, 4450000, 'Card'],
  [19, 3, 4, 0, 13, 690000, 'Cash'],
];

const PURCHASE_REQUESTS = [
  // CarID, CustomerID, EmployeeID, dayOffset, hour, Amount, PaymentMethod, Status
  [2, 4, 2, -1, 10, 890000, 'Cash', 'Pending'],
  [10, 5, 4, -1, 13, 980000, 'Card', 'Pending'],
  [6, 6, 2, -40, 9, 1050000, 'Cash', 'Cancelled'],
  // Selma asked about the Tucson and has not booked a drive since.
  [19, 7, 3, -3, 12, 1240000, 'Installments', 'Pending'],
];

const TEST_DRIVES = [
  // CarID, CustomerID, dayOffset, hour, Status
  [4, 2, 2, 11, 'Confirmed'],
  [21, 3, 3, 16, 'Confirmed'],
  [6, 1, 4, 12, 'Pending'],
  [9, 2, -25, 10, 'Completed'],
  [11, 4, -14, 15, 'Cancelled'],
  [15, 5, -9, 13, 'Completed'],
  [17, 1, 8, 11, 'Pending'],
  [24, 3, -33, 14, 'Completed'],
  [26, 4, 10, 10, 'Pending'],
  // 134: somebody who booked and did not come. The day view offers the state, so
  // the demo data has to contain it, or the pill and the report count never show.
  [13, 5, -6, 15, 'NoShow'],
  // Omar drove the Sportage, liked it, and has not bought anything since.
  [19, 8, -4, 12, 'Completed'],
];

const MAINTENANCE = [
  // CarID, CustomerID, dayOffset, hour, Description, Cost, Status
  [12, 5, 3, 9, 'Full periodic service at 40,000 km', 6500, 'Scheduled'],
  [16, 6, -1, 10, 'Brake pads and discs replacement', 8900, 'In Progress'],
  [7, 4, 5, 11, 'Air conditioning service and gas refill', 2400, 'Scheduled'],
  [3, 2, 2, 9, 'Brake fluid change and full inspection', 3100, 'Waiting for parts'],
  [1, 1, -100, 9, 'Periodic maintenance at 20,000 km', 4200, 'Completed'],
  [1, 1, -35, 14, 'Tyre replacement, four tyres', 9800, 'Completed'],
  [14, 1, -18, 10, 'Software update and full diagnostics', 3600, 'Completed'],
  [3, 2, -70, 12, 'Oil and filter change', 2100, 'Completed'],
  [5, 3, -50, 9, 'Periodic maintenance at 15,000 km', 5400, 'Completed'],
  [20, 2, -9, 15, 'Suspension check and bushings', 7200, 'Completed'],
  [25, 3, -4, 8, 'Pre-delivery inspection', 1800, 'Completed'],
  [7, 4, -40, 13, 'Oil change', 1600, 'Completed'],
  [22, 6, -2, 10, 'First service at 1,000 km', 1200, 'Completed'],
  [12, 5, -80, 11, 'Wheel alignment and balancing', 2800, 'Completed'],
];

function seed(db) {
  // Idea 72: seeding is a first-start step, not a merge. Everything below runs
  // inside one transaction, so a database either has the whole demo set or none
  // of it; a second run must not add a second copy of every branch, car and
  // sale. Branch is the marker because every other table hangs off it.
  const already = db.prepare('SELECT COUNT(*) AS n FROM Branch').get().n;
  if (already > 0) {
    return { seeded: false, reason: 'the demo data is already here' };
  }

  const insertBranch = db.prepare('INSERT INTO Branch (Name, Location, Phone, DeliveryDays, Latitude, Longitude) VALUES (?, ?, ?, ?, ?, ?)');
  /* 474: delivery days per branch. A city branch is quicker than one on the
     coast road, which is what a customer would expect to be told. */
  const DELIVERY_DAYS = [3, 2, 2, 2, 4];
  const insertEmployee = db.prepare(
    'INSERT INTO Employee (Name, Role, Salary, Phone, BranchID) VALUES (?, ?, ?, ?, ?)',
  );
  const insertStaffAccount = db.prepare('INSERT INTO StaffAccount (EmployeeID, Email, Password) VALUES (?, ?, ?)');
  const insertCustomer = db.prepare('INSERT INTO Customer (Name, Phone, Email, Password) VALUES (?, ?, ?, ?)');
  const insertCar = db.prepare(
    'INSERT INTO Car (Brand, Model, Year, Color, Price, Status, BranchID, ArrivalDate, Mileage) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertSpec = db.prepare(
    'INSERT INTO CarSpec (CarID, BodyType, Fuel, Transmission, Seats, EngineCC, Power, Origin) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertSale = db.prepare(
    'INSERT INTO Sale (CarID, CustomerID, EmployeeID, SaleDate, Amount, PaymentMethod) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const insertRequest = db.prepare(
    `INSERT INTO PurchaseRequest (CarID, CustomerID, EmployeeID, Amount, PaymentMethod, RequestedAt, Status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertTestDrive = db.prepare(
    'INSERT INTO TestDrive (CarID, CustomerID, DriveDate, Status) VALUES (?, ?, ?, ?)',
  );
  const insertMaintenance = db.prepare(
    'INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, ?, ?)',
  );
  const insertServiceStatus = db.prepare('INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES (?, ?, ?)');
  const insertTaxInfo = db.prepare(
    'INSERT INTO BranchTaxInfo (BranchID, TaxRegistrationNumber, CommercialRegister) VALUES (?, ?, ?)',
  );
  const insertPhoto = db.prepare(
    'INSERT INTO CarPhoto (CarID, Url, FileName, Caption, IsPrimary, SortOrder, UploadedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const insertLog = db.prepare(
    'INSERT INTO ActivityLog (ActorType, ActorID, ActorName, Action, Details, CreatedAt) VALUES (?, ?, ?, ?, ?, ?)',
  );

  /**
   * 120: a car from an earlier model year has been driven; one from the current
   * year or the next has not, so its reading is left empty rather than set to
   * zero. The numbers are derived, not random, so a fresh install always seeds
   * the same stock.
   */
  const mileageFor = (year, index) => {
    const modelYear = Number(year);
    if (!Number.isFinite(modelYear) || modelYear >= 2025) return null;
    return Math.min(240000, (2025 - modelYear) * 16000 + ((index * 1300) % 15000));
  };

  // A car cannot arrive after it was sold, and a car on the floor cannot have
  // arrived tomorrow. Every arrival date is counted back from the sale when
  // there is one, and spread over the last year when there is not.
  const soldOn = new Map(SALES.map(([carId, , , dayOffset]) => [carId, dayOffset]));
  const arrivalFor = (carId) => {
    const sale = soldOn.get(carId);
    // A showroom that sells has recent stock: the bands are weighted so the
    // newest cars are the biggest group and a car over six months old is rare.
    const pick = ((carId * 37) % 1000) / 1000;
    const BANDS = [
      [0, 30, 0.36],
      [31, 60, 0.26],
      [61, 90, 0.18],
      [91, 180, 0.13],
      [181, 330, 0.07],
    ];
    let edge = 0;
    let daysOnTheFloor = 5;
    for (const [low, high, weight] of BANDS) {
      edge += weight;
      if (pick < edge || weight === BANDS[BANDS.length - 1][2]) {
        const inside = ((carId * 53) % 1000) / 1000;
        daysOnTheFloor = low + Math.floor((high - low) * inside);
        break;
      }
    }
    // A sold car arrived before it sold; one still on the floor arrived that
    // many days ago, which is always in the past.
    const from = sale === undefined ? 0 : sale;
    return at(from - daysOnTheFloor, 9).slice(0, 10);
  };

  db.exec('BEGIN');
  try {
    for (const [index, branch] of BRANCHES.entries()) {
      const [name, location, phone, lat, lon] = branch;
      insertBranch.run(name, location, phone, DELIVERY_DAYS[index] ?? 3, lat, lon);
    }

    // Egyptian tax registration and commercial register numbers per branch.
    const TAX_INFO = [
      [1, '231-455-780', 'CR-118842'],
      [2, '231-455-781', 'CR-204417'],
      [3, '231-455-782', 'CR-330915'],
      [4, '231-455-783', 'CR-441206'],
      [5, '231-455-784', 'CR-552017'],
    ];
    for (const [branchId, taxNumber, registerNumber] of TAX_INFO) {
      insertTaxInfo.run(branchId, taxNumber, registerNumber);
    }

    for (const [name, role, salary, phone, branchId, email, password] of EMPLOYEES) {
      const result = insertEmployee.run(name, role, salary, phone, branchId);
      const employeeId = Number(result.lastInsertRowid);
      insertStaffAccount.run(employeeId, email, hashPassword(password));
      /* 186: the demo login is the one account that may look and not touch. */
      if (email === 'demo@autohub.eg') {
        db.prepare('UPDATE StaffAccount SET ReadOnly = 1 WHERE EmployeeID = ?').run(employeeId);
      }
    }

    for (const [name, phone, email, password] of CUSTOMERS) {
      insertCustomer.run(name, phone, email, hashPassword(password));
    }

    const carIds = [];
    for (const [brand, model, year, color, price, branchId] of CARS) {
      const result = insertCar.run(brand, model, year, color, price, 'Available', branchId, arrivalFor(carIds.length + 1), mileageFor(year, carIds.length));
      const carId = Number(result.lastInsertRowid);
      carIds.push(carId);
      const spec = ORIGINAL_SPECS[carIds.length - 1];
      if (spec) insertSpec.run(carId, ...spec);
    }

    // The rest of the catalogue: every brand and model the showroom sells, one
    // or two physical cars each, spread over the five branches.
    for (const car of expandCatalog({ branches: BRANCHES.length })) {
      const result = insertCar.run(car.brand, car.model, car.year, car.color, car.price, 'Available', car.branchId, arrivalFor(carIds.length + 1), mileageFor(car.year, carIds.length));
      const carId = Number(result.lastInsertRowid);
      carIds.push(carId);
      insertSpec.run(carId, car.body, car.fuel, car.transmission, car.seats, car.engineCc, car.power, car.origin);
    }

    // One model kept deliberately short: two cars in the whole group, so the
    // owner's "running low" panel has something to say on a fresh install.
    for (const [color, branchId] of [['Deep Ocean', 3], ['Jet Black', 4]]) {
      const result = insertCar.run('VinFast', 'VF 8', 2025, color, 1750000, 'Available', branchId, arrivalFor(carIds.length + 1), mileageFor(2025, carIds.length));
      const carId = Number(result.lastInsertRowid);
      carIds.push(carId);
      insertSpec.run(carId, 'SUV', 'Electric', 'Automatic', 5, 0, 402, 'Vietnam');
    }

    /* 472 and 473: a safety rating and a warranty for the cars the showroom has
       a record for. Both are left blank on every eleventh car, because the page
       has to say "not recorded" rather than invent a figure - and the demo
       should show that state too. */
    const insertRating = db.prepare('UPDATE CarSpec SET SafetyRating = ?, WarrantyMonths = ? WHERE CarID = ?');
    carIds.forEach((carId, index) => {
      if (index % 11 === 7) return;
      insertRating.run(5 - (index % 3), [36, 24, 12][index % 3], carId);
    });

    // Two cars that arrived from another branch, so the card's From note has
    // something to say on a fresh install (idea 130). The car does not move: the
    // record says where it came from, and its stock count at this branch is
    // untouched.
    const insertTransfer = db.prepare(
      "INSERT INTO CarTransfer (CarID, FromBranchID, ToBranchID, ByStaffID, At, Status, ArrivedAt) VALUES (?, ?, ?, NULL, ?, 'Arrived', ?)",
    );
    // The last cars in the list, not the first: the transfer tests pick the first
    // available car they find, and a seeded record on that car would be theirs.
    for (const [fromEnd, fromBranch] of [[2, 1], [4, 3]]) {
      const carId = carIds[carIds.length - 1 - fromEnd];
      if (!carId) continue;
      const here = db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(carId).BranchID;
      if (Number(here) === fromBranch) continue;
      insertTransfer.run(carId, fromBranch, here, at(-45, 10), at(-44, 9));
    }

    // One car on sale that has been through the workshop, so the card's service
    // note has something to say too (idea 129). A used car with a visit behind it
    // is the honest case: the visit is completed, and it stays on sale.
    const servicedId = carIds[carIds.length - 3];
    // The last customer, not the first: the customer-file test counts the first
    // customer's jobs to the unit.
    const servicedCustomer = db.prepare('SELECT CustomerID FROM Customer ORDER BY CustomerID DESC LIMIT 1').get();
    if (servicedId && servicedCustomer) {
      db.prepare(
        "INSERT INTO Maintenance (CarID, CustomerID, ServiceDate, Description, Cost) VALUES (?, ?, ?, 'Full periodic service', 3200)",
      ).run(servicedId, servicedCustomer.CustomerID, at(-38, 11).slice(0, 10));
      db.prepare(
        "INSERT INTO ServiceStatus (MaintenanceID, Status, UpdatedAt) VALUES ((SELECT MAX(MaintenanceID) FROM Maintenance), 'Completed', ?)",
      ).run(at(-37, 15));
    }

    // One photo per car. The Corolla also gets a rear and an interior shot so the
    // gallery on the car page has more than one picture to switch between.
    carIds.forEach((carId, index) => {
      const file = CAR_PHOTO_FILES[index];
      if (!file) return;
      insertPhoto.run(carId, `/assets/photos/cars/${file}`, file, 'Front three-quarter', 1, 0, at(-30, 9));
    });
    if (carIds[0]) {
      insertPhoto.run(carIds[0], '/assets/photos/cars/car-01-toyota-corolla-rear.jpg', 'car-01-toyota-corolla-rear.jpg', 'Rear three-quarter', 0, 1, at(-30, 9));
      insertPhoto.run(carIds[0], '/assets/photos/cars/car-01-toyota-corolla-interior.jpg', 'car-01-toyota-corolla-interior.jpg', 'Interior', 0, 2, at(-30, 9));
    }

    for (const [carId, customerId, employeeId, dayOffset, hour, amount, method] of SALES) {
      const when = at(dayOffset, hour);
      insertSale.run(carId, customerId, employeeId, when, amount, method);
      insertLog.run(
        'employee',
        employeeId,
        EMPLOYEES[employeeId - 1][0],
        'Sale completed',
        `Car #${carId} for ${CUSTOMERS[customerId - 1][0]} - EGP ${amount.toLocaleString('en-US')}`,
        when,
      );
    }

    for (const [carId, customerId, employeeId, dayOffset, hour, amount, method, status] of PURCHASE_REQUESTS) {
      insertRequest.run(carId, customerId, employeeId, amount, method, at(dayOffset, hour), status);
    }

    for (const [carId, customerId, dayOffset, hour, status] of TEST_DRIVES) {
      insertTestDrive.run(carId, customerId, at(dayOffset, hour), status);
    }

    // 137: a note left after a drive, so the page that shows one is not empty on
    // a fresh install and the desk can see what a finished note looks like.
    const driven = db
      .prepare("SELECT TestDriveID FROM TestDrive WHERE Status = 'Completed' ORDER BY TestDriveID LIMIT 1")
      .get();
    if (driven) {
      db.prepare('INSERT INTO TestDriveNote (TestDriveID, EmployeeID, Note, CreatedAt) VALUES (?, ?, ?, ?)').run(
        driven.TestDriveID,
        1,
        'Liked the ride and asked about the automatic. Coming back with his wife on Saturday.',
        at(-25, 12),
      );
    }

    // A job the customer cancelled: the workshop screen offers that state, so the
    // demo data has to contain it or the button has nothing to point at.
    MAINTENANCE.push([carIds[12] || carIds[0], 4, -16, 9, 'Air conditioning service and gas refill', 0, 'Cancelled']);

    /* 208: every branch workshop has three bays, and the two jobs that are in the
       shop right now sit in one, so the card has something real to print. */
    const insertBay = db.prepare('INSERT INTO ServiceBay (BranchID, Name, Active) VALUES (?, ?, 1)');
    const baysByBranch = new Map();
    for (const branch of db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID').all()) {
      const ids = [];
      for (const name of ['Bay 1', 'Bay 2', 'Bay 3']) {
        ids.push(Number(insertBay.run(branch.BranchID, name).lastInsertRowid));
      }
      baysByBranch.set(Number(branch.BranchID), ids);
    }

    /* 213: two technicians in every branch, and the job in the bay has one with a
       note, so the card shows who did the work on a fresh install. */
    const insertTechnician = db.prepare('INSERT INTO Technician (BranchID, Name, Active) VALUES (?, ?, 1)');
    const techniciansByBranch = new Map();
    const jobCountByBranch = new Map();
    for (const branch of db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID').all()) {
      const ids = [];
      for (const name of ['محمود السيد', 'عمرو حسن']) {
        ids.push(Number(insertTechnician.run(branch.BranchID, name).lastInsertRowid));
      }
      techniciansByBranch.set(Number(branch.BranchID), ids);
    }

    const insertJobPart = db.prepare('INSERT INTO JobPart (MaintenanceID, Description, Quantity, UnitPrice) VALUES (?, ?, ?, ?)');
    for (const [carId, customerId, dayOffset, hour, description, cost, status] of MAINTENANCE) {
      const when = at(dayOffset, hour);
      const result = insertMaintenance.run(carId, customerId, when, description, cost);
      const jobId = Number(result.lastInsertRowid);
      insertServiceStatus.run(jobId, status, when);
      // 208: a job that is in the shop is in a bay of its own branch.
      if (status === 'In Progress' || status === 'Waiting for parts') {
        const branch = db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(carId);
        const bays = baysByBranch.get(Number(branch.BranchID)) || [];
        if (bays.length) {
          db.prepare('UPDATE Maintenance SET BayID = ? WHERE MaintenanceID = ?').run(bays[0], jobId);
        }
      }
      // 213/214: every job that happened carries the technician who did it, taken
      // from its branch's two in turn, so the per-technician count has real work in
      // it. Nothing new is invented: these are the jobs the demo already had.
      const branch = db.prepare('SELECT BranchID FROM Car WHERE CarID = ?').get(carId);
      const techs = techniciansByBranch.get(Number(branch.BranchID)) || [];
      if (techs.length) {
        const index = (jobCountByBranch.get(Number(branch.BranchID)) || 0);
        jobCountByBranch.set(Number(branch.BranchID), index + 1);
        const note =
          status === 'In Progress' ? 'التيل الخلفي قريب من الحد، محتاج متابعة في الزيارة الجاية' : null;
        db.prepare('UPDATE Maintenance SET TechnicianID = ?, TechnicianNote = COALESCE(?, TechnicianNote) WHERE MaintenanceID = ?').run(
          techs[index % techs.length],
          note,
          jobId,
        );
      }
      // 204: two jobs carry the parts they used, so the card has a parts list on a
      // fresh install and the total on it is a real sum.
      if (description === 'Brake pads and discs replacement') {
        insertJobPart.run(jobId, 'Brake pads, front axle', 1, 1450);
        insertJobPart.run(jobId, 'Brake discs, front pair', 1, 3200);
      }
      if (description === 'Oil change') {
        insertJobPart.run(jobId, 'Engine oil, 5W-30', 1, 850);
        insertJobPart.run(jobId, 'Oil filter', 1, 320);
      }
      if (status === 'Completed') {
        insertLog.run(
          'employee',
          null,
          'Workshop',
          'Service completed',
          `${description} for ${CUSTOMERS[customerId - 1][0]}`,
          when,
        );
      }
    }

    /* 211: the demo customer has an open job with extra work waiting for their
       answer, so the approval question is on their account page rather than
       something a shop has to be told about. It goes on the tail of the list, so
       no other job's id moves. */
    const demoCar = db.prepare('SELECT CarID FROM Sale WHERE CustomerID = 1 ORDER BY SaleID LIMIT 1').get();
    if (demoCar) {
      const when = at(2, 10);
      const demoJobId = Number(
        insertMaintenance.run(demoCar.CarID, 1, when, 'Brake noise check', 0).lastInsertRowid,
      );
      insertServiceStatus.run(demoJobId, 'Scheduled', when);
      db.prepare('INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason) VALUES (?, ?, ?)').run(
        demoJobId,
        1250,
        'Extra: front brake pads',
      );
    }

    // ---- Part 3: operations demo data (approved extras) ----
    const insertSupplier = db.prepare(
      'INSERT INTO Supplier (Name, ContactPerson, Phone, Email, Address, Category, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const SUPPLIERS = [
      ['Nile Motors Trading', 'Ahmed Fathy', '+20 100 555 1122', 'sales@nilemotors.eg', '12 Industrial Zone, Alexandria', 'Vehicles'],
      ['Cairo Auto Parts', 'Mona Sabry', '+20 111 222 3344', 'orders@cairoautoparts.eg', '5 Giza Industrial St, Giza', 'Spare parts'],
      ['Delta Tyres & Lubricants', 'Hossam Adel', '+20 122 777 8899', 'info@deltatyres.eg', '44 El Horreya Rd, Alexandria', 'Tyres and oils'],
      ['Egyptian Detailing Supplies', 'Nour Hassan', '+20 106 333 4455', 'hello@egdetailing.eg', '9 Smouha, Alexandria', 'Consumables'],
    ];
    SUPPLIERS.forEach((supplier, index) => insertSupplier.run(...supplier, at(-90 + index * 5, 9)));

    const insertOrder = db.prepare(
      'INSERT INTO PurchaseOrder (SupplierID, BranchID, OrderDate, ExpectedDate, Status, TotalAmount, Notes, CreatedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const insertOrderItem = db.prepare(
      'INSERT INTO PurchaseOrderItem (PurchaseOrderID, Description, Quantity, UnitCost) VALUES (?, ?, ?, ?)',
    );
    const ORDERS = [
      [1, 1, -20, -5, 'Received', 'Two Corollas for the Alexandria showroom', [['Toyota Corolla 2024 - Pearl White', 2, 900000], ['Toyota Yaris 2024 - Silver', 1, 620000]]],
      [3, 2, -10, 3, 'Ordered', 'Tyre and oil stock for the Cairo workshop', [['Tyre set 205/55 R16', 20, 2400], ['Engine oil 5W-30, 4 litres', 24, 950]]],
      [2, 1, -3, 10, 'Ordered', 'Brake pads for the Alexandria workshop', [['Brake pads, front axle', 10, 1450]]],
      [1, 2, -34, -12, 'Cancelled', 'Alloy wheels for the Giza showroom - the supplier ran out', [['Alloy wheel 17 inch', 4, 3200]]],
    ];
    for (const [supplierId, branchId, orderOffset, expectedOffset, status, notes, items] of ORDERS) {
      const total = items.reduce((sum, [, quantity, unitCost]) => sum + quantity * unitCost, 0);
      const result = insertOrder.run(
        supplierId,
        branchId,
        at(orderOffset, 10).slice(0, 10),
        at(expectedOffset, 10).slice(0, 10),
        status,
        total,
        notes,
        EMPLOYEES.length ? 1 : null,
      );
      const orderId = Number(result.lastInsertRowid);
      for (const [description, quantity, unitCost] of items) {
        insertOrderItem.run(orderId, description, quantity, unitCost);
      }
    }

    // Insurance and licence dates: one expired, one expiring soon, the rest fine.
    const insertCompliance = db.prepare(
      'INSERT INTO CarCompliance (CarID, InsuranceProvider, PolicyNumber, InsuranceExpiry, LicenceExpiry) VALUES (?, ?, ?, ?, ?)',
    );
    const COMPLIANCE = [
      ['Misr Insurance', 'MI-2026-0451', '2026-12-20', '2027-01-10'],
      ['Misr Insurance', 'MI-2025-0987', '2026-11-15', '2026-12-02'],
      ['GIG Egypt', 'GIG-2026-3310', '2027-05-30', '2027-03-31'],
    ];
    carIds.forEach((carId, index) => {
      const [provider, policy, insuranceExpiry, licenceExpiry] =
        COMPLIANCE[index] || ['AXA Egypt', `AXA-2026-${4100 + index}`, '2027-08-31', '2027-06-30'];
      insertCompliance.run(carId, provider, policy, insuranceExpiry, licenceExpiry);
    });

    // Two price changes, so the history page has something real to show.
    const insertPrice = db.prepare(
      'INSERT INTO CarPriceHistory (CarID, OldPrice, NewPrice, Reason, ChangedBy, ChangedAt) VALUES (?, ?, ?, ?, ?, ?)',
    );
    if (carIds[2]) insertPrice.run(carIds[2], 780000, 820000, 'Model year update', 1, at(-45, 11));
    if (carIds[4]) insertPrice.run(carIds[4], 1250000, 1199000, 'Showroom promotion', 1, at(-12, 15));

    // A sale that was cancelled before delivery, kept as a record.
    db.prepare(
      'INSERT INTO SaleCancellation (CarID, CustomerID, EmployeeID, SaleDate, Amount, Reason, Note, CancelledBy, CancelledAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      carIds[8] || carIds[0],
      2,
      1,
      at(-60, 12).slice(0, 10),
      950000,
      'Finance not approved',
      'The bank declined the instalment plan, so the customer withdrew.',
      1,
      at(-58, 10),
    );

    // When each car arrived and what it cost the showroom. Both are supporting
    // data (the diagram's Car table keeps only its own attributes) and they are
    // what the profit and dead-stock reports are calculated from.
    db.prepare(
      `INSERT INTO CarIntake (CarID, ArrivedAt, Cost)
       SELECT CarID,
              datetime('now', '-' || (5 + (CarID * 37) % 200) || ' days'),
              ROUND(Price * 0.88, 0)
       FROM Car`,
    ).run();

    /* ------------------- the 25 additions: demo rows ---------------------- */

    // Branch pages: address, opening hours, map link, brand colour per branch.
    const BRANCH_DETAILS = [
      ['cairo', 'The original showroom, ten minutes from the ring road.', '09:00', '21:00', '14:00', 30.0459, 31.2354, '#1f4ea8'],
      ['giza', 'Our biggest yard: new cars, trade-ins and the service centre.', '09:00', '22:00', '14:00', 29.9765, 31.1300, '#8a1c2b'],
      ['alexandria', 'On the Corniche, with covered parking for test drives.', '10:00', '21:00', '15:00', 31.2001, 29.9187, '#0a6b4f'],
      ['new-cairo', 'Delivery centre for east Cairo and the new cities.', '09:00', '20:00', '14:00', 30.0300, 31.4700, '#6a4a2f'],
      ['6-october', 'West Cairo hub with the parts warehouse behind it.', '09:00', '20:00', '14:00', 29.9285, 30.9188, '#2b3a4a'],
    ];
    const insertBranchDetail = db.prepare(
      `INSERT INTO BranchDetail (BranchID, Slug, Tagline, OpensAt, ClosesAt, FridayOpensAt, Latitude, Longitude, MapUrl, AccentColor, IsPublic)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    );
    // The slug belongs to a branch by name, never by position: the two lists
    // are written in different orders, and matching on the index handed the
    // Cairo page the Alexandria showroom.
    const branchIdByName = new Map(db.prepare('SELECT BranchID, Name FROM Branch').all().map((b) => [b.Name, b.BranchID]));
    const BRANCH_FOR_SLUG = {
      cairo: 'Auto Hub Cairo',
      giza: 'Auto Hub Giza',
      alexandria: 'Auto Hub Alexandria',
      'new-cairo': 'Auto Hub New Cairo',
      '6-october': 'Auto Hub 6th of October',
    };
    BRANCH_DETAILS.forEach(([slug, tagline, opens, closes, friday, lat, lon, color], index) => {
      const mapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
      const branchId = branchIdByName.get(BRANCH_FOR_SLUG[slug]) || index + 1;
      insertBranchDetail.run(branchId, slug, tagline, opens, closes, friday, lat, lon, mapUrl, color);
    });

    // Configuration the owner edits in Settings. Nothing secret is seeded: the
    // payment handle and the site address are values, not keys.
    const SETTINGS = [
      ['site.name', 'Auto Hub', 'The name on every page and document.'],
      ['site.publicUrl', 'http://localhost:3000', 'The address customers use. Set this when the site goes live.'],
      ['payment.enabled', '1', 'Accept deposit transfers to the receiving number below.'],
      ['payment.handle', '01223291624', 'The InstaPay address / wallet number a customer transfers the deposit to.'],
      // 188: reading a report and taking a file out of the shop are separate.
      ['reports.exportRoles', 'admin,employee', 'Which roles may export a report: a comma list of admin, employee, manager.'],
      ['payment.bankName', '', 'Optional: the bank name shown next to the transfer instructions.'],
      ['whatsapp.connected', '0', 'Set to 1 only after a WhatsApp Business account is connected.'],
      ['whatsapp.businessNumber', '201223291624', 'The number messages would be sent from.'],
      ['signature.provider', 'local', 'local = the drawn signature we ship; a certified provider would replace it.'],
      ['app.version', '2.0', 'Shown in the footer and in the API response headers.'],
      // 165: the owner sets the discount limit and what happens over it. 5,000
      // EGP is the shop's default and it is his to change on the settings page;
      // clearing it is how the shop turns the rule off.
      ['discount.approvalLimit', '5000', 'A discount above this many EGP needs the owner. Empty = no limit.'],
      ['discount.overLimit', 'approval', 'approval = the sale waits for the owner; refuse = the sale is blocked.'],
    ];
    const insertSetting = db.prepare('INSERT INTO Setting (Key, Value, UpdatedAt) VALUES (?, ?, ?)');
    for (const [key, value] of SETTINGS) insertSetting.run(key, value, at(-40, 9));

    // A short walk-around video on the first few cars.
    const insertVideo = db.prepare('INSERT INTO CarVideo (CarID, Title, Url, AddedAt) VALUES (?, ?, ?, ?)');
    const VIDEOS = [
      ['Walk-around: exterior and interior', 'https://www.youtube.com/results?search_query=toyota+corolla+2026+review'],
      ['Cold start and engine bay', 'https://www.youtube.com/results?search_query=toyota+corolla+2026+engine'],
    ];
    carIds.slice(0, 3).forEach((carId, index) => {
      const [title, url] = VIDEOS[index % VIDEOS.length];
      insertVideo.run(carId, title, url, at(-20, 12));
    });

    // Customer requests of each kind, so the staff screens have something real.
    const insertStockAlert = db.prepare(
      'INSERT INTO StockAlert (CustomerID, Name, Phone, Brand, Model, BodyType, BranchID, CreatedAt, Status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    /* 197: the customer demo login is the first customer, so it carries one of
       each kind of its own - a stock alert, a price alert, a request, a finance
       application and a chat - and the account page is full when somebody signs
       in as it. */
    insertStockAlert.run(1, 'أحمد سمير', '01011122233', 'Hyundai', 'Tucson', 'SUV', 2, at(-4, 12), 'Waiting');
    insertStockAlert.run(2, 'منى خالد', '01001234567', 'Chery', 'Tiggo 9', 'SUV', 3, at(-6, 11), 'Waiting');
    insertStockAlert.run(null, 'حسن كمال', '01122334455', 'Toyota', 'Land Cruiser', 'SUV', 1, at(-3, 16), 'Waiting');
    insertStockAlert.run(2, 'منى خالد', '01001234567', 'BYD', 'Seal', 'Sedan', 4, at(-14, 12), 'Notified');
    insertStockAlert.run(null, 'Ali Fathy', '01099887766', 'Skoda', 'Kodiaq', 'SUV', 2, at(-26, 15), 'Closed');

    const insertPriceAlert = db.prepare(
      'INSERT INTO PriceAlert (CustomerID, CarID, Phone, TargetPrice, CreatedAt, Status) VALUES (?, ?, ?, ?, ?, ?)',
    );
    if (carIds[2]) insertPriceAlert.run(1, carIds[2], '01011122233', 1200000, at(-7, 17), 'Watching');
    if (carIds[3]) insertPriceAlert.run(2, carIds[3], '01001234567', 1100000, at(-9, 13), 'Watching');
    if (carIds[4]) insertPriceAlert.run(3, carIds[4], '01122334455', 950000, at(-16, 9), 'Notified');
    if (carIds[5]) insertPriceAlert.run(null, carIds[5], '01233445566', 700000, at(-30, 18), 'Cancelled');

    const insertImport = db.prepare(
      'INSERT INTO ImportRequest (CustomerID, Name, Phone, Brand, Model, ModelYear, Budget, Notes, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    insertImport.run(2, 'منى خالد', '01001234567', 'Volkswagen', 'Golf GTI', 2026, 2200000, 'Manual gearbox preferred, white or red.', 'New', at(-5, 10));
    insertImport.run(null, 'Sherif Nabil', '01233445566', 'Ford', 'F-150', 2025, 5000000, 'Import from the Gulf if possible.', 'Quoted', at(-11, 14));
    insertImport.run(3, 'Youssef Adel', '01011223344', 'Cupra', 'Formentor', 2025, 1900000, 'Automatic, any dark colour.', 'Ordered', at(-38, 11));
    insertImport.run(null, 'Hala Mostafa', '01288776655', 'Mazda', 'CX-60', 2024, 2400000, 'The customer bought locally instead.', 'Closed', at(-52, 13));

    const insertTradeIn = db.prepare(
      'INSERT INTO TradeIn (CustomerID, Name, Phone, Brand, Model, ModelYear, Mileage, Condition, OfferLow, OfferHigh, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    insertTradeIn.run(1, 'أحمد سمير', '01011122233', 'Kia', 'Cerato', 2018, 132000, 'Good', 390000, 450000, 'Estimated', at(-5, 13));
    insertTradeIn.run(2, 'منى خالد', '01001234567', 'Hyundai', 'Elantra', 2019, 96000, 'Good', 480000, 545000, 'Inspected', at(-8, 12));
    insertTradeIn.run(null, 'نور سالم', '01555667788', 'Kia', 'Cerato', 2017, 148000, 'Fair', 330000, 395000, 'Estimated', at(-2, 15));
    insertTradeIn.run(3, 'Youssef Adel', '01011223344', 'Nissan', 'Sunny', 2020, 74000, 'Very good', 520000, 580000, 'Accepted', at(-20, 10));
    insertTradeIn.run(null, 'Hala Mostafa', '01288776655', 'Fiat', 'Tipo', 2015, 210000, 'Poor', 180000, 230000, 'Declined', at(-33, 16));

    const insertFinance = db.prepare(
      'INSERT INTO FinanceApplication (CustomerID, CarID, Name, Phone, DownPayment, Months, MonthlyIncome, Employer, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    insertFinance.run(1, carIds[1] || carIds[0], 'أحمد سمير', '01011122233', 200000, 48, 21000, 'Vodafone Egypt', 'Submitted', at(-3, 16));
    insertFinance.run(2, carIds[4] || carIds[0], 'منى خالد', '01001234567', 300000, 48, 24000, 'Cairo University', 'Submitted', at(-4, 11));
    insertFinance.run(3, carIds[6] || carIds[0], 'Youssef Adel', '01011223344', 400000, 60, 31000, 'Elsewedy Electric', 'In review', at(-9, 14));
    insertFinance.run(4, carIds[7] || carIds[1], 'Sara Fouad', '01144556677', 250000, 36, 22000, 'Banque Misr', 'Approved', at(-18, 12));
    insertFinance.run(5, carIds[8] || carIds[2], 'Hala Mostafa', '01288776655', 150000, 72, 9000, 'Self employed', 'Declined', at(-25, 17));

    /* 197: the customer demo login asks about a car too, so its own account
       page shows a request in progress. */
    insertRequest.run(carIds[2] || carIds[0], 1, 2, 1250000, 'Cash', at(-6, 12), 'Pending');

    // A deposit transfer waiting for the staff to check the receipt.
    const pendingRequest = insertRequest.run(
      carIds[9] || carIds[0],
      3,
      2,
      900000,
      'Bank Transfer',
      at(-2, 10),
      'Pending',
    );
    db.prepare(
      'INSERT INTO Payment (PurchaseRequestID, CustomerID, Method, Amount, Reference, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(Number(pendingRequest.lastInsertRowid), 3, 'InstaPay', 50000, 'IP-88214', 'Awaiting review', at(-2, 11));

    // The other two states a deposit can end in, so the payments desk is not a
    // list of one thing.
    const insertPayment = db.prepare(
      'INSERT INTO Payment (PurchaseRequestID, CustomerID, Method, Amount, Reference, Status, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    const confirmedRequest = insertRequest.run(carIds[14] || carIds[1], 4, 2, 800000, 'Bank Transfer', at(-19, 12), 'Pending');
    insertPayment.run(Number(confirmedRequest.lastInsertRowid), 4, 'Bank Transfer', 100000, 'BT-77120', 'Confirmed', at(-18, 15));
    const rejectedRequest = insertRequest.run(carIds[15] || carIds[2], 5, 3, 650000, 'Bank Transfer', at(-27, 10), 'Pending');
    insertPayment.run(Number(rejectedRequest.lastInsertRowid), 5, 'InstaPay', 30000, 'IP-66120', 'Rejected', at(-26, 13));

    // One chat the bot answered and one that was handed to a person.
    const insertThread = db.prepare(
      'INSERT INTO ChatThread (CustomerID, GuestKey, Name, Phone, Status, CreatedAt, UpdatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    /* 197: the customer demo login has a thread of its own, so /account is not
       a page of empty states when somebody signs in as it. */
    const threadOwn = Number(
      insertThread.run(1, null, 'أحمد سمير', '01011122233', 'Answered', at(-2, 18), at(-2, 18)).lastInsertRowid,
    );
    const threadOne = Number(
      insertThread.run(2, null, 'منى خالد', '01001234567', 'Answered', at(-1, 20), at(-1, 20)).lastInsertRowid,
    );
    const threadTwo = Number(
      insertThread.run(null, 'guest-demo-1', 'Visitor', null, 'Waiting for staff', at(0, 9), at(0, 9)).lastInsertRowid,
    );
    const insertChat = db.prepare(
      'INSERT INTO ChatMessage (ThreadID, Author, Body, CreatedAt) VALUES (?, ?, ?, ?)',
    );
    insertChat.run(threadOwn, 'Customer', 'الضمان على النيسان كام سنة؟', at(-2, 18));
    insertChat.run(threadOwn, 'Bot', 'الضمان 3 سنين أو 100 ألف كيلومتر، الأقرب أولاً. تحب أحجزلك معاينة؟', at(-2, 18));
    insertChat.run(threadOne, 'Customer', 'عايز أعرف قسط تيجو 8 على 5 سنين', at(-1, 20));
    insertChat.run(threadOne, 'Bot', 'على 5 سنين بمقدم 20% القسط التقريبي حوالي 18,400 جنيه في الشهر. تحب أحوّلك لموظف يراجع الأرقام معاك؟', at(-1, 20));
    insertChat.run(threadOne, 'Customer', 'لأ شكراً، كفاية كده', at(-1, 21));
    insertChat.run(threadTwo, 'Customer', 'Is the Tiggo 8 available in Alexandria?', at(0, 9));

    const threadThree = Number(
      insertThread.run(3, null, 'Youssef Adel', '01011223344', 'Closed', at(-6, 12), at(-5, 10)).lastInsertRowid,
    );
    insertChat.run(threadThree, 'Customer', 'الفواتير بتوصل إيميل ولا ورق؟', at(-6, 12));
    insertChat.run(threadThree, 'Staff', 'بتوصلك على الإيميل ونسخة ورقية مع العربية.', at(-5, 10));

    // A notice of the kind the desk raises on its own: a transfer waiting.
    db.prepare(
      'INSERT INTO Notification (Kind, Title, Body, Link, CreatedAt) VALUES (?, ?, ?, ?, ?)',
    ).run('payment', 'Deposit waiting for review', 'A customer sent an InstaPay receipt. Confirm it on the deposit transfers page.', '/staff/payments', at(-1, 8));

    // The message a booking confirmation would have sent, recorded as not
    // connected because no WhatsApp Business account exists yet.
    db.prepare(
      'INSERT INTO Outbox (Channel, ToPhone, Template, Body, RelatedType, RelatedID, Status, CreatedAt, Note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      'WhatsApp',
      '201001234567',
      'test_drive_confirmed',
      'Auto Hub: your test drive is confirmed for Saturday 11:30 am at the Cairo branch.',
      'TestDrive',
      1,
      'Not connected',
      at(-1, 9),
      'No WhatsApp Business account connected yet.',
    );

    // Catalogue views: a week of traffic, weighted so one car and one model
    // clearly lead on the analytics page of a fresh install.
    const viewCars = db
      .prepare("SELECT CarID, Brand, Model FROM Car WHERE Status = 'Available' ORDER BY CarID LIMIT 12")
      .all();
    const insertView = db.prepare('INSERT INTO CarView (CarID, Brand, Model, ViewedAt) VALUES (?, ?, ?, ?)');
    const viewWeight = [9, 7, 6, 5, 4, 4, 3, 3, 2, 2, 1, 1];
    viewCars.forEach((car, index) => {
      const times = viewWeight[index] || 1;
      for (let n = 0; n < times; n += 1) {
        insertView.run(car.CarID, car.Brand, car.Model, at(-((n * 3 + index) % 7), 9 + (n % 9), (n * 7) % 60));
      }
    });

    // A saved search for the demo customer with one price drop already caught,
    // so the account page shows the feature working instead of an empty box.
    const searchId = Number(
      db
        .prepare(
          `INSERT INTO SavedSearch (CustomerID, Label, Brand, Model, BodyType, MaxPrice, CreatedAt, Status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')`,
        )
        .run(1, 'تويوتا SUV حتى 2,500,000 ج.م', 'Toyota', null, 'SUV', 2500000, at(-6, 12)).lastInsertRowid,
    );
    const droppedCar = db
      .prepare(
        `SELECT c.CarID, c.Price FROM Car c JOIN CarSpec sp ON sp.CarID = c.CarID
         WHERE c.Brand = 'Toyota' AND sp.BodyType = 'SUV' AND c.Status = 'Available'
         ORDER BY c.Price LIMIT 1`,
      )
      .get();
    if (droppedCar) {
      db.prepare(
        'INSERT INTO SavedSearchHit (SearchID, CarID, OldPrice, NewPrice, CreatedAt) VALUES (?, ?, ?, ?, ?)',
      ).run(searchId, droppedCar.CarID, Number(droppedCar.Price) + 60000, Number(droppedCar.Price), at(-2, 15));
    }

    // Derive every car status from the records above.
    refreshAllCarStatuses(db);

    /* 205: a job's total is the sum of its lines from here on. The demo's jobs
       were written with a typed cost, so each one gets the carried-over line
       that keeps its figure exactly where it was. */
    /* 205: one job carries an adjustment, so the demo shows the third line with
       a reason a reader can see. It goes in before the back-fill, which then
       accounts for it, so the job's total is still the figure it always had. */
    const discountJob = db
      .prepare(
        `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
         WHERE s.Status = 'Completed' ORDER BY m.Cost DESC LIMIT 1`,
      )
      .get();
    if (discountJob) {
      db.prepare(
        "INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason, ApprovedAt) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))",
      ).run(discountJob.id, -300, 'Regular customer discount');
    }

    require('./job-costs').backfillJobCosts(db);

    /* 205: a few jobs carry real hours instead of a carried-over line, so the
       demo shows labour because it has labour. The hours are derived from the
       cost the job already had - five hundred pounds an hour divides every one
       of these totals exactly - so no figure on any report moves. */
    const labourJobs = db
      .prepare(
        `SELECT m.MaintenanceID AS id, m.Cost AS cost,
                COALESCE((SELECT SUM(p.Quantity * p.UnitPrice) FROM JobPart p WHERE p.MaintenanceID = m.MaintenanceID), 0) AS parts
         FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
         WHERE s.Status IN ('Completed', 'In Progress')
         ORDER BY parts DESC, m.MaintenanceID LIMIT 3`,
      )
      .all();
    const setLabour = db.prepare('UPDATE Maintenance SET LabourHours = ?, LabourRate = ? WHERE MaintenanceID = ?');
    // Only the carried-over line: a job may already carry a real adjustment, and
    // hours replace the migration's line, not the workshop's own.
    const dropCarried = db.prepare('DELETE FROM JobAdjustment WHERE MaintenanceID = ? AND Reason = ?');
    for (const job of labourJobs) {
      const labour = Math.round((Number(job.cost) - Number(job.parts)) * 100) / 100;
      if (labour <= 0 || Math.round(labour * 100) % 500 !== 0) continue;
      // A demo sheet that reads «0.86 hours» is a demo that looks computed. Only
      // a job whose labour lands on a whole minute gets hours, and the rest keep
      // the carried-over line their old total came with.
      const hours = labour / 500;
      if (Math.abs(hours * 60 - Math.round(hours * 60)) > 1e-9) continue;
      setLabour.run(hours, 500, job.id);
      dropCarried.run(job.id, require('./job-costs').CARRIED_OVER);
      require('./job-costs').recomputeJobCost(db, job.id);
    }

    /* 214: the last two jobs are made outside the loop above - the showroom's own
       periodic service and the demo customer's brake check - so any job still
       without a technician gets one here, in its branch's turn. */
    const unassigned = db
      .prepare(
        `SELECT m.MaintenanceID AS id, c.BranchID AS branchId FROM Maintenance m JOIN Car c ON c.CarID = m.CarID
         WHERE m.TechnicianID IS NULL ORDER BY m.MaintenanceID`,
      )
      .all();
    for (const job of unassigned) {
      const techs = techniciansByBranch.get(Number(job.branchId)) || [];
      if (!techs.length) continue;
      const index = jobCountByBranch.get(Number(job.branchId)) || 0;
      jobCountByBranch.set(Number(job.branchId), index + 1);
      db.prepare('UPDATE Maintenance SET TechnicianID = ? WHERE MaintenanceID = ?').run(techs[index % techs.length], job.id);
    }

    /* 217: the two most recently finished jobs carry a warranty, so a printed
       sheet shows the cover on a fresh install. Nothing new is invented: the
       warranty is a promise on work the demo already has. */
    const finished = db
      .prepare(
        `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
         WHERE s.Status = 'Completed' ORDER BY s.UpdatedAt DESC LIMIT 2`,
      )
      .all();
    for (const job of finished) {
      db.prepare('UPDATE Maintenance SET WarrantyMonths = 6 WHERE MaintenanceID = ?').run(job.id);
    }
    // 218: one older finished job was done under the warranty the workshop had
    // already given, so its sheet carries no prices.
    const covered = db
      .prepare(
        `SELECT m.MaintenanceID AS id FROM Maintenance m JOIN ServiceStatus s ON s.MaintenanceID = m.MaintenanceID
         WHERE s.Status = 'Completed'
           AND EXISTS (SELECT 1 FROM JobPart p WHERE p.MaintenanceID = m.MaintenanceID)
         ORDER BY s.UpdatedAt ASC LIMIT 1`,
      )
      .get();
    if (covered) db.prepare('UPDATE Maintenance SET WarrantyRepair = 1 WHERE MaintenanceID = ?').run(covered.id);

    /* 228: a parts shelf in every branch, holding the parts the demo's jobs fitted,
       plus a couple more, so the count is not empty and the low-stock case exists. */
    const insertPart = db.prepare('INSERT OR IGNORE INTO Part (BranchID, Name, Stock, UnitPrice) VALUES (?, ?, ?, ?)');
    const usedParts = db
      .prepare('SELECT DISTINCT p.Description, p.UnitPrice FROM JobPart p ORDER BY p.Description')
      .all();
    for (const branch of db.prepare('SELECT BranchID FROM Branch ORDER BY BranchID').all()) {
      usedParts.forEach((part, index) => {
        insertPart.run(branch.BranchID, part.Description, 8 - (index % 6), part.UnitPrice || 0);
      });
      insertPart.run(branch.BranchID, 'فلتر هواء', 4, 450);
      insertPart.run(branch.BranchID, 'زيت فرامل', 2, 380);
    }

    /* 222: every car carries the plate it would have on the road, so a car can be
       found by the number a customer reads out. The letters are the Egyptian series
       and the digits follow the stock id, so a demo plate is stable across reseeds. */
    const plateLetters = ['أ ب ج', 'د ه و', 'ز ح ط', 'ي ك ل', 'م ن س', 'ع ف ص'];
    const carsWithoutPlate = db.prepare('SELECT CarID FROM Car WHERE Plate IS NULL ORDER BY CarID').all();
    const setPlate = db.prepare('UPDATE Car SET Plate = ? WHERE CarID = ?');
    carsWithoutPlate.forEach((row) => {
      const letters = plateLetters[row.CarID % plateLetters.length];
      setPlate.run(`${letters} ${String(1000 + row.CarID)}`, row.CarID);
    });

    /* 219: a service interval for the models the workshop actually services, taken
       from the cars that have a service record. Any other model keeps the
       workshop default, which is what the app used before this table existed. */
    const servicedModels = db
      .prepare(
        `SELECT DISTINCT c.Brand, c.Model FROM Car c JOIN Maintenance m ON m.CarID = c.CarID ORDER BY c.Brand, c.Model`,
      )
      .all();
    const insertSchedule = db.prepare(
      'INSERT OR IGNORE INTO ModelSchedule (Brand, Model, IntervalKm, IntervalMonths) VALUES (?, ?, ?, ?)',
    );
    const intervals = [
      [10000, 6],
      [15000, 12],
      [5000, 6],
      [20000, 12],
    ];
    servicedModels.forEach((car, index) => {
      const [km, months] = intervals[index % intervals.length];
      insertSchedule.run(car.Brand, car.Model, km, months);
    });
    /* Two models the workshop puts on its severe-duty cycle - dusty city driving,
       so three months or five thousand kilometres. That is a policy, not an event:
       it is why those cars sit on the reminder list while the rest are months away. */
    for (const [brand, model] of [['BMW', '320i'], ['Hyundai', 'Elantra']]) {
      db.prepare('UPDATE ModelSchedule SET IntervalKm = 5000, IntervalMonths = 3 WHERE Brand = ? AND Model = ?').run(brand, model);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
    /* 481: a few cars that have stood over sixty days and were marked down for
       it, so the aged-and-marked-down report has something real to show on a
       fresh install. Each cut ends at the price the car carries now, so no
       current price, total or report moves. */
  /* It has to run after the sales, because a sale is what turns a car from
     available to sold: picking the aged stock earlier picked cars that were
     about to be sold. */
  const insertMarkdown = db.prepare(
    'INSERT INTO CarPriceHistory (CarID, OldPrice, NewPrice, Reason, ChangedBy, ChangedAt) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const slowToSell = db
    .prepare(
      `SELECT CarID, Price FROM Car
       WHERE Status = 'Available' AND DeletedAt IS NULL AND ArrivalDate IS NOT NULL
         AND julianday('now') - julianday(ArrivalDate) > 60
         AND NOT EXISTS (SELECT 1 FROM LiveSale s WHERE s.CarID = Car.CarID)
       ORDER BY CarID LIMIT 3`,
    )
    .all();
  const cuts = [40000, 25000, 60000];
  slowToSell.forEach((car, index) => {
    insertMarkdown.run(car.CarID, Number(car.Price) + cuts[index], Number(car.Price), 'Slow seller markdown', 1, at(-(15 + index * 4), 12));
  });
  return { seeded: true };
}

module.exports = { seed, at };
