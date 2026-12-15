-- 184: the list that survives the shift change.
--
-- The note is what happened today; this is what still has to happen. An item
-- stays on the list, branch by branch, until somebody ticks it off, so the next
-- shift inherits the work instead of reading it in a paragraph and forgetting it.

CREATE TABLE IF NOT EXISTS ShiftHandover (
  ItemID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID  INTEGER NOT NULL REFERENCES Branch (BranchID),
  Text      TEXT NOT NULL,
  AddedBy   INTEGER NULL REFERENCES Employee (EmployeeID),
  AddedAt   TEXT NOT NULL,
  DoneBy    INTEGER NULL REFERENCES Employee (EmployeeID),
  DoneAt    TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_handover_branch ON ShiftHandover (BranchID, DoneAt);
