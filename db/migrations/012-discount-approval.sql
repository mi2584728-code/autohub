-- 165: a discount over the shop's limit needs a manager's yes.
--
-- The sale is not written yet: the row holds the deal exactly as the salesperson
-- proposed it, so the manager approves the numbers that were offered rather than
-- a second version typed from memory. Approving turns the row into a real sale;
-- rejecting leaves the car where it is.

CREATE TABLE IF NOT EXISTS DiscountApproval (
  ApprovalID    INTEGER PRIMARY KEY AUTOINCREMENT,
  CarID         INTEGER NOT NULL REFERENCES Car (CarID),
  CustomerID    INTEGER NOT NULL REFERENCES Customer (CustomerID),
  EmployeeID    INTEGER NOT NULL REFERENCES Employee (EmployeeID),
  AskingPrice   REAL NOT NULL,
  Amount        REAL NOT NULL,
  PaymentMethod TEXT NOT NULL,
  TradeIn       TEXT NULL,
  Status        TEXT NOT NULL DEFAULT 'Pending' CHECK (Status IN ('Pending', 'Approved', 'Rejected')),
  RequestedAt   TEXT NOT NULL,
  DecidedBy     INTEGER NULL REFERENCES Employee (EmployeeID),
  DecidedAt     TEXT NULL,
  Note          TEXT NULL,
  SaleID        INTEGER NULL REFERENCES Sale (SaleID)
);

CREATE INDEX IF NOT EXISTS idx_discount_approval_status ON DiscountApproval (Status);
