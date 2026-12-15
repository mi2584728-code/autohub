-- 204: the parts a job used. Before this a job was one description and one cost,
-- so a workshop could not say which parts went into the car or what each cost.
CREATE TABLE JobPart (
  PartID        INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Description   TEXT NOT NULL,
  Quantity      INTEGER NOT NULL DEFAULT 1,
  UnitPrice     REAL NOT NULL DEFAULT 0
);

CREATE INDEX idx_jobpart_job ON JobPart (MaintenanceID);
