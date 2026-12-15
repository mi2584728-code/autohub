-- 148: the car a customer hands in as part of a sale.
--
-- One trade-in per sale, so the sale's own id is the key. The diagram's Sale
-- keeps exactly its attributes, the same way a test-drive note sits beside
-- TestDrive.

CREATE TABLE IF NOT EXISTS SaleTradeIn (
  SaleID     INTEGER PRIMARY KEY REFERENCES Sale (SaleID) ON DELETE CASCADE,
  Brand      TEXT NOT NULL,
  Model      TEXT NOT NULL,
  ModelYear  INTEGER NOT NULL,
  Plate      TEXT NULL,
  Mileage    INTEGER NOT NULL DEFAULT 0,
  Value      REAL NOT NULL,
  Note       TEXT NULL,
  CreatedAt  TEXT NOT NULL
);
