-- ============================================================================
-- Auto Hub - Car Showroom Management System
-- MySQL 8 schema (the "data layer" of the three-tier architecture)
--
-- PART 1 - the seven tables of the assignment's database diagram, with the
--          primary keys, foreign keys and attributes exactly as drawn.
-- PART 2 - supporting tables that the application needs and the diagram does
--          not contain (staff logins, the online purchase request workflow,
--          the workshop status of a service record, and the activity log).
--          They are kept separate so the seven entities stay exactly as the
--          document specifies them.
--
-- db/schema.sqlite.sql is the same schema for SQLite, which the demo uses so
-- that it runs with no database server installed.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS autohub
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE autohub;

DROP TABLE IF EXISTS InteractionLog;
DROP TABLE IF EXISTS ServiceRating;
DROP TABLE IF EXISTS Favourite;
DROP TABLE IF EXISTS SaleCancellation;
DROP TABLE IF EXISTS CarCompliance;
DROP TABLE IF EXISTS CarPriceHistory;
DROP TABLE IF EXISTS PurchaseOrderItem;
DROP TABLE IF EXISTS PurchaseOrder;
DROP TABLE IF EXISTS Supplier;
DROP TABLE IF EXISTS ActivityLog;
DROP TABLE IF EXISTS ServiceStatus;
DROP TABLE IF EXISTS PurchaseRequest;
DROP TABLE IF EXISTS StaffAccount;
DROP TABLE IF EXISTS Maintenance;
DROP TABLE IF EXISTS TestDrive;
DROP TABLE IF EXISTS Sale;
DROP TABLE IF EXISTS Car;
DROP TABLE IF EXISTS CarSpec;
DROP TABLE IF EXISTS Employee;
DROP TABLE IF EXISTS Customer;
DROP TABLE IF EXISTS Branch;

-- =========================== PART 1: the diagram ============================

CREATE TABLE Branch (
  BranchID  INT AUTO_INCREMENT PRIMARY KEY,
  Name      VARCHAR(100) NOT NULL,
  Location  VARCHAR(200) NOT NULL,
  Phone     VARCHAR(30)  NOT NULL,
  ClosedAt  DATETIME NULL, -- 190: closed, not deleted: the cars, sales and staff stay
  CountEveryDays INT NOT NULL DEFAULT 7, -- 195: how often the branch should be counted
  DeliveryDays   TINYINT NULL -- 474: days from a confirmed sale to the customer's door
) ENGINE = InnoDB;

CREATE TABLE Employee (
  EmployeeID INT AUTO_INCREMENT PRIMARY KEY,
  Name       VARCHAR(100) NOT NULL,
  Role       ENUM('Admin', 'Sales Employee', 'Manager') NOT NULL, -- 187: a manager reads the money, changes nothing
  Salary     DECIMAL(12, 2) NOT NULL DEFAULT 0,
  Phone      VARCHAR(30)  NOT NULL,
  BranchID   INT          NOT NULL,
  CONSTRAINT fk_employee_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID)
) ENGINE = InnoDB;

CREATE TABLE Customer (
  CustomerID INT AUTO_INCREMENT PRIMARY KEY,
  Name       VARCHAR(100) NOT NULL,
  Phone      VARCHAR(30)  NOT NULL,
  Email      VARCHAR(150) NOT NULL UNIQUE,
  Password   VARCHAR(255) NOT NULL
) ENGINE = InnoDB;

-- A person's own settings, so a choice follows them to another browser instead
-- of living only in one session.
CREATE TABLE UserPreference (
  Kind  VARCHAR(12) NOT NULL,
  UserID INT NOT NULL,
  Theme VARCHAR(8) NOT NULL DEFAULT 'light',
  PRIMARY KEY (Kind, UserID)
) ENGINE = InnoDB;

CREATE TABLE Car (
  CarID    INT AUTO_INCREMENT PRIMARY KEY,
  Brand    VARCHAR(60)  NOT NULL,
  Model    VARCHAR(80)  NOT NULL,
  Year     SMALLINT     NOT NULL,
  Color    VARCHAR(40)  NOT NULL,
  Price    DECIMAL(12, 2) NOT NULL,
  Status   ENUM('Available', 'Reserved', 'Sold', 'In Maintenance') NOT NULL DEFAULT 'Available',
  BranchID INT          NOT NULL,
  CONSTRAINT fk_car_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID),
  CONSTRAINT chk_car_year  CHECK (Year BETWEEN 1950 AND 2100),
  CONSTRAINT chk_car_price CHECK (Price >= 0),
  ArrivalDate DATE NULL, -- when the car reached the showroom; stock ageing counts from here
  VIN CHAR(17) NULL, -- the vehicle identification number, when staff have recorded it
  Featured TINYINT(1) NOT NULL DEFAULT 0, -- 114: pinned to the top of the catalogue
  FeaturedRank INT NULL, -- 115: the order among the featured cars; lower first
  Mileage INT NULL, -- 120: the odometer reading in km; NULL when nobody recorded one
  Plate   VARCHAR(20) NULL, -- 222: the registration plate, so a car can be found by the number on it
  PlateCountry VARCHAR(2) NOT NULL DEFAULT 'EG', -- 223: whose plate shape the number is checked against
  HoldUntil DATETIME NULL, -- a customer can hold the car for a few hours while they decide
  HoldCustomerID INT NULL, -- who holds it; cleared when the hold expires or is released
  DeletedAt DATETIME NULL -- soft delete: set when a car is removed, cleared on restore
) ENGINE = InnoDB;

CREATE TABLE Sale (
  SaleID        INT AUTO_INCREMENT PRIMARY KEY,
  CarID         INT NOT NULL,
  CustomerID    INT NOT NULL,
  EmployeeID    INT NOT NULL,
  SaleDate      DATETIME NOT NULL,
  Amount        DECIMAL(12, 2) NOT NULL,
  PaymentMethod ENUM('Cash', 'Card', 'Bank Transfer', 'Installments') NOT NULL,
  VoidedAt      DATETIME NULL, -- 155: set when the sale is voided; the row stays
  VoidedBy      INT      NULL, -- 156: who voided it
  VoidReason    VARCHAR(60) NULL, -- and why
  VoidNote      VARCHAR(300) NULL,
  CONSTRAINT fk_sale_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID),
  CONSTRAINT fk_sale_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID),
  CONSTRAINT fk_sale_employee FOREIGN KEY (EmployeeID) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

-- 155: every live figure reads this view, so a voided sale is out of the books
-- by construction rather than by remembering a WHERE clause in forty queries.
CREATE OR REPLACE VIEW LiveSale AS SELECT * FROM Sale WHERE VoidedAt IS NULL;

-- 148: the car the customer handed in as part of the deal. One per sale, so the
-- sale's own id is the key; the diagram's Sale keeps exactly its attributes.
CREATE TABLE SaleTradeIn (
  SaleID     INT PRIMARY KEY,
  Brand      VARCHAR(60) NOT NULL,
  Model      VARCHAR(80) NOT NULL,
  ModelYear  INT NOT NULL,
  Plate      VARCHAR(30) NULL,
  Mileage    INT NOT NULL DEFAULT 0,
  Value      DECIMAL(12, 2) NOT NULL,
  Note       VARCHAR(300) NULL,
  CreatedAt  DATETIME NOT NULL,
  CONSTRAINT fk_tradein_sale FOREIGN KEY (SaleID) REFERENCES Sale (SaleID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- 165: a discount over the shop's limit waits here for a manager.
CREATE TABLE DiscountApproval (
  ApprovalID    INT AUTO_INCREMENT PRIMARY KEY,
  CarID         INT NOT NULL,
  CustomerID    INT NOT NULL,
  EmployeeID    INT NOT NULL,
  AskingPrice   DECIMAL(12, 2) NOT NULL,
  Amount        DECIMAL(12, 2) NOT NULL,
  PaymentMethod VARCHAR(30) NOT NULL,
  TradeIn       TEXT NULL,
  Status        VARCHAR(12) NOT NULL DEFAULT 'Pending',
  RequestedAt   DATETIME NOT NULL,
  DecidedBy     INT NULL,
  DecidedAt     DATETIME NULL,
  Note          VARCHAR(300) NULL,
  SaleID        INT NULL,
  INDEX idx_discount_approval_status (Status),
  CONSTRAINT fk_approval_car FOREIGN KEY (CarID) REFERENCES Car (CarID),
  CONSTRAINT fk_approval_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID),
  CONSTRAINT fk_approval_employee FOREIGN KEY (EmployeeID) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

-- 184: the handover list between shifts.
CREATE TABLE ShiftHandover (
  ItemID    INT AUTO_INCREMENT PRIMARY KEY,
  BranchID  INT NOT NULL,
  Text      VARCHAR(300) NOT NULL,
  AddedBy   INT NULL,
  AddedAt   DATETIME NOT NULL,
  DoneBy    INT NULL,
  DoneAt    DATETIME NULL,
  INDEX idx_handover_branch (BranchID, DoneAt),
  CONSTRAINT fk_handover_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID),
  CONSTRAINT fk_handover_added FOREIGN KEY (AddedBy) REFERENCES Employee (EmployeeID),
  CONSTRAINT fk_handover_done FOREIGN KEY (DoneBy) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

-- 183: one shift note a day, per branch.
CREATE TABLE ShiftNote (
  NoteID    INT AUTO_INCREMENT PRIMARY KEY,
  BranchID  INT NOT NULL,
  Day       DATE NOT NULL,
  Note      TEXT NOT NULL,
  AuthorID  INT NULL,
  UpdatedAt DATETIME NOT NULL,
  UNIQUE KEY uq_shiftnote_branch_day (BranchID, Day),
  CONSTRAINT fk_shiftnote_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID),
  CONSTRAINT fk_shiftnote_author FOREIGN KEY (AuthorID) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

-- 185: who is on duty. One open row per person; closing it sets EndedAt.
CREATE TABLE ShiftDuty (
  DutyID    INT AUTO_INCREMENT PRIMARY KEY,
  StaffID   INT NOT NULL,
  BranchID  INT NOT NULL,
  StartedAt DATETIME NOT NULL,
  EndedAt   DATETIME NULL,
  CONSTRAINT fk_duty_staff FOREIGN KEY (StaffID) REFERENCES Employee (EmployeeID),
  CONSTRAINT fk_duty_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID)
) ENGINE = InnoDB;

-- 191: a car moving between branches leaves a record of where it came from.
CREATE TABLE CarTransfer (
  TransferID   INT AUTO_INCREMENT PRIMARY KEY,
  CarID        INT NOT NULL,
  FromBranchID INT NULL,
  ToBranchID   INT NOT NULL,
  ByStaffID    INT NULL,
  At           DATETIME NOT NULL,
  Status       VARCHAR(20) NOT NULL DEFAULT 'Arrived', -- 192: In transit until the other branch takes it
  ArrivedAt    DATETIME NULL,
  ReceivedBy   INT NULL,
  CancelledAt  DATETIME NULL, -- 192: the sender called it back
  CancelledBy  INT NULL,
  CancelReason VARCHAR(200) NULL,
  CONSTRAINT fk_transfer_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE,
  CONSTRAINT fk_transfer_from FOREIGN KEY (FromBranchID) REFERENCES Branch (BranchID),
  CONSTRAINT fk_transfer_to FOREIGN KEY (ToBranchID) REFERENCES Branch (BranchID),
  CONSTRAINT fk_transfer_staff FOREIGN KEY (ByStaffID) REFERENCES Employee (EmployeeID),
  CONSTRAINT fk_transfer_received FOREIGN KEY (ReceivedBy) REFERENCES Employee (EmployeeID),
  CONSTRAINT fk_transfer_cancelled FOREIGN KEY (CancelledBy) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

-- 194: one walk round the branch with the printed sheet. The header says who
-- counted and when; the lines say, for every car the system had at that branch
-- at that moment, whether somebody saw it. A count is history: a later count is
-- a new header, never an edit of the old one.
CREATE TABLE StockCount (
  CountID    INT AUTO_INCREMENT PRIMARY KEY,
  BranchID   INT NOT NULL,
  CountedBy  INT NULL,
  CountedAt  DATETIME NOT NULL,
  Note       VARCHAR(400) NULL,
  SeenCount  INT NOT NULL DEFAULT 0,
  CarsCount  INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_count_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID),
  CONSTRAINT fk_count_by FOREIGN KEY (CountedBy) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

CREATE TABLE StockCountLine (
  CountID INT NOT NULL,
  CarID   INT NOT NULL,
  Seen    TINYINT NOT NULL DEFAULT 0,
  PRIMARY KEY (CountID, CarID),
  CONSTRAINT fk_countline_count FOREIGN KEY (CountID) REFERENCES StockCount (CountID) ON DELETE CASCADE,
  CONSTRAINT fk_countline_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE INDEX idx_count_branch ON StockCount (BranchID, CountedAt);
CREATE INDEX idx_countline_car ON StockCountLine (CarID);

-- 189: every file that leaves the shop, with who took it.
CREATE TABLE ExportLog (
  ExportID   INT AUTO_INCREMENT PRIMARY KEY,
  StaffID    INT NULL,
  StaffName  VARCHAR(100) NOT NULL,
  ReportKey  VARCHAR(60) NOT NULL,
  ReportName VARCHAR(160) NOT NULL,
  Format     VARCHAR(10) NOT NULL,
  Rows       INT NOT NULL DEFAULT 0,
  At         DATETIME NOT NULL,
  CONSTRAINT fk_exportlog_staff FOREIGN KEY (StaffID) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

-- 179: five wrong passwords lock an email for a while.
CREATE TABLE LoginAttempt (
  Email       VARCHAR(190) PRIMARY KEY,
  Fails       INT NOT NULL DEFAULT 0,
  FirstAt     DATETIME NOT NULL,
  LockedUntil DATETIME NULL
) ENGINE = InnoDB;

CREATE TABLE TestDrive (
  TestDriveID INT AUTO_INCREMENT PRIMARY KEY,
  CarID       INT NOT NULL,
  CustomerID  INT NOT NULL,
  DriveDate   DATETIME NOT NULL,
  Status      ENUM('Pending', 'Confirmed', 'Completed', 'NoShow', 'Cancelled') NOT NULL DEFAULT 'Pending',
  CONSTRAINT fk_testdrive_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID),
  CONSTRAINT fk_testdrive_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID)
) ENGINE = InnoDB;

-- 137: what the salesperson wrote after the drive. A note belongs to the
-- booking, not to the customer, so it lives beside TestDrive instead of adding
-- an attribute to the entity the assignment draws.
CREATE TABLE TestDriveNote (
  NoteID      INT AUTO_INCREMENT PRIMARY KEY,
  TestDriveID INT NOT NULL,
  EmployeeID  INT NULL,
  Note        VARCHAR(400) NOT NULL,
  CreatedAt   DATETIME NOT NULL,
  INDEX idx_testdrivenote_drive (TestDriveID),
  CONSTRAINT fk_drivenote_drive FOREIGN KEY (TestDriveID) REFERENCES TestDrive (TestDriveID) ON DELETE CASCADE,
  CONSTRAINT fk_drivenote_emp   FOREIGN KEY (EmployeeID)  REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

CREATE TABLE Maintenance (
  MaintenanceID INT AUTO_INCREMENT PRIMARY KEY,
  CarID         INT NOT NULL,
  CustomerID    INT NOT NULL,
  ServiceDate   DATETIME NOT NULL,
  Description   VARCHAR(300) NOT NULL,
  Cost          DECIMAL(12, 2) NOT NULL DEFAULT 0, -- 205: the sum of the job's lines
  Mileage       INT NULL, -- 202: the odometer at this visit, when the workshop recorded it
  LabourHours   DECIMAL(6, 2) NOT NULL DEFAULT 0, -- 205: hours charged, at LabourRate
  LabourRate    DECIMAL(12, 2) NOT NULL DEFAULT 0,
  BayID         INT NULL, -- 208: the bay the car is worked in
  TechnicianID  INT NULL, -- 213: who did the work
  TechnicianNote VARCHAR(400) NULL, -- 213: what they found
  WarrantyMonths INT NULL, -- 217: how many months the workshop stands behind the work
  WarrantyRepair TINYINT(1) NOT NULL DEFAULT 0, -- 218: done under warranty, the customer pays nothing
  ClosingNote   VARCHAR(600) NULL, -- 227: what was done, written when the job is closed
  CONSTRAINT fk_maintenance_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID),
  CONSTRAINT fk_maintenance_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID)
) ENGINE = InnoDB;

-- 204: the parts a job used, each with its own price, so a job card can list them
-- and add them up without the labour figure being touched.
CREATE TABLE JobPart (
  PartID        INT AUTO_INCREMENT PRIMARY KEY,
  MaintenanceID INT           NOT NULL,
  Description   VARCHAR(200)  NOT NULL,
  Quantity      INT           NOT NULL DEFAULT 1,
  UnitPrice     DECIMAL(12, 2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_jobpart_job FOREIGN KEY (MaintenanceID) REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  INDEX idx_jobpart_job (MaintenanceID)
) ENGINE = InnoDB;

-- 205: a charge that is neither hours nor parts - a diagnostic fee, a callout, a
-- discount for a regular. Signed, and with a required reason.
CREATE TABLE JobAdjustment (
  AdjustmentID  INT AUTO_INCREMENT PRIMARY KEY,
  MaintenanceID INT            NOT NULL,
  Amount        DECIMAL(12, 2) NOT NULL,
  Reason        VARCHAR(200)   NOT NULL,
  ApprovedAt    DATETIME       NULL, -- 211: null while the customer has not said yes
  CONSTRAINT fk_jobadjustment_job FOREIGN KEY (MaintenanceID) REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  INDEX idx_jobadjustment_job (MaintenanceID)
) ENGINE = InnoDB;

-- 208: a bay in a branch workshop. A job is worked in one, and 209 keeps two
-- cars out of the same bay at the same time.
CREATE TABLE ServiceBay (
  BayID    INT AUTO_INCREMENT PRIMARY KEY,
  BranchID INT          NOT NULL,
  Name     VARCHAR(60)  NOT NULL,
  Active   TINYINT(1)   NOT NULL DEFAULT 1,
  CONSTRAINT fk_bay_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID) ON DELETE CASCADE,
  INDEX idx_servicebay_branch (BranchID)
) ENGINE = InnoDB;

-- 212: a photograph of the fault, taken by the workshop and attached to the job.
CREATE TABLE JobPhoto (
  JobPhotoID    INT AUTO_INCREMENT PRIMARY KEY,
  MaintenanceID INT           NOT NULL,
  Url           VARCHAR(255)  NOT NULL,
  FileName      VARCHAR(120)  NULL,
  Caption       VARCHAR(200)  NULL,
  UploadedAt    DATETIME      NOT NULL,
  CONSTRAINT fk_jobphoto_job FOREIGN KEY (MaintenanceID) REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  INDEX idx_jobphoto_job (MaintenanceID)
) ENGINE = InnoDB;

-- 213: the workshop's own technicians. They are not app users.
CREATE TABLE Technician (
  TechnicianID INT AUTO_INCREMENT PRIMARY KEY,
  BranchID     INT          NOT NULL,
  Name         VARCHAR(120) NOT NULL,
  Active       TINYINT(1)   NOT NULL DEFAULT 1,
  CONSTRAINT fk_technician_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID) ON DELETE CASCADE,
  INDEX idx_technician_branch (BranchID)
) ENGINE = InnoDB;

-- 228: the parts shelf.
CREATE TABLE Part (
  PartID    INT AUTO_INCREMENT PRIMARY KEY,
  BranchID  INT NOT NULL,
  Name      VARCHAR(120) NOT NULL,
  Stock     INT NOT NULL DEFAULT 0,
  UnitPrice DECIMAL(12,2) NOT NULL DEFAULT 0,
  ReorderLevel INT NOT NULL DEFAULT 3, -- 229: below this, the shelf wants ordering
  UNIQUE KEY uq_part_branch (BranchID, Name),
  CONSTRAINT fk_part_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID) ON DELETE CASCADE,
  INDEX idx_part_branch (BranchID)
) ENGINE = InnoDB;

-- 226: a finished job that had to be opened again, and why.
CREATE TABLE JobReopen (
  ReopenID      INT AUTO_INCREMENT PRIMARY KEY,
  MaintenanceID INT NOT NULL,
  Reason        VARCHAR(400) NOT NULL,
  ReopenedBy    INT NULL,
  ReopenedAt    VARCHAR(20) NOT NULL,
  CONSTRAINT fk_jobreopen_job FOREIGN KEY (MaintenanceID) REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  INDEX idx_jobreopen_job (MaintenanceID)
) ENGINE = InnoDB;

-- 219: how often a model wants servicing.
CREATE TABLE ModelSchedule (
  ModelScheduleID INT AUTO_INCREMENT PRIMARY KEY,
  Brand           VARCHAR(80) NOT NULL,
  Model           VARCHAR(80) NOT NULL,
  IntervalKm      INT NOT NULL,
  IntervalMonths  INT NOT NULL,
  UNIQUE KEY uq_model_schedule (Brand, Model)
) ENGINE = InnoDB;

-- ===================== PART 2: supporting tables ===========================

-- Staff login. The diagram stores a password only for Customer, so employee
-- credentials live here instead of adding columns to Employee.
CREATE TABLE StaffAccount (
  EmployeeID INT PRIMARY KEY,
  Email         VARCHAR(150) NOT NULL UNIQUE,
  Password      VARCHAR(255) NOT NULL,
  DeactivatedAt DATETIME NULL,
  ReadOnly      TINYINT(1) NOT NULL DEFAULT 0, -- 186: a demo login that may look, not change
  CONSTRAINT fk_staff_employee FOREIGN KEY (EmployeeID) REFERENCES Employee (EmployeeID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- A customer's online request to buy a car. It becomes a Sale row only when a
-- sales employee confirms it, so Sale keeps exactly the attributes of the
-- diagram and never holds a half-finished sale.
CREATE TABLE PurchaseRequest (
  PurchaseRequestID INT AUTO_INCREMENT PRIMARY KEY,
  CarID             INT NOT NULL,
  CustomerID        INT NOT NULL,
  EmployeeID        INT NOT NULL,
  Amount            DECIMAL(12, 2) NOT NULL,
  PaymentMethod     ENUM('Cash', 'Card', 'Bank Transfer', 'Installments') NOT NULL,
  RequestedAt       DATETIME NOT NULL,
  Status            ENUM('Pending', 'Confirmed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  SaleID            INT NULL,
  CONSTRAINT fk_request_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID),
  CONSTRAINT fk_request_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID),
  CONSTRAINT fk_request_employee FOREIGN KEY (EmployeeID) REFERENCES Employee (EmployeeID),
  CONSTRAINT fk_request_sale     FOREIGN KEY (SaleID)     REFERENCES Sale (SaleID)
) ENGINE = InnoDB;

-- Workshop state of a Maintenance record (Scheduled, In Progress, Completed,
-- Cancelled). Kept beside Maintenance so the diagram's entity is untouched.
CREATE TABLE ServiceStatus (
  MaintenanceID INT PRIMARY KEY,
  Status        ENUM('Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
  UpdatedAt     DATETIME NOT NULL,
  CONSTRAINT fk_service_maintenance FOREIGN KEY (MaintenanceID) REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- Activity log: the document asks for "activity logs for sales and data changes".
CREATE TABLE ActivityLog (
  LogID     INT AUTO_INCREMENT PRIMARY KEY,
  ActorType VARCHAR(20)  NOT NULL,
  ActorID   INT          NULL,
  ActorName VARCHAR(100) NOT NULL,
  Action    VARCHAR(60)  NOT NULL,
  Details   VARCHAR(400) NOT NULL,
  CreatedAt DATETIME     NOT NULL
) ENGINE = InnoDB;

-- Tax details of a branch, used on the Egyptian tax invoice. Kept beside
-- Branch so the diagram's entity keeps its four attributes.
CREATE TABLE BranchTaxInfo (
  BranchID              INT PRIMARY KEY,
  TaxRegistrationNumber VARCHAR(30) NOT NULL,
  CommercialRegister    VARCHAR(30) NOT NULL,
  CONSTRAINT fk_tax_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- Photos of a car. The diagram's Car table has no image attribute, so photos
-- live here: the primary one is shown on the cards, the rest in the gallery.
CREATE TABLE CarPhoto (
  PhotoID    INT AUTO_INCREMENT PRIMARY KEY,
  CarID      INT           NOT NULL,
  Url        VARCHAR(255)  NOT NULL,
  FileName   VARCHAR(120)  NULL,
  Caption    VARCHAR(120)  NULL,
  IsPrimary  TINYINT(1)    NOT NULL DEFAULT 0,
  SortOrder  INT           NOT NULL DEFAULT 0,
  UploadedAt DATETIME      NOT NULL,
  CONSTRAINT fk_photo_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- The specification behind a car: body type, fuel, gearbox and so on. The
-- diagram's Car table keeps exactly its seven attributes, so anything a modern
-- car site filters on lives here, one row per car.
CREATE TABLE CarSpec (
  CarID        INT          PRIMARY KEY,
  BodyType     VARCHAR(30)  NOT NULL,
  Fuel         VARCHAR(20)  NOT NULL,
  Transmission VARCHAR(20)  NOT NULL,
  Seats        TINYINT      NOT NULL DEFAULT 5,
  EngineCC     INT          NOT NULL DEFAULT 0,
  Power        INT          NOT NULL DEFAULT 0,
  Origin       VARCHAR(40)  NULL,
  SafetyRating   TINYINT    NULL, -- 472: 1 to 5, NULL when the showroom has no record
  WarrantyMonths SMALLINT   NULL, -- 473: months of warranty, NULL when none is recorded
  CONSTRAINT fk_spec_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------- PART 3: operations (extras) ------------------------
-- Suppliers and purchase orders, price history, insurance and licence dates,
-- and the record of a cancelled sale. None of these change the seven entities
-- of the diagram.

CREATE TABLE Supplier (
  SupplierID    INT AUTO_INCREMENT PRIMARY KEY,
  Name          VARCHAR(150) NOT NULL,
  ContactPerson VARCHAR(120) NULL,
  Phone         VARCHAR(30)  NULL,
  Email         VARCHAR(150) NULL,
  Address       VARCHAR(200) NULL,
  Category      VARCHAR(60)  NULL,
  CreatedAt     DATETIME     NOT NULL
) ENGINE = InnoDB;

CREATE TABLE PurchaseOrder (
  PurchaseOrderID INT AUTO_INCREMENT PRIMARY KEY,
  SupplierID      INT           NOT NULL,
  BranchID        INT           NOT NULL,
  OrderDate       DATE          NOT NULL,
  ExpectedDate    DATE          NULL,
  Status          ENUM('Ordered', 'Received', 'Cancelled') NOT NULL DEFAULT 'Ordered',
  TotalAmount     DECIMAL(14, 2) NOT NULL DEFAULT 0,
  Notes           VARCHAR(300)  NULL,
  CreatedBy       INT           NULL,
  CONSTRAINT fk_po_supplier FOREIGN KEY (SupplierID) REFERENCES Supplier (SupplierID),
  CONSTRAINT fk_po_branch   FOREIGN KEY (BranchID)   REFERENCES Branch (BranchID),
  CONSTRAINT fk_po_employee FOREIGN KEY (CreatedBy)  REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

CREATE TABLE PurchaseOrderItem (
  ItemID          INT AUTO_INCREMENT PRIMARY KEY,
  PurchaseOrderID INT           NOT NULL,
  Description     VARCHAR(200)  NOT NULL,
  Quantity        INT           NOT NULL DEFAULT 1,
  UnitCost        DECIMAL(12, 2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_poi_po FOREIGN KEY (PurchaseOrderID) REFERENCES PurchaseOrder (PurchaseOrderID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE CarPriceHistory (
  PriceHistoryID INT AUTO_INCREMENT PRIMARY KEY,
  CarID          INT           NOT NULL,
  OldPrice       DECIMAL(12, 2) NOT NULL,
  NewPrice       DECIMAL(12, 2) NOT NULL,
  Reason         VARCHAR(200)  NULL,
  ChangedBy      INT           NULL,
  ChangedAt      DATETIME      NOT NULL,
  CONSTRAINT fk_price_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE,
  CONSTRAINT fk_price_emp FOREIGN KEY (ChangedBy) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

CREATE TABLE CarCompliance (
  CarID             INT PRIMARY KEY,
  InsuranceProvider VARCHAR(120) NULL,
  PolicyNumber      VARCHAR(60)  NULL,
  InsuranceExpiry   DATE         NULL,
  LicenceExpiry     DATE         NULL,
  CONSTRAINT fk_compliance_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE SaleCancellation (
  CancellationID INT AUTO_INCREMENT PRIMARY KEY,
  CarID          INT           NOT NULL,
  CustomerID     INT           NULL,
  EmployeeID     INT           NULL,
  SaleDate       DATE          NULL,
  Amount         DECIMAL(12, 2) NOT NULL DEFAULT 0,
  Reason         VARCHAR(60)   NOT NULL,
  Note           VARCHAR(300)  NULL,
  CancelledBy    INT           NULL,
  CancelledAt    DATETIME      NOT NULL,
  CONSTRAINT fk_cancel_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ------------------- PART 4: customers and growth (extras) ------------------

CREATE TABLE Favourite (
  CustomerID INT NOT NULL,
  CarID      INT NOT NULL,
  CreatedAt  DATETIME NOT NULL,
  PRIMARY KEY (CustomerID, CarID),
  CONSTRAINT fk_fav_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  CONSTRAINT fk_fav_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE ServiceRating (
  RatingID      INT AUTO_INCREMENT PRIMARY KEY,
  MaintenanceID INT NOT NULL,
  CustomerID    INT NOT NULL,
  Stars         TINYINT NOT NULL,
  Comment       VARCHAR(400) NULL,
  CreatedAt     DATETIME NOT NULL,
  UNIQUE KEY uq_rating (MaintenanceID, CustomerID),
  CONSTRAINT fk_rating_maint FOREIGN KEY (MaintenanceID) REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  CONSTRAINT fk_rating_cust  FOREIGN KEY (CustomerID)    REFERENCES Customer (CustomerID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE InteractionLog (
  InteractionID INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID    INT NOT NULL,
  EmployeeID    INT NULL,
  Kind          VARCHAR(40)  NOT NULL,
  Note          VARCHAR(400) NOT NULL,
  CreatedAt     DATETIME     NOT NULL,
  CONSTRAINT fk_log_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  CONSTRAINT fk_log_employee FOREIGN KEY (EmployeeID) REFERENCES Employee (EmployeeID)
) ENGINE = InnoDB;

CREATE INDEX idx_carphoto_car ON CarPhoto (CarID);

CREATE INDEX idx_car_branch      ON Car (BranchID);
CREATE INDEX idx_car_status      ON Car (Status);
CREATE INDEX idx_sale_date       ON Sale (SaleDate);
CREATE INDEX idx_testdrive_date  ON TestDrive (DriveDate);
CREATE INDEX idx_sale_customer   ON Sale (CustomerID);
CREATE INDEX idx_sale_car        ON Sale (CarID); -- 251: has this car sold?
CREATE INDEX idx_sale_employee   ON Sale (EmployeeID);
CREATE INDEX idx_testdrive_car   ON TestDrive (CarID);
CREATE INDEX idx_maintenance_car ON Maintenance (CarID);

-- ============================================================================
-- Tables added for the 25 requested additions (customer requests, alerts,
-- transfer payments, signatures, chat, message outbox, settings, notices).
-- The seven tables of the assignment diagram are unchanged above.
-- ============================================================================

CREATE TABLE BranchDetail (
  BranchID      INT PRIMARY KEY,
  Slug          VARCHAR(60)  NOT NULL UNIQUE,
  Tagline       VARCHAR(200) NOT NULL DEFAULT '',
  OpensAt       VARCHAR(5)   NOT NULL DEFAULT '09:00',
  ClosesAt      VARCHAR(5)   NOT NULL DEFAULT '21:00',
  FridayOpensAt VARCHAR(5)   NOT NULL DEFAULT '14:00',
  Latitude      DECIMAL(9,6) NULL,
  Longitude     DECIMAL(9,6) NULL,
  MapUrl        VARCHAR(300) NOT NULL DEFAULT '',
  AccentColor   VARCHAR(9)   NOT NULL DEFAULT '#1f4ea8',
  IsPublic      TINYINT(1)   NOT NULL DEFAULT 1,
  CONSTRAINT fk_branchdetail_branch FOREIGN KEY (BranchID) REFERENCES Branch (BranchID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE CarVideo (
  VideoID INT AUTO_INCREMENT PRIMARY KEY,
  CarID   INT NOT NULL,
  Title   VARCHAR(160) NOT NULL,
  Url     VARCHAR(400) NOT NULL,
  AddedAt DATETIME NOT NULL,
  CONSTRAINT fk_video_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE StockAlert (
  AlertID    INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID INT NULL,
  Name       VARCHAR(120) NOT NULL,
  Phone      VARCHAR(30)  NOT NULL,
  Brand      VARCHAR(60)  NULL,
  Model      VARCHAR(80)  NULL,
  BodyType   VARCHAR(30)  NULL,
  BranchID   INT NULL,
  CreatedAt  DATETIME NOT NULL,
  Status     ENUM('Waiting','Notified','Closed') NOT NULL DEFAULT 'Waiting',
  CONSTRAINT fk_stockalert_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  CONSTRAINT fk_stockalert_branch   FOREIGN KEY (BranchID)   REFERENCES Branch (BranchID) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE PriceAlert (
  PriceAlertID INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID   INT NULL,
  CarID        INT NOT NULL,
  Phone        VARCHAR(30) NOT NULL,
  TargetPrice  DECIMAL(12,2) NULL,
  CreatedAt    DATETIME NOT NULL,
  Status       ENUM('Watching','Notified','Cancelled') NOT NULL DEFAULT 'Watching',
  NotifiedAt   DATETIME NULL,
  CONSTRAINT fk_pricealert_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  CONSTRAINT fk_pricealert_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE ImportRequest (
  ImportRequestID INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID      INT NULL,
  Name            VARCHAR(120) NOT NULL,
  Phone           VARCHAR(30)  NOT NULL,
  Brand           VARCHAR(60)  NOT NULL,
  Model           VARCHAR(80)  NOT NULL,
  ModelYear       INT NULL,
  Budget          DECIMAL(12,2) NULL,
  Notes           VARCHAR(600) NULL,
  Status          ENUM('New','Quoted','Ordered','Closed') NOT NULL DEFAULT 'New',
  CreatedAt       DATETIME NOT NULL,
  CONSTRAINT fk_import_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE TradeIn (
  TradeInID  INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID INT NULL,
  Name       VARCHAR(120) NOT NULL,
  Phone      VARCHAR(30)  NOT NULL,
  Brand      VARCHAR(60)  NOT NULL,
  Model      VARCHAR(80)  NOT NULL,
  ModelYear  INT NOT NULL,
  Mileage    INT NOT NULL,
  `Condition` VARCHAR(30) NOT NULL,
  OfferLow   DECIMAL(12,2) NOT NULL,
  OfferHigh  DECIMAL(12,2) NOT NULL,
  Status     ENUM('Estimated','Inspected','Accepted','Declined') NOT NULL DEFAULT 'Estimated',
  CreatedAt  DATETIME NOT NULL,
  CONSTRAINT fk_tradein_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE FinanceApplication (
  FinanceID     INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID    INT NULL,
  CarID         INT NULL,
  Name          VARCHAR(120) NOT NULL,
  Phone         VARCHAR(30)  NOT NULL,
  DownPayment   DECIMAL(12,2) NOT NULL,
  Months        INT NOT NULL,
  MonthlyIncome DECIMAL(12,2) NOT NULL,
  Employer      VARCHAR(160) NULL,
  Status        ENUM('Submitted','In review','Approved','Declined') NOT NULL DEFAULT 'Submitted',
  CreatedAt     DATETIME NOT NULL,
  CONSTRAINT fk_finance_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE SET NULL,
  CONSTRAINT fk_finance_car      FOREIGN KEY (CarID)      REFERENCES Car (CarID) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE Payment (
  PaymentID         INT AUTO_INCREMENT PRIMARY KEY,
  PurchaseRequestID INT NULL,
  SaleID            INT NULL,
  CustomerID        INT NOT NULL,
  Method            ENUM('InstaPay','Vodafone Cash','Etisalat Cash','Orange Cash','Bank Transfer') NOT NULL,
  Amount            DECIMAL(12,2) NOT NULL,
  Reference         VARCHAR(80)  NULL,
  ReceiptPath       VARCHAR(300) NULL,
  Status            ENUM('Awaiting review','Confirmed','Rejected') NOT NULL DEFAULT 'Awaiting review',
  CreatedAt         DATETIME NOT NULL,
  ReviewedBy        INT NULL,
  ReviewedAt        DATETIME NULL,
  Note              VARCHAR(400) NULL,
  CONSTRAINT fk_payment_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID),
  CONSTRAINT fk_payment_request  FOREIGN KEY (PurchaseRequestID) REFERENCES PurchaseRequest (PurchaseRequestID) ON DELETE SET NULL,
  CONSTRAINT fk_payment_sale     FOREIGN KEY (SaleID) REFERENCES Sale (SaleID) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE Signature (
  SignatureID INT AUTO_INCREMENT PRIMARY KEY,
  SaleID      INT NOT NULL,
  SignerName  VARCHAR(120) NOT NULL,
  SignerRole  VARCHAR(30)  NOT NULL,
  ImagePath   VARCHAR(300) NOT NULL,
  Hash        CHAR(64) NOT NULL,
  SignedAt    DATETIME NOT NULL,
  Ip          VARCHAR(60) NULL,
  Provider    VARCHAR(40) NOT NULL DEFAULT 'Local',
  CONSTRAINT fk_signature_sale FOREIGN KEY (SaleID) REFERENCES Sale (SaleID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE ChatThread (
  ThreadID   INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID INT NULL,
  GuestKey   VARCHAR(60) NULL,
  Name       VARCHAR(120) NULL,
  Phone      VARCHAR(30)  NULL,
  Status     ENUM('Bot','Waiting for staff','Answered','Closed') NOT NULL DEFAULT 'Bot',
  CreatedAt  DATETIME NOT NULL,
  UpdatedAt  DATETIME NOT NULL,
  CONSTRAINT fk_chatthread_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE ChatMessage (
  ChatMessageID INT AUTO_INCREMENT PRIMARY KEY,
  ThreadID      INT NOT NULL,
  Author        ENUM('Customer','Bot','Staff') NOT NULL,
  Body          VARCHAR(1000) NOT NULL,
  CreatedAt     DATETIME NOT NULL,
  CONSTRAINT fk_chatmessage_thread FOREIGN KEY (ThreadID) REFERENCES ChatThread (ThreadID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE Outbox (
  OutboxID    INT AUTO_INCREMENT PRIMARY KEY,
  Channel     VARCHAR(30) NOT NULL DEFAULT 'WhatsApp',
  ToPhone     VARCHAR(30) NOT NULL,
  Template    VARCHAR(60) NOT NULL,
  Body        VARCHAR(1000) NOT NULL,
  RelatedType VARCHAR(30) NULL,
  RelatedID   INT NULL,
  Status      ENUM('Queued','Sent','Not connected','Failed') NOT NULL DEFAULT 'Queued',
  CreatedAt   DATETIME NOT NULL,
  SentAt      DATETIME NULL,
  Note        VARCHAR(300) NULL
) ENGINE = InnoDB;

CREATE TABLE Setting (
  `Key`     VARCHAR(60) PRIMARY KEY,
  `Value`   VARCHAR(600) NOT NULL,
  UpdatedAt DATETIME NOT NULL
) ENGINE = InnoDB;

CREATE TABLE Notification (
  NotificationID INT AUTO_INCREMENT PRIMARY KEY,
  Kind           VARCHAR(40) NOT NULL,
  Title          VARCHAR(160) NOT NULL,
  Body           VARCHAR(600) NOT NULL,
  Link           VARCHAR(200) NULL,
  CreatedAt      DATETIME NOT NULL,
  ReadAt         DATETIME NULL
) ENGINE = InnoDB;

CREATE INDEX idx_car_video_car     ON CarVideo (CarID);
CREATE INDEX idx_pricealert_car    ON PriceAlert (CarID);
CREATE INDEX idx_outbox_status     ON Outbox (Status);
CREATE INDEX idx_payment_status    ON Payment (Status);
CREATE INDEX idx_chatthread_status ON ChatThread (Status);

CREATE TABLE CarIntake (
  CarID     INT PRIMARY KEY,
  ArrivedAt DATETIME NOT NULL,
  Cost      DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_intake_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ----------------------------------------------------------------------------
-- Catalogue analytics and saved searches
-- ----------------------------------------------------------------------------

CREATE TABLE CarView (
  ViewID   INT AUTO_INCREMENT PRIMARY KEY,
  CarID    INT NULL,
  Brand    VARCHAR(60) NULL,
  Model    VARCHAR(80) NULL,
  ViewedAt DATETIME NOT NULL,
  CONSTRAINT fk_carview_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE INDEX idx_carview_car  ON CarView (CarID);
CREATE INDEX idx_carview_time ON CarView (ViewedAt);

CREATE TABLE SavedSearch (
  SearchID   INT AUTO_INCREMENT PRIMARY KEY,
  CustomerID INT NOT NULL,
  Label      VARCHAR(160) NOT NULL,
  Brand      VARCHAR(60) NULL,
  Model      VARCHAR(80) NULL,
  BodyType   VARCHAR(30) NULL,
  MaxPrice   DECIMAL(12,2) NULL,
  CreatedAt  DATETIME NOT NULL,
  Status     VARCHAR(12) NOT NULL DEFAULT 'Active',
  CONSTRAINT fk_savedsearch_customer FOREIGN KEY (CustomerID) REFERENCES Customer (CustomerID) ON DELETE CASCADE,
  ShareToken VARCHAR(32) NULL -- 122: the random token in a share link
) ENGINE = InnoDB;

CREATE INDEX idx_savedsearch_customer ON SavedSearch (CustomerID);

CREATE TABLE SavedSearchHit (
  HitID     INT AUTO_INCREMENT PRIMARY KEY,
  SearchID  INT NOT NULL,
  CarID     INT NOT NULL,
  OldPrice  DECIMAL(12,2) NOT NULL,
  NewPrice  DECIMAL(12,2) NOT NULL,
  CreatedAt DATETIME NOT NULL,
  SeenAt    DATETIME NULL,
  CONSTRAINT fk_savedhit_search FOREIGN KEY (SearchID) REFERENCES SavedSearch (SearchID) ON DELETE CASCADE,
  CONSTRAINT fk_savedhit_car FOREIGN KEY (CarID) REFERENCES Car (CarID) ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE INDEX idx_savedhit_search ON SavedSearchHit (SearchID);
