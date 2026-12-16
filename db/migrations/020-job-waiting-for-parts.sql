-- 207: a car can be parked waiting for parts. A workshop needs that state on its
-- own: the car is not being worked on and it is not done, and a sheet that says
-- «قيد التنفيذ» while nobody can touch the car is a sheet that lies.
--
-- SQLite cannot change a CHECK constraint in place, so the table is rebuilt with
-- the new list and the rows are carried across unchanged.
CREATE TABLE ServiceStatus_new (
  MaintenanceID INTEGER PRIMARY KEY REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Status        TEXT NOT NULL DEFAULT 'Scheduled'
                CHECK (Status IN ('Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled')),
  UpdatedAt     TEXT NOT NULL
);

INSERT INTO ServiceStatus_new (MaintenanceID, Status, UpdatedAt)
SELECT MaintenanceID, Status, UpdatedAt FROM ServiceStatus;

DROP TABLE ServiceStatus;

ALTER TABLE ServiceStatus_new RENAME TO ServiceStatus;
