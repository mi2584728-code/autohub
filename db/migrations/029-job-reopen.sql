-- 226: a finished job that had to be opened again, and why.
CREATE TABLE JobReopen (
  ReopenID      INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Reason        TEXT    NOT NULL,
  ReopenedBy    INTEGER NULL,
  ReopenedAt    TEXT    NOT NULL
);

CREATE INDEX idx_jobreopen_job ON JobReopen (MaintenanceID);
