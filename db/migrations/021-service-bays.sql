-- 208: the bays a branch workshop works in, and which one a job sits in.
CREATE TABLE ServiceBay (
  BayID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID INTEGER NOT NULL REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Name     TEXT    NOT NULL,
  Active   INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_servicebay_branch ON ServiceBay (BranchID);

ALTER TABLE Maintenance ADD COLUMN BayID INTEGER NULL REFERENCES ServiceBay (BayID);
