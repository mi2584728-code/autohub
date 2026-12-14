-- Columns the app grew after the first release.
--
-- A demo database is a file that outlives a code change, so a build that starts
-- against yesterday's file has to add these itself instead of asking the owner
-- to throw the demo data away. A fresh database gets them from the schema file;
-- on one that already has them each statement is skipped, so this is safe to
-- leave in place forever.

ALTER TABLE Car ADD COLUMN DeletedAt TEXT;
ALTER TABLE Car ADD COLUMN HoldUntil TEXT;
ALTER TABLE Car ADD COLUMN HoldCustomerID INTEGER;
