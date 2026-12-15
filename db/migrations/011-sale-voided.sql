-- 155/156: a sale that was voided stays on the books.
--
-- Cancelling used to delete the Sale row and leave only the cancellation. The
-- sale itself vanished, so the books could not show that a sale had been made
-- and then voided, or who voided it. The row stays now, marked, and every live
-- figure filters on VoidedAt IS NULL.

ALTER TABLE Sale ADD COLUMN VoidedAt TEXT NULL;
ALTER TABLE Sale ADD COLUMN VoidedBy INTEGER NULL;
ALTER TABLE Sale ADD COLUMN VoidReason TEXT NULL;
ALTER TABLE Sale ADD COLUMN VoidNote TEXT NULL;

-- Every live figure asks for a sale that is still standing. One view keeps that
-- rule in one place instead of in forty WHERE clauses: a query that wants the
-- voided rows too reads Sale itself.
CREATE VIEW IF NOT EXISTS LiveSale AS SELECT * FROM Sale WHERE VoidedAt IS NULL;
