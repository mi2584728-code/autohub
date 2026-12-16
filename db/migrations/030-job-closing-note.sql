-- 227: a job cannot be closed without a note saying what was done.
ALTER TABLE Maintenance ADD COLUMN ClosingNote TEXT;
