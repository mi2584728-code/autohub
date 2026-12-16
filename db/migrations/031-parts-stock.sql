-- 228: the parts shelf. A workshop counts what it has before it promises a repair.
CREATE TABLE Part (
  PartID     INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID   INTEGER NOT NULL REFERENCES Branch (BranchID) ON DELETE CASCADE,
  Name       TEXT    NOT NULL,
  Stock      INTEGER NOT NULL DEFAULT 0,
  UnitPrice  REAL    NOT NULL DEFAULT 0,
  UNIQUE (BranchID, Name)
);

CREATE INDEX idx_part_branch ON Part (BranchID);
