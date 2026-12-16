-- 217: how long the workshop stands behind the work on a job.
-- Null means nobody said, which is not the same as no warranty.
ALTER TABLE Maintenance ADD COLUMN WarrantyMonths INTEGER NULL;
