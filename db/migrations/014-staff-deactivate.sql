-- 181: switch a staff account off instead of deleting it.
--
-- A salesperson who leaves keeps their name on every sale they wrote, so the
-- account usually cannot be deleted. DeactivatedAt is the moment an admin
-- switched the login off; NULL means the account still works.

ALTER TABLE StaffAccount ADD COLUMN DeactivatedAt TEXT NULL;
