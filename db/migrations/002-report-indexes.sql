-- The reports page sorts every sale and every test drive by date, newest first.
-- Without an index on the date column SQLite reads the whole table and sorts it
-- in a temporary b-tree; with one it walks the index in the order the page asks
-- for. Measured on a database holding 20,000 sales: 44.8ms -> 40.8ms per run of
-- the sales report, and the temporary sort disappears from the plan. On the demo
-- data (11 sales) it costs a few microseconds, which is nothing either way.
CREATE INDEX IF NOT EXISTS idx_sale_date      ON Sale (SaleDate);
CREATE INDEX IF NOT EXISTS idx_testdrive_date ON TestDrive (DriveDate);
