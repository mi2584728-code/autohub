-- 202: the odometer reading at a service visit, so a reminder can work on distance
-- as well as on the calendar. Nullable: every visit recorded before this change
-- has no reading, and the reminder falls back to the date for those.
ALTER TABLE Maintenance ADD COLUMN Mileage INT NULL;
