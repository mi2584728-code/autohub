-- 205: a job's total becomes the sum of its lines - labour, parts, adjustments.
-- Maintenance.Cost stays the stored total (five reports sum it for service
-- revenue), but from here it is written by src/job-costs.js, not typed.
ALTER TABLE Maintenance ADD COLUMN LabourHours REAL NOT NULL DEFAULT 0;
ALTER TABLE Maintenance ADD COLUMN LabourRate REAL NOT NULL DEFAULT 0;

-- A charge that is neither hours nor parts: a diagnostic fee, a callout, a
-- discount for a regular. The amount is signed and the reason is required, so
-- the line cannot become a free-text way to type any total.
CREATE TABLE JobAdjustment (
  AdjustmentID  INTEGER PRIMARY KEY AUTOINCREMENT,
  MaintenanceID INTEGER NOT NULL REFERENCES Maintenance (MaintenanceID) ON DELETE CASCADE,
  Amount        REAL    NOT NULL,
  Reason        TEXT    NOT NULL
);

CREATE INDEX idx_jobadjustment_job ON JobAdjustment (MaintenanceID);

-- No total moves: each job's old typed cost becomes one carried-over line for
-- whatever its parts did not already account for, so the derived total equals
-- the figure it had the day before this ran.
INSERT INTO JobAdjustment (MaintenanceID, Amount, Reason)
SELECT m.MaintenanceID,
       ROUND(m.Cost - COALESCE((SELECT SUM(p.Quantity * p.UnitPrice) FROM JobPart p WHERE p.MaintenanceID = m.MaintenanceID), 0), 2),
       'Carried over from the previous record'
FROM Maintenance m
WHERE ROUND(m.Cost - COALESCE((SELECT SUM(p.Quantity * p.UnitPrice) FROM JobPart p WHERE p.MaintenanceID = m.MaintenanceID), 0), 2) <> 0
  AND NOT EXISTS (SELECT 1 FROM JobAdjustment a WHERE a.MaintenanceID = m.MaintenanceID);
