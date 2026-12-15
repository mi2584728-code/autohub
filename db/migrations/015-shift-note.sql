-- 183: one note a day, per branch.
--
-- What the person on the desk needs the next person to know: a lift is out of
-- order, a customer is coming back at four, the cash drawer is short. One row a
-- day per branch, overwritten as the day goes on.

CREATE TABLE IF NOT EXISTS ShiftNote (
  NoteID    INTEGER PRIMARY KEY AUTOINCREMENT,
  BranchID  INTEGER NOT NULL REFERENCES Branch (BranchID),
  Day       TEXT NOT NULL,
  Note      TEXT NOT NULL,
  AuthorID  INTEGER NULL REFERENCES Employee (EmployeeID),
  UpdatedAt TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_shiftnote_branch_day ON ShiftNote (BranchID, Day);
