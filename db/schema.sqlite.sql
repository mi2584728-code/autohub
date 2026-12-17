-- ============================================================================
-- Auto Hub - SQLite version of db/schema.sql (used by the demo so that the
-- app runs with no database server installed). Same tables, same keys.
-- ============================================================================

-- Foreign keys are switched on by the app after this file runs; switching
-- them on here would make the DROP statements below fail on a populated database.

DROP TABLE IF EXISTS ActivityLog;
DROP TABLE IF EXISTS CarSpec;
DROP TABLE IF EXISTS ServiceStatus;
DROP TABLE IF EXISTS PurchaseRequest;
DROP TABLE IF EXISTS StaffAccount;
DROP TABLE IF EXISTS Maintenance;
DROP TABLE IF EXISTS TestDriveNote;
DROP TABLE IF EXISTS TestDrive;
DROP TABLE IF EXISTS SaleTradeIn;
DROP TABLE IF EXISTS Sale;
DROP TABLE IF EXISTS Car;
DROP TABLE IF EXISTS Employee;
DROP TABLE IF EXISTS Customer;
DROP TABLE IF EXISTS Branch;

-- ------------------------- the seven diagram tables -------------------------
CREATE TABLE Branch (
  BranchID  INTEGER PRIMARY KEY AUTOINCREMENT,
  Name      TEXT NOT NULL,
  Location  TEXT NOT NULL,
  Phone     TEXT NOT NULL,
  ClosedAt  TEXT NULL, -- 190: closed, not deleted: the cars, sales and staff stay
  CountEveryDays INTEGER NOT NULL DEFAULT 7, -- 195: how often the branch should be counted
  DeliveryDays   INTEGER, -- 474: days from a confirmed sale to the customer's door
  Latitude  REAL, -- 456: where the branch is, for the map; NULL until somebody knows
  Longitude REAL
);

CREATE TABLE Employee (
  EmployeeID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name       TEXT NOT NULL,
  Role       TEXT NOT NULL CHECK (Role IN ('Admin', 'Sales Employee', 'Manager')), -- 187: a manager reads the money, changes nothing
  Salary     REAL NOT NULL DEFAULT 0,
  Phone      TEXT NOT NULL,
  BranchID   INTEGER NOT NULL REFERENCES Branch (BranchID)
);

CREATE TABLE Customer (
  CustomerID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name       TEXT NOT NULL,
  Phone      TEXT NOT NULL,
  Email      TEXT NOT NULL UNIQUE,
  Password   TEXT NOT NULL
);

-- A person's own settings, so a choice follows them to another browser instead
-- of living only in one session.
CREATE TABLE UserPreference (
  Kind  TEXT NOT NULL, -- 'customer' or 'employee'
  UserID INTEGER NOT NULL,
  Theme TEXT NOT NULL DEFAULT 'light',
  PRIMARY KEY (Kind, UserID)
);

CREATE TABLE Car (
  CarID    INTEGER PRIMARY KEY AUTOINCREMENT,
  Brand    TEXT NOT NULL,
  Model    TEXT NOT NULL,
  Year     INTEGER NOT NULL CHECK (Year BETWEEN 1950 AND 2100),
  Color    TEXT NOT NULL,
  Price    REAL NOT NULL CHECK (Price >= 0),
  Status   TEXT NOT NULL DEFAULT 'Available'
           CHECK (Status IN ('Available', 'Reserved', 'Sold', 'In Maintenance')),
  BranchID INTEGER NOT NULL REFERENCES Branch (BranchID),
  ArrivalDate TEXT, -- when the car reached the showroom; stock ageing counts from here
  VIN TEXT, -- the vehicle identification number, when staff have recorded it
  Featured INTEGER NOT NULL DEFAULT 0, -- 114: pinned to the top of the catalogue
  FeaturedRank INTEGER, -- 115: the order among the featured cars; lower first
  Mileage INTEGER, -- 120: the odometer reading in km; NULL when nobody recorded one
  Plate TEXT, -- 222: the registration plate, so a car can be found by the number on it
  PlateCountry TEXT NOT NULL DEFAULT 'EG', -- 223: whose plate shape the number is checked against
  HoldUntil TEXT, -- a customer can hold the car for a few hours while they decide
  HoldCustomerID INTEGER, -- who holds it; cleared when the hold expires or is released
  DeletedAt TEXT -- set when a car is removed; a restore clears it
);

CREATE TABLE Sale (
  SaleID        INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID         INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID    INTEGER NOT NULL REFERENCES Customer (CustomerID),
  EmployeeID    INTEGER NOT NULL REFERENCES Employee (EmployeeID),
  SaleDate      TEXT NOT NULL,
  Amount        REAL NOT NULL,
  PaymentMethod TEXT NOT NULL CHECK (PaymentMethod IN ('Cash', 'Card', 'Bank Transfer', 'Installments')),
  VoidedAt      TEXT NULL, -- 155: set when the sale is voided; the row stays
  VoidedBy      INTEGER NULL, -- 156: who voided it
  VoidReason    TEXT NULL, -- and why
  VoidNote      TEXT NULL
);

-- 155: every live figure reads this view, so a voided sale is out of the books
-- by construction rather than by remembering a WHERE clause in forty queries.
CREATE VIEW LiveSale AS SELECT * FROM Sale WHERE VoidedAt IS NULL;

-- 148: the car the customer handed in as part of the deal. One per sale, so the
-- sale's own id is the key; the diagram's Sale keeps exactly its attributes.
CREATE TABLE SaleTradeIn (
  SaleID     INTEGER PRIMARY KEY REFERENCES Sale (SaleID) ON DELETE CASCADE,
  Brand      TEXT NOT NULL,
  Model      TEXT NOT NULL,
  ModelYear  INTEGER NOT NULL,
  Plate      TEXT NULL,
  Mileage    INTEGER NOT NULL DEFAULT 0,
  Value      REAL NOT NULL,
  Note       TEXT NULL,
  CreatedAt  TEXT NOT NULL
);

-- 165: a discount over the shop's limit waits here for a manager. The sale is
-- not written until the manager approves, and the row keeps the deal exactly as
-- the salesperson proposed it.
CREATE TABLE DiscountApproval (
  ApprovalID    INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID         INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID    INTEGER NOT NULL REFERENCES Customer (CustomerID),
  EmployeeID    INTEGER NOT NULL REFERENCES Employee (EmployeeID),
  AskingPrice   REAL NOT NULL,
  Amount        REAL NOT NULL,
  PaymentMethod TEXT NOT NULL,
  TradeIn       TEXT NULL,
  Status        TEXT NOT NULL DEFAULT 'Pending' CHECK (Status IN ('Pending', 'Approved', 'Rejected')),
  RequestedAt   TEXT NOT NULL,
  DecidedBy     INTEGER NULL REFERENCES Employee (EmployeeID),
  DecidedAt     TEXT NULL,
  Note          TEXT NULL,
  SaleID        INTEGER NULL REFERENCES Sale (SaleID)
);
CREATE INDEX idx_discount_approval_status ON DiscountApproval (Status);

CREATE TABLE TestDrive (
  TestDriveID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID       INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID  INTEGER NOT NULL REFERENCES Customer (CustomerID),
  DriveDate   TEXT NOT NULL,
  Status      TEXT NOT NULL DEFAULT 'Pending'
              CHECK (Status IN ('Pending', 'Confirmed', 'Completed', 'NoShow', 'Cancelled'))
);

-- 137: what the salesperson wrote after the drive. A note belongs to the
-- booking, not to the customer, so it lives beside TestDrive instead of adding
-- an attribute to the entity the assignment draws.
CREATE TABLE TestDriveNote (
  NoteID      INTEGER PRIMARY KEY AUTOINCREMENT,
  TestDriveID INTEGER NOT NULL REFERENCES TestDrive (TestDriveID) ON DELETE CASCADE,
  EmployeeID  INTEGER NULL REFERENCES Employee (EmployeeID),
  Note        TEXT NOT NULL,
  CreatedAt   TEXT NOT NULL
);

CREATE TABLE Maintenance (
  MaintenanceID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID         INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID    INTEGER NOT NULL REFERENCES Customer (CustomerID),
  ServiceDate   TEXT NOT NULL,
  Description   TEXT NOT NULL,
  Mileage       INT NULL, -- 202: the odometer at this visit
  Cost          REAL NOT NULL DEFAULT 0, -- 205: the sum of the job's lines, written by src/job-costs.js
  LabourHours   REAL NOT NULL DEFAULT 0, -- 205: hours charged, at LabourRate
  LabourRate    REAL NOT NULL DEFAULT 0,
  BayID         INTEGER NULL REFERENCES ServiceBay (BayID), -- 208: the bay the car is worked in
  TechnicianID  INTEGER NULL REFERENCES Technician (TechnicianID), -- 213: who did the work
  TechnicianNote TEXT NULL, -- 213: what they found
  WarrantyMonths INTEGER NULL, -- 217: how many months the workshop stands behind the work
  WarrantyRepair INTEGER NOT NULL DEFAULT 0, -- 218: done under warranty, so the customer pays nothing
  ClosingNote TEXT -- 227: what was done, written when the job is closed

);

-- 204: the parts a job used. A job card lists them, and their line totals are what
-- the customer is paying for beyond the labour the job was booked at.
CREATE TABLE JobPart (
  PartID        INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Description   TEXT NOT NULL,
  Quantity      INTEGER NOT NULL DEFAULT 1,
  UnitPrice     REAL NOT NULL DEFAULT 0
);

CREATE INDEX idx_jobpart_job ON JobPart (MaintenanceID);

-- 205: a charge that is neither hours nor parts - a diagnostic fee, a callout, a
-- discount for a regular. Signed, and with a required reason.
CREATE TABLE JobAdjustment (
  AdjustmentID  INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Amount        REAL    NOT NULL,
  Reason        TEXT    NOT NULL,
  ApprovedAt    TEXT    NULL -- 211: null while the customer has not said yes
);

CREATE INDEX idx_jobadjustment_job ON JobAdjustment (MaintenanceID);

-- 208: a bay in a branch workshop. A job is worked in one, and 209 keeps two
-- cars out of the same bay at the same time.
CREATE TABLE ServiceBay (
  BayID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID INTEGER NOT NULL REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Name     TEXT    NOT NULL,
  Active   INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_servicebay_branch ON ServiceBay (BranchID);

-- 212: a photograph of the fault, taken by the workshop and attached to the job.
CREATE TABLE JobPhoto (
  JobPhotoID    INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Url           TEXT    NOT NULL,
  FileName      TEXT    NULL,
  Caption       TEXT    NULL,
  UploadedAt    TEXT    NOT NULL
);

CREATE INDEX idx_jobphoto_job ON JobPhoto (MaintenanceID);

-- 213: the workshop's own technicians. They are not app users: a technician
-- works on cars, and the office keeps the record.
CREATE TABLE Technician (
  TechnicianID INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID     INTEGER NOT NULL REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Name         TEXT    NOT NULL,
  Active       INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_technician_branch ON Technician (BranchID);

-- 219: how often a model wants servicing. The workshop's default applies to any
-- model nobody has set an interval for.
-- 228: the parts shelf. A workshop counts what it has before it promises a repair.
CREATE TABLE Part (
  PartID     INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID   INTEGER NOT NULL REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Name       TEXT    NOT NULL,
  Stock      INTEGER NOT NULL DEFAULT 0,
  UnitPrice  REAL    NOT NULL DEFAULT 0,
  ReorderLevel INTEGER NOT NULL DEFAULT 3, -- 229: below this, the shelf wants ordering
  UNIQUE (BranchID, Name)
);

CREATE INDEX idx_part_branch ON Part (BranchID);

-- 226: a finished job that had to be opened again, and why. The row stays after
-- the job is closed the second time: it is part of the job's history.
CREATE TABLE JobReopen (
  ReopenID      INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Reason        TEXT    NOT NULL,
  ReopenedBy    INTEGER NULL,
  ReopenedAt    TEXT    NOT NULL
);

CREATE INDEX idx_jobreopen_job ON JobReopen (MaintenanceID);

CREATE TABLE ModelSchedule (
  ModelScheduleID INTEGER PRIMARY KEY AUTOINCREMENT,
  Brand           TEXT    NOT NULL,
  Model           TEXT    NOT NULL,
  IntervalKm      INTEGER NOT NULL,
  IntervalMonths  INTEGER NOT NULL,
  UNIQUE (Brand, Model)
);

-- ------------------------- supporting tables -------------------------------
CREATE TABLE StaffAccount (
  EmployeeID    INTEGER PRIMARY KEY REFERENCES Employee (EmployeeID) ON DELETE CASCADE,
  Email         TEXT NOT NULL UNIQUE,
  Password      TEXT NOT NULL,
  DeactivatedAt TEXT NULL, -- 181: set when an admin switched this login off
  ReadOnly      INTEGER NOT NULL DEFAULT 0 -- 186: a demo login that may look, not change
);

CREATE TABLE PurchaseRequest (
  PurchaseRequestID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID             INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID        INTEGER NOT NULL REFERENCES Customer (CustomerID),
  EmployeeID        INTEGER NOT NULL REFERENCES Employee (EmployeeID),
  Amount            REAL NOT NULL,
  PaymentMethod     TEXT NOT NULL CHECK (PaymentMethod IN ('Cash', 'Card', 'Bank Transfer', 'Installments')),
  RequestedAt       TEXT NOT NULL,
  Status            TEXT NOT NULL DEFAULT 'Pending'
                    CHECK (Status IN ('Pending', 'Confirmed', 'Cancelled')),
  SaleID            INTEGER REFERENCES Sale (SaleID)
);

CREATE TABLE ServiceStatus (
  MaintenanceID INTEGER PRIMARY KEY REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Status        TEXT NOT NULL DEFAULT 'Scheduled'
                CHECK (Status IN ('Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled')),
  UpdatedAt     TEXT NOT NULL
);

CREATE TABLE ActivityLog (
  LogID     INTEGER PRIMARY KEY AUTOINCREMENT,
  ActorType TEXT NOT NULL,
  ActorID   INTEGER,
  ActorName TEXT NOT NULL,
  Action    TEXT NOT NULL,
  Details   TEXT NOT NULL,
  CreatedAt TEXT NOT NULL
);

CREATE TABLE BranchTaxInfo (
  BranchID              INTEGER PRIMARY KEY REFERENCES Branch (BranchID) ON DELETE CASCADE,
  TaxRegistrationNumber TEXT NOT NULL,
  CommercialRegister    TEXT NOT NULL
);

CREATE TABLE CarPhoto (
  PhotoID    INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID      INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  Url        TEXT NOT NULL,
  FileName   TEXT,
  Caption    TEXT,
  IsPrimary  INTEGER NOT NULL DEFAULT 0,
  SortOrder  INTEGER NOT NULL DEFAULT 0,
  UploadedAt TEXT NOT NULL
);

-- The specification behind a car: body type, fuel, gearbox and so on. The
-- diagram's Car table keeps exactly its seven attributes, so anything a modern
-- car site filters on lives here, one row per car.
CREATE TABLE CarSpec (
  CarID        INTEGER PRIMARY KEY REFERENCES Car (CarID) ON DELETE CASCADE,
  BodyType     TEXT NOT NULL,
  Fuel         TEXT NOT NULL,
  Transmission TEXT NOT NULL,
  Seats        INTEGER NOT NULL DEFAULT 5,
  EngineCC     INTEGER NOT NULL DEFAULT 0,
  Power        INTEGER NOT NULL DEFAULT 0,
  Origin       TEXT,
  SafetyRating   INTEGER, -- 472: 1 to 5, NULL when the showroom has no record
  WarrantyMonths INTEGER  -- 473: months of warranty, NULL when none is recorded
);

-- ================= PART 3: operations (approved extras) =====================
-- Suppliers and purchase orders, price history, insurance and licence dates,
-- and the record of a cancelled sale. None of these change the seven entities
-- of the diagram.

CREATE TABLE Supplier (
  SupplierID    INTEGER PRIMARY KEY AUTOINCREMENT,
  Name          TEXT NOT NULL,
  ContactPerson TEXT,
  Phone         TEXT,
  Email         TEXT,
  Address       TEXT,
  Category      TEXT,
  CreatedAt     TEXT NOT NULL
);

CREATE TABLE PurchaseOrder (
  PurchaseOrderID INTEGER PRIMARY KEY AUTOINCREMENT,
  SupplierID      INTEGER NOT NULL REFERENCES Supplier (SupplierID),
  BranchID        INTEGER NOT NULL REFERENCES Branch (BranchID),
  OrderDate       TEXT NOT NULL,
  ExpectedDate    TEXT,
  Status          TEXT NOT NULL DEFAULT 'Ordered',
  TotalAmount     REAL NOT NULL DEFAULT 0,
  Notes           TEXT,
  CreatedBy       INTEGER REFERENCES Employee (EmployeeID)
);

CREATE TABLE PurchaseOrderItem (
  ItemID          INTEGER PRIMARY KEY AUTOINCREMENT,
  PurchaseOrderID INTEGER NOT NULL REFERENCES PurchaseOrder (PurchaseOrderID) ON DELETE CASCADE,
  Description     TEXT NOT NULL,
  Quantity        INTEGER NOT NULL DEFAULT 1,
  UnitCost        REAL NOT NULL DEFAULT 0
);

CREATE TABLE CarPriceHistory (
  PriceHistoryID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID          INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  OldPrice       REAL NOT NULL,
  NewPrice       REAL NOT NULL,
  Reason         TEXT,
  ChangedBy      INTEGER REFERENCES Employee (EmployeeID),
  ChangedAt      TEXT NOT NULL
);

CREATE TABLE CarCompliance (
  CarID             INTEGER PRIMARY KEY REFERENCES Car (CarID) ON DELETE CASCADE,
  InsuranceProvider TEXT,
  PolicyNumber      TEXT,
  InsuranceExpiry   TEXT,
  LicenceExpiry     TEXT
);

CREATE TABLE SaleCancellation (
  CancellationID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID          INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  CustomerID     INTEGER REFERENCES Customer (CustomerID),
  EmployeeID     INTEGER REFERENCES Employee (EmployeeID),
  SaleDate       TEXT,
  Amount         REAL NOT NULL DEFAULT 0,
  Reason         TEXT NOT NULL,
  Note           TEXT,
  CancelledBy    INTEGER REFERENCES Employee (EmployeeID),
  CancelledAt    TEXT NOT NULL
);

-- ================= PART 4: customers and growth (extras) ===================

CREATE TABLE Favourite (
  CustomerID INTEGER NOT NULL REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  CarID      INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  CreatedAt  TEXT NOT NULL,
  PRIMARY KEY (CustomerID, CarID)
);

CREATE TABLE ServiceRating (
  RatingID      INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  CustomerID    INTEGER NOT NULL REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  Stars         INTEGER NOT NULL,
  Comment       TEXT,
  CreatedAt     TEXT NOT NULL,
  UNIQUE (MaintenanceID, CustomerID)
);

CREATE TABLE InteractionLog (
  InteractionID INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID    INTEGER NOT NULL REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  EmployeeID    INTEGER REFERENCES Employee (EmployeeID),
  Kind          TEXT NOT NULL,
  Note          TEXT NOT NULL,
  CreatedAt     TEXT NOT NULL
);

CREATE INDEX idx_carphoto_car ON CarPhoto (CarID);
CREATE INDEX idx_car_branch      ON Car (BranchID);
CREATE INDEX idx_car_status      ON Car (Status);
CREATE INDEX idx_sale_date       ON Sale (SaleDate);
CREATE INDEX idx_testdrive_date  ON TestDrive (DriveDate);
CREATE INDEX idx_sale_customer   ON Sale (CustomerID);
CREATE INDEX idx_sale_car        ON Sale (CarID); -- 251: has this car sold?
CREATE INDEX idx_sale_employee   ON Sale (EmployeeID);
CREATE INDEX idx_testdrive_car   ON TestDrive (CarID);
CREATE INDEX idx_testdrivenote_drive ON TestDriveNote (TestDriveID);
CREATE INDEX idx_maintenance_car ON Maintenance (CarID);

-- ------------------------- tables added for the 25 additions --------------
DROP TABLE IF EXISTS BranchDetail;

CREATE TABLE BranchDetail (
  BranchID      INTEGER PRIMARY KEY REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Slug          TEXT NOT NULL UNIQUE,
  Tagline       TEXT NOT NULL DEFAULT '',
  OpensAt       TEXT NOT NULL DEFAULT '09:00',
  ClosesAt      TEXT NOT NULL DEFAULT '21:00',
  FridayOpensAt TEXT NOT NULL DEFAULT '14:00',
  Latitude      REAL,
  Longitude     REAL,
  MapUrl        TEXT NOT NULL DEFAULT '',
  AccentColor   TEXT NOT NULL DEFAULT '#1f4ea8',
  IsPublic      INTEGER NOT NULL DEFAULT 1
);

DROP TABLE IF EXISTS CarVideo;

CREATE TABLE CarVideo (
  VideoID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID   INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  Title   TEXT NOT NULL,
  Url     TEXT NOT NULL,
  AddedAt TEXT NOT NULL
);

DROP TABLE IF EXISTS StockAlert;

CREATE TABLE StockAlert (
  AlertID    INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID INTEGER REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  Name       TEXT NOT NULL,
  Phone      TEXT NOT NULL,
  Brand      TEXT,
  Model      TEXT,
  BodyType   TEXT,
  BranchID   INTEGER REFERENCES Branch (BranchID) ON DELETE SET NULL,
  CreatedAt  TEXT NOT NULL,
  Status     TEXT NOT NULL DEFAULT 'Waiting'
             CHECK (Status IN ('Waiting', 'Notified', 'Closed'))
);

DROP TABLE IF EXISTS PriceAlert;

CREATE TABLE PriceAlert (
  PriceAlertID INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID   INTEGER REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  CarID        INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  Phone        TEXT NOT NULL,
  TargetPrice  REAL,
  CreatedAt    TEXT NOT NULL,
  Status       TEXT NOT NULL DEFAULT 'Watching'
               CHECK (Status IN ('Watching', 'Notified', 'Cancelled')),
  NotifiedAt   TEXT
);

DROP TABLE IF EXISTS ImportRequest;

CREATE TABLE ImportRequest (
  ImportRequestID INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID      INTEGER REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  Name            TEXT NOT NULL,
  Phone           TEXT NOT NULL,
  Brand           TEXT NOT NULL,
  Model           TEXT NOT NULL,
  ModelYear       INTEGER,
  Budget          REAL,
  Notes           TEXT,
  Status          TEXT NOT NULL DEFAULT 'New'
                  CHECK (Status IN ('New', 'Quoted', 'Ordered', 'Closed')),
  CreatedAt       TEXT NOT NULL
);

DROP TABLE IF EXISTS TradeIn;

CREATE TABLE TradeIn (
  TradeInID  INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID INTEGER REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  Name       TEXT NOT NULL,
  Phone      TEXT NOT NULL,
  Brand      TEXT NOT NULL,
  Model      TEXT NOT NULL,
  ModelYear  INTEGER NOT NULL,
  Mileage    INTEGER NOT NULL,
  Condition  TEXT NOT NULL,
  OfferLow   REAL NOT NULL,
  OfferHigh  REAL NOT NULL,
  Status     TEXT NOT NULL DEFAULT 'Estimated'
             CHECK (Status IN ('Estimated', 'Inspected', 'Accepted', 'Declined')),
  CreatedAt  TEXT NOT NULL
);

DROP TABLE IF EXISTS FinanceApplication;

CREATE TABLE FinanceApplication (
  FinanceID     INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID    INTEGER REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  CarID         INTEGER REFERENCES Car (CarID) ON DELETE SET NULL,
  Name          TEXT NOT NULL,
  Phone         TEXT NOT NULL,
  DownPayment   REAL NOT NULL,
  Months        INTEGER NOT NULL,
  MonthlyIncome REAL NOT NULL,
  Employer      TEXT,
  Status        TEXT NOT NULL DEFAULT 'Submitted'
                CHECK (Status IN ('Submitted', 'In review', 'Approved', 'Declined')),
  CreatedAt     TEXT NOT NULL
);

DROP TABLE IF EXISTS Payment;

CREATE TABLE Payment (
  PaymentID          INTEGER PRIMARY KEY AUTOINCREMENT,
  PurchaseRequestID  INTEGER REFERENCES PurchaseRequest (PurchaseRequestID) ON DELETE SET NULL,
  SaleID             INTEGER REFERENCES Sale (SaleID) ON DELETE SET NULL,
  CustomerID         INTEGER NOT NULL REFERENCES Customer (CustomerID),
  Method             TEXT NOT NULL
                     CHECK (Method IN ('InstaPay', 'Vodafone Cash', 'Etisalat Cash', 'Orange Cash', 'Bank Transfer')),
  Amount             REAL NOT NULL,
  Reference          TEXT,
  ReceiptPath        TEXT,
  Status             TEXT NOT NULL DEFAULT 'Awaiting review'
                     CHECK (Status IN ('Awaiting review', 'Confirmed', 'Rejected')),
  CreatedAt          TEXT NOT NULL,
  ReviewedBy         INTEGER,
  ReviewedAt         TEXT,
  Note               TEXT
);

DROP TABLE IF EXISTS Signature;

CREATE TABLE Signature (
  SignatureID INTEGER PRIMARY KEY AUTOINCREMENT,
  SaleID      INTEGER NOT NULL REFERENCES Sale (SaleID) ON DELETE CASCADE,
  SignerName  TEXT NOT NULL,
  SignerRole  TEXT NOT NULL,
  ImagePath   TEXT NOT NULL,
  Hash        TEXT NOT NULL,
  SignedAt    TEXT NOT NULL,
  Ip          TEXT,
  Provider    TEXT NOT NULL DEFAULT 'Local'
);

DROP TABLE IF EXISTS ChatThread;

CREATE TABLE ChatThread (
  ThreadID   INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID INTEGER REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  GuestKey   TEXT,
  Name       TEXT,
  Phone      TEXT,
  Status     TEXT NOT NULL DEFAULT 'Bot'
             CHECK (Status IN ('Bot', 'Waiting for staff', 'Answered', 'Closed')),
  CreatedAt  TEXT NOT NULL,
  UpdatedAt  TEXT NOT NULL
);

DROP TABLE IF EXISTS ChatMessage;

CREATE TABLE ChatMessage (
  ChatMessageID INTEGER PRIMARY KEY AUTOINCREMENT,
  ThreadID      INTEGER NOT NULL REFERENCES ChatThread (ThreadID) ON DELETE CASCADE,
  Author        TEXT NOT NULL CHECK (Author IN ('Customer', 'Bot', 'Staff')),
  Body          TEXT NOT NULL,
  CreatedAt     TEXT NOT NULL
);

DROP TABLE IF EXISTS Outbox;

CREATE TABLE Outbox (
  OutboxID    INTEGER PRIMARY KEY AUTOINCREMENT,
  Channel     TEXT NOT NULL DEFAULT 'WhatsApp',
  ToPhone     TEXT NOT NULL,
  Template    TEXT NOT NULL,
  Body        TEXT NOT NULL,
  RelatedType TEXT,
  RelatedID   INTEGER,
  Status      TEXT NOT NULL DEFAULT 'Queued'
              CHECK (Status IN ('Queued', 'Sent', 'Not connected', 'Failed')),
  CreatedAt   TEXT NOT NULL,
  SentAt      TEXT,
  Note        TEXT
);

DROP TABLE IF EXISTS Setting;

CREATE TABLE Setting (
  Key       TEXT PRIMARY KEY,
  Value     TEXT NOT NULL,
  UpdatedAt TEXT NOT NULL
);

DROP TABLE IF EXISTS ShiftHandover;

CREATE TABLE ShiftHandover (
  ItemID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID  INTEGER NOT NULL REFERENCES Branch (BranchID),
  Text      TEXT NOT NULL,
  AddedBy   INTEGER NULL REFERENCES Employee (EmployeeID),
  AddedAt   TEXT NOT NULL,
  DoneBy    INTEGER NULL REFERENCES Employee (EmployeeID),
  DoneAt    TEXT NULL
);

CREATE INDEX idx_handover_branch ON ShiftHandover (BranchID, DoneAt);

DROP TABLE IF EXISTS ShiftNote;

CREATE TABLE ShiftNote (
  NoteID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID  INTEGER NOT NULL REFERENCES Branch (BranchID),
  Day       TEXT NOT NULL,
  Note      TEXT NOT NULL,
  AuthorID  INTEGER NULL REFERENCES Employee (EmployeeID),
  UpdatedAt TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_shiftnote_branch_day ON ShiftNote (BranchID, Day);

DROP TABLE IF EXISTS ShiftDuty;

CREATE TABLE ShiftDuty (
  DutyID    INTEGER PRIMARY KEY AUTOINCREMENT,
  StaffID   INTEGER NOT NULL REFERENCES Employee (EmployeeID),
  BranchID  INTEGER NOT NULL REFERENCES Branch (BranchID),
  StartedAt TEXT NOT NULL,
  EndedAt   TEXT NULL
);

CREATE INDEX idx_duty_open ON ShiftDuty (BranchID, EndedAt);

DROP TABLE IF EXISTS CarTransfer;

CREATE TABLE CarTransfer (
  TransferID   INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID        INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  FromBranchID INTEGER NULL REFERENCES Branch (BranchID),
  ToBranchID   INTEGER NOT NULL REFERENCES Branch (BranchID),
  ByStaffID    INTEGER NULL REFERENCES Employee (EmployeeID),
  At           TEXT NOT NULL,
  Status       TEXT NOT NULL DEFAULT 'Arrived', -- 192: In transit until the other branch takes it
  ArrivedAt    TEXT NULL,
  ReceivedBy   INTEGER NULL REFERENCES Employee (EmployeeID),
  CancelledAt  TEXT NULL, -- 192: the sender called it back
  CancelledBy  INTEGER NULL REFERENCES Employee (EmployeeID),
  CancelReason TEXT NULL
);

CREATE INDEX idx_transfer_car ON CarTransfer (CarID);
CREATE INDEX idx_transfer_at ON CarTransfer (At);

DROP TABLE IF EXISTS StockCountLine;
DROP TABLE IF EXISTS StockCount;

-- 194: one walk round the branch with the printed sheet. The header says who
-- counted and when; the lines say, for every car the system had at that branch
-- at that moment, whether somebody saw it. A count is history: a later count is
-- a new header, never an edit of the old one.
CREATE TABLE StockCount (
  CountID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID   INTEGER NOT NULL REFERENCES Branch (BranchID),
  CountedBy  INTEGER NULL REFERENCES Employee (EmployeeID),
  CountedAt  TEXT NOT NULL,
  Note       TEXT NULL,
  SeenCount  INTEGER NOT NULL DEFAULT 0,
  CarsCount  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE StockCountLine (
  CountID INTEGER NOT NULL REFERENCES StockCount (CountID) ON DELETE CASCADE,
  CarID   INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  Seen    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (CountID, CarID)
);

CREATE INDEX idx_count_branch ON StockCount (BranchID, CountedAt);
CREATE INDEX idx_countline_car ON StockCountLine (CarID);

DROP TABLE IF EXISTS ExportLog;

CREATE TABLE ExportLog (
  ExportID   INTEGER PRIMARY KEY AUTOINCREMENT,
  StaffID    INTEGER NULL REFERENCES Employee (EmployeeID),
  StaffName  TEXT NOT NULL,
  ReportKey  TEXT NOT NULL,
  ReportName TEXT NOT NULL,
  Format     TEXT NOT NULL,
  Rows       INTEGER NOT NULL DEFAULT 0,
  At         TEXT NOT NULL
);

CREATE INDEX idx_exportlog_at ON ExportLog (At);

DROP TABLE IF EXISTS LoginAttempt;

CREATE TABLE LoginAttempt (
  Email       TEXT PRIMARY KEY,
  Fails       INTEGER NOT NULL DEFAULT 0,
  FirstAt     TEXT NOT NULL,
  LockedUntil TEXT NULL
);

DROP TABLE IF EXISTS Notification;

CREATE TABLE Notification (
  NotificationID INTEGER PRIMARY KEY AUTOINCREMENT,
  Kind           TEXT NOT NULL,
  Title          TEXT NOT NULL,
  Body           TEXT NOT NULL,
  Link           TEXT,
  CreatedAt      TEXT NOT NULL,
  ReadAt         TEXT
);

CREATE INDEX idx_car_video_car ON CarVideo (CarID);
CREATE INDEX idx_pricealert_car ON PriceAlert (CarID);
CREATE INDEX idx_outbox_status ON Outbox (Status);
CREATE INDEX idx_payment_status ON Payment (Status);
CREATE INDEX idx_chatthread_status ON ChatThread (Status);

DROP TABLE IF EXISTS CarIntake;
CREATE TABLE CarIntake (
  CarID     INTEGER PRIMARY KEY REFERENCES Car (CarID) ON DELETE CASCADE,
  ArrivedAt TEXT NOT NULL,
  Cost      REAL NOT NULL
);

-- ===========================================================================
-- Catalogue analytics and saved searches (added after the assignment schema)
--
-- CarView holds one row per car page view, written by the server on every
-- render, so the staff analytics page can report the most-viewed car, the
-- most-viewed model and the views of the last seven days without any outside
-- analytics service.
--
-- SavedSearch is a search a customer asked us to remember. SavedSearchHit is
-- written when a car that matches an active saved search drops in price, and
-- the customer reads it in their account. Both stay inside the existing
-- Customer / Car relationships, so nothing here duplicates data the schema
-- already holds.
-- ===========================================================================

DROP TABLE IF EXISTS CarView;
CREATE TABLE CarView (
  ViewID   INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID    INTEGER REFERENCES Car (CarID) ON DELETE CASCADE,
  Brand    TEXT,
  Model    TEXT,
  ViewedAt TEXT NOT NULL
);

CREATE INDEX idx_carview_car  ON CarView (CarID);
CREATE INDEX idx_carview_time ON CarView (ViewedAt);

DROP TABLE IF EXISTS SavedSearch;
CREATE TABLE SavedSearch (
  SearchID   INTEGER PRIMARY KEY AUTOINCREMENT,
  CustomerID INTEGER NOT NULL REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  Label      TEXT NOT NULL,
  Brand      TEXT,
  Model      TEXT,
  BodyType   TEXT,
  MaxPrice   REAL,
  CreatedAt  TEXT NOT NULL,
  Status     TEXT NOT NULL DEFAULT 'Active'
             CHECK (Status IN ('Active', 'Closed')),
  ShareToken TEXT -- 122: the random token in a share link; NULL until shared
);

CREATE INDEX idx_savedsearch_customer ON SavedSearch (CustomerID);

DROP TABLE IF EXISTS SavedSearchHit;
CREATE TABLE SavedSearchHit (
  HitID     INTEGER PRIMARY KEY AUTOINCREMENT,
  SearchID  INTEGER NOT NULL REFERENCES SavedSearch (SearchID) ON DELETE CASCADE,
  CarID     INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  OldPrice  REAL NOT NULL,
  NewPrice  REAL NOT NULL,
  CreatedAt TEXT NOT NULL,
  SeenAt    TEXT
);

CREATE INDEX idx_savedhit_search ON SavedSearchHit (SearchID);
