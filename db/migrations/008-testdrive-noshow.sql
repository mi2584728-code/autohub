-- 134: a test drive can end in a no-show.
--
-- SQLite cannot widen a CHECK in place, so the table is rebuilt: the new one
-- accepts the extra state, the rows are copied across, and the two indexes the
-- schema declares are put back. A database built from the current schema file
-- already accepts 'NoShow', so there the rebuild copies the table onto itself
-- and changes nothing - one path for old files and new ones, which is what the
-- ledger expects.

CREATE TABLE TestDrive_noshow (
  TestDriveID INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID       INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID  INTEGER NOT NULL REFERENCES Customer (CustomerID),
  DriveDate   TEXT NOT NULL,
  Status      TEXT NOT NULL DEFAULT 'Pending'
              CHECK (Status IN ('Pending', 'Confirmed', 'Completed', 'NoShow', 'Cancelled'))
);

INSERT INTO TestDrive_noshow (TestDriveID, CarID, CustomerID, DriveDate, Status)
  SELECT TestDriveID, CarID, CustomerID, DriveDate, Status FROM TestDrive;

DROP TABLE TestDrive;

ALTER TABLE TestDrive_noshow RENAME TO TestDrive;

CREATE INDEX IF NOT EXISTS idx_testdrive_date ON TestDrive (DriveDate);
CREATE INDEX IF NOT EXISTS idx_testdrive_car  ON TestDrive (CarID);
