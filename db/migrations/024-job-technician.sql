-- 213: who did the work on a job, and what they found.
-- A workshop's technicians are their own list, not app users: they work on cars
-- and the office keeps the record.
CREATE TABLE Technician (
  TechnicianID INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID     INTEGER NOT NULL REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Name         TEXT    NOT NULL,
  Active       INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_technician_branch ON Technician (BranchID);

ALTER TABLE Maintenance ADD COLUMN TechnicianID INTEGER NULL REFERENCES Technician (TechnicianID);
ALTER TABLE Maintenance ADD COLUMN TechnicianNote TEXT NULL;
