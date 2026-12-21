-- A database made before these features shipped could never get them.
--
-- The schema file is what a fresh database is built from, and a migration is
-- what an older one gets. Six tables and five columns were added to the schema
-- and to no migration, so a database created before them stayed without them
-- and every page that read one answered 500 - the home page reads
-- Branch.ClosedAt, so the front door of the showroom was the first thing to go.
-- Nobody saw it because the demo host has no disk to keep a database on and
-- every test starts from a fresh one.
--
-- Everything here is written to be a no-op on a fresh database: CREATE TABLE IF
-- NOT EXISTS, and the runner treats "duplicate column name" as done.
CREATE TABLE IF NOT EXISTS UserPreference (
  Kind  TEXT NOT NULL, -- 'customer' or 'employee'
  UserID INTEGER NOT NULL,
  Theme TEXT NOT NULL DEFAULT 'light',
  PRIMARY KEY (Kind, UserID)
);

CREATE TABLE IF NOT EXISTS ShiftDuty (
  DutyID    INTEGER PRIMARY KEY AUTOINCREMENT,
  StaffID   INTEGER NOT NULL REFERENCES Employee (EmployeeID),
  BranchID  INTEGER NOT NULL REFERENCES Branch (BranchID),
  StartedAt TEXT NOT NULL,
  EndedAt   TEXT NULL
);

CREATE TABLE IF NOT EXISTS CarTransfer (
  TransferID   INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID        INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  FromBranchID INTEGER NULL REFERENCES Branch (BranchID),
  ToBranchID   INTEGER NOT NULL REFERENCES Branch (BranchID),
  ByStaffID    INTEGER NULL REFERENCES Employee (EmployeeID),
  At           TEXT NOT NULL,
  Status       TEXT NOT NULL DEFAULT 'Arrived',
  ArrivedAt    TEXT NULL,
  ReceivedBy   INTEGER NULL REFERENCES Employee (EmployeeID),
  CancelledAt  TEXT NULL,
  CancelledBy  INTEGER NULL REFERENCES Employee (EmployeeID),
  CancelReason TEXT NULL
);

CREATE TABLE IF NOT EXISTS StockCount (
  CountID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID   INTEGER NOT NULL REFERENCES Branch (BranchID),
  CountedBy  INTEGER NULL REFERENCES Employee (EmployeeID),
  CountedAt  TEXT NOT NULL,
  Note       TEXT NULL,
  SeenCount  INTEGER NOT NULL DEFAULT 0,
  CarsCount  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS StockCountLine (
  CountID INTEGER NOT NULL REFERENCES StockCount (CountID) ON DELETE CASCADE,
  CarID   INTEGER NOT NULL REFERENCES Car (CarID) ON DELETE CASCADE,
  Seen    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (CountID, CarID)
);

CREATE TABLE IF NOT EXISTS ExportLog (
  ExportID   INTEGER PRIMARY KEY AUTOINCREMENT,
  StaffID    INTEGER NULL REFERENCES Employee (EmployeeID),
  StaffName  TEXT NOT NULL,
  ReportKey  TEXT NOT NULL,
  ReportName TEXT NOT NULL,
  Format     TEXT NOT NULL,
  Rows       INTEGER NOT NULL DEFAULT 0,
  At         TEXT NOT NULL
);

ALTER TABLE Branch ADD COLUMN ClosedAt TEXT NULL;
ALTER TABLE Branch ADD COLUMN CountEveryDays INTEGER NOT NULL DEFAULT 7;
ALTER TABLE Car ADD COLUMN ArrivalDate TEXT;
ALTER TABLE Car ADD COLUMN Plate TEXT;
ALTER TABLE StaffAccount ADD COLUMN ReadOnly INTEGER NOT NULL DEFAULT 0;
