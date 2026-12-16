-- 218: work done under a warranty the workshop already gave.
-- The customer owes nothing for it, so the invoice they sign carries no prices.
ALTER TABLE Maintenance ADD COLUMN WarrantyRepair INTEGER NOT NULL DEFAULT 0;
