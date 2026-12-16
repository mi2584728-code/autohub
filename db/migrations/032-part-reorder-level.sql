-- 229: the level under which a part wants ordering.
ALTER TABLE Part ADD COLUMN ReorderLevel INTEGER NOT NULL DEFAULT 3;
