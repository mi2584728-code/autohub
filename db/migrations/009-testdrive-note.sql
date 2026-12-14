-- 137: a note the salesperson leaves after a test drive.
--
-- A note belongs to the booking, not to the customer, so it gets its own table
-- beside TestDrive: the diagram's entity keeps exactly its attributes. The
-- foreign key carries ON DELETE CASCADE so a booking that goes takes its notes
-- with it, and the index is what the drive page reads them by.

CREATE TABLE IF NOT EXISTS TestDriveNote (
  NoteID      INTEGER PRIMARY KEY AUTOINCREMENT,
  TestDriveID INTEGER NOT NULL REFERENCES TestDrive (TestDriveID) ON DELETE CASCADE,
  EmployeeID  INTEGER NULL REFERENCES Employee (EmployeeID),
  Note        TEXT NOT NULL,
  CreatedAt   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_testdrivenote_drive ON TestDriveNote (TestDriveID);
