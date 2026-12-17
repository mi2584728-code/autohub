# Auto Hub - schema notes

Companion to the two diagrams in this folder:

* `er-diagram.svg` / `er-diagram.png` - the seven entities of the assignment diagram.
* `er-supporting.svg` / `er-supporting.png` - the supporting tables the application needs.
* `er-diagram.mmd` - the same model as Mermaid text, for editing in any Mermaid viewer.

Both images and this file are generated from `db/schema.sql`, so they cannot drift
away from the schema that is submitted:

```bash
node scripts/er-diagram.mjs
node scripts/schema-notes.mjs
```

## 1. The seven entities, exactly as drawn

The assignment's database diagram gives seven entities. Their names, primary keys,
foreign keys and attributes are reproduced here without a single addition or rename.

### Branch

| Attribute | Type | Role |
| --- | --- | --- |
| `BranchID` | INT | primary key |
| `Name` | VARCHAR(100) | not null |
| `Location` | VARCHAR(200) | not null |
| `Phone` | VARCHAR(30) | not null |
| `ClosedAt` | DATETIME |  |
| `CountEveryDays` | INT | not null |
| `DeliveryDays` | TINYINT |  |

### Employee

| Attribute | Type | Role |
| --- | --- | --- |
| `EmployeeID` | INT | primary key |
| `Name` | VARCHAR(100) | not null |
| `Role` | ENUM('Admin', 'Sales Employee', 'Manager') | not null |
| `Salary` | DECIMAL(12, 2) | not null |
| `Phone` | VARCHAR(30) | not null |
| `BranchID` | INT | foreign key to Branch |

### Customer

| Attribute | Type | Role |
| --- | --- | --- |
| `CustomerID` | INT | primary key |
| `Name` | VARCHAR(100) | not null |
| `Phone` | VARCHAR(30) | not null |
| `Email` | VARCHAR(150) | unique, not null |
| `Password` | VARCHAR(255) | not null |

### Car

| Attribute | Type | Role |
| --- | --- | --- |
| `CarID` | INT | primary key |
| `Brand` | VARCHAR(60) | not null |
| `Model` | VARCHAR(80) | not null |
| `Year` | SMALLINT | not null |
| `Color` | VARCHAR(40) | not null |
| `Price` | DECIMAL(12, 2) | not null |
| `Status` | ENUM('Available', 'Reserved', 'Sold', 'In Maintenance') | not null |
| `BranchID` | INT | foreign key to Branch |
| `ArrivalDate` | DATE |  |
| `VIN` | CHAR(17) |  |
| `Featured` | TINYINT(1) | not null |
| `FeaturedRank` | INT |  |
| `Mileage` | INT |  |
| `Plate` | VARCHAR(20) |  |
| `PlateCountry` | VARCHAR(2) | not null |
| `HoldUntil` | DATETIME |  |
| `HoldCustomerID` | INT |  |
| `DeletedAt` | DATETIME |  |

### Sale

| Attribute | Type | Role |
| --- | --- | --- |
| `SaleID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `CustomerID` | INT | foreign key to Customer |
| `EmployeeID` | INT | foreign key to Employee |
| `SaleDate` | DATETIME | not null |
| `Amount` | DECIMAL(12, 2) | not null |
| `PaymentMethod` | ENUM('Cash', 'Card', 'Bank Transfer', 'Installments') | not null |
| `VoidedAt` | DATETIME |  |
| `VoidedBy` | INT |  |
| `VoidReason` | VARCHAR(60) |  |
| `VoidNote` | VARCHAR(300) |  |

### TestDrive

| Attribute | Type | Role |
| --- | --- | --- |
| `TestDriveID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `CustomerID` | INT | foreign key to Customer |
| `DriveDate` | DATETIME | not null |
| `Status` | ENUM('Pending', 'Confirmed', 'Completed', 'NoShow', 'Cancelled') | not null |

### Maintenance

| Attribute | Type | Role |
| --- | --- | --- |
| `MaintenanceID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `CustomerID` | INT | foreign key to Customer |
| `ServiceDate` | DATETIME | not null |
| `Description` | VARCHAR(300) | not null |
| `Cost` | DECIMAL(12, 2) | not null |
| `Mileage` | INT |  |
| `LabourHours` | DECIMAL(6, 2) | not null |
| `LabourRate` | DECIMAL(12, 2) | not null |
| `BayID` | INT |  |
| `TechnicianID` | INT |  |
| `TechnicianNote` | VARCHAR(400) |  |
| `WarrantyMonths` | INT |  |
| `WarrantyRepair` | TINYINT(1) | not null |
| `ClosingNote` | VARCHAR(600) |  |

## 2. The relationships of the diagram

| Parent | Child | Cardinality | Foreign key |
| --- | --- | --- | --- |
| Branch | Employee | one to many | `Employee.BranchID` |
| Branch | Car | one to many | `Car.BranchID` |
| Car | Sale | one to many | `Sale.CarID` |
| Customer | Sale | one to many | `Sale.CustomerID` |
| Employee | Sale | one to many | `Sale.EmployeeID` |
| Car | TestDrive | one to many | `TestDrive.CarID` |
| Customer | TestDrive | one to many | `TestDrive.CustomerID` |
| Car | Maintenance | one to many | `Maintenance.CarID` |
| Customer | Maintenance | one to many | `Maintenance.CustomerID` |

Read the table as: one row of the parent can be referenced by many rows of the child,
which is what the crow's foot in the diagram marks. Every child holds at most one
parent, because the foreign key column is a single value.

## 3. The supporting tables

The diagram has no place for a staff login, for a purchase that has not been confirmed
yet, or for the workshop state of a service job. Rather than adding columns to the
seven entities, everything extra lives in its own table that references them. The
seven stay byte for byte what the document specifies, and the extra behaviour is
visible as extra tables.

### UserPreference

| Attribute | Type | Role |
| --- | --- | --- |
| `Kind` | VARCHAR(12) | not null |
| `UserID` | INT | not null |
| `Theme` | VARCHAR(8) | not null |

### SaleTradeIn

| Attribute | Type | Role |
| --- | --- | --- |
| `SaleID` | INT | primary key |
| `Brand` | VARCHAR(60) | not null |
| `Model` | VARCHAR(80) | not null |
| `ModelYear` | INT | not null |
| `Plate` | VARCHAR(30) |  |
| `Mileage` | INT | not null |
| `Value` | DECIMAL(12, 2) | not null |
| `Note` | VARCHAR(300) |  |
| `CreatedAt` | DATETIME | not null |

### DiscountApproval

| Attribute | Type | Role |
| --- | --- | --- |
| `ApprovalID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `CustomerID` | INT | foreign key to Customer |
| `EmployeeID` | INT | foreign key to Employee |
| `AskingPrice` | DECIMAL(12, 2) | not null |
| `Amount` | DECIMAL(12, 2) | not null |
| `PaymentMethod` | VARCHAR(30) | not null |
| `TradeIn` | TEXT |  |
| `Status` | VARCHAR(12) | not null |
| `RequestedAt` | DATETIME | not null |
| `DecidedBy` | INT |  |
| `DecidedAt` | DATETIME |  |
| `Note` | VARCHAR(300) |  |
| `SaleID` | INT |  |

### ShiftHandover

| Attribute | Type | Role |
| --- | --- | --- |
| `ItemID` | INT | primary key |
| `BranchID` | INT | foreign key to Branch |
| `Text` | VARCHAR(300) | not null |
| `AddedBy` | INT | foreign key to Employee |
| `AddedAt` | DATETIME | not null |
| `DoneBy` | INT | foreign key to Employee |
| `DoneAt` | DATETIME |  |

### ShiftNote

| Attribute | Type | Role |
| --- | --- | --- |
| `NoteID` | INT | primary key |
| `BranchID` | INT | foreign key to Branch |
| `Day` | DATE | not null |
| `Note` | TEXT | not null |
| `AuthorID` | INT | foreign key to Employee |
| `UpdatedAt` | DATETIME | not null |

### ShiftDuty

| Attribute | Type | Role |
| --- | --- | --- |
| `DutyID` | INT | primary key |
| `StaffID` | INT | foreign key to Employee |
| `BranchID` | INT | foreign key to Branch |
| `StartedAt` | DATETIME | not null |
| `EndedAt` | DATETIME |  |

### CarTransfer

| Attribute | Type | Role |
| --- | --- | --- |
| `TransferID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `FromBranchID` | INT | foreign key to Branch |
| `ToBranchID` | INT | foreign key to Branch |
| `ByStaffID` | INT | foreign key to Employee |
| `At` | DATETIME | not null |
| `Status` | VARCHAR(20) | not null |
| `ArrivedAt` | DATETIME |  |
| `ReceivedBy` | INT | foreign key to Employee |
| `CancelledAt` | DATETIME |  |
| `CancelledBy` | INT | foreign key to Employee |
| `CancelReason` | VARCHAR(200) |  |

### StockCount

| Attribute | Type | Role |
| --- | --- | --- |
| `CountID` | INT | primary key |
| `BranchID` | INT | foreign key to Branch |
| `CountedBy` | INT | foreign key to Employee |
| `CountedAt` | DATETIME | not null |
| `Note` | VARCHAR(400) |  |
| `SeenCount` | INT | not null |
| `CarsCount` | INT | not null |

### StockCountLine

| Attribute | Type | Role |
| --- | --- | --- |
| `CountID` | INT | foreign key to StockCount |
| `CarID` | INT | foreign key to Car |
| `Seen` | TINYINT | not null |

### ExportLog

| Attribute | Type | Role |
| --- | --- | --- |
| `ExportID` | INT | primary key |
| `StaffID` | INT | foreign key to Employee |
| `StaffName` | VARCHAR(100) | not null |
| `ReportKey` | VARCHAR(60) | not null |
| `ReportName` | VARCHAR(160) | not null |
| `Format` | VARCHAR(10) | not null |
| `Rows` | INT | not null |
| `At` | DATETIME | not null |

### LoginAttempt

| Attribute | Type | Role |
| --- | --- | --- |
| `Email` | VARCHAR(190) | primary key |
| `Fails` | INT | not null |
| `FirstAt` | DATETIME | not null |
| `LockedUntil` | DATETIME |  |

### TestDriveNote

| Attribute | Type | Role |
| --- | --- | --- |
| `NoteID` | INT | primary key |
| `TestDriveID` | INT | foreign key to TestDrive |
| `EmployeeID` | INT | foreign key to Employee |
| `Note` | VARCHAR(400) | not null |
| `CreatedAt` | DATETIME | not null |

### JobPart

| Attribute | Type | Role |
| --- | --- | --- |
| `PartID` | INT | primary key |
| `MaintenanceID` | INT | foreign key to Maintenance |
| `Description` | VARCHAR(200) | not null |
| `Quantity` | INT | not null |
| `UnitPrice` | DECIMAL(12, 2) | not null |

### JobAdjustment

| Attribute | Type | Role |
| --- | --- | --- |
| `AdjustmentID` | INT | primary key |
| `MaintenanceID` | INT | foreign key to Maintenance |
| `Amount` | DECIMAL(12, 2) | not null |
| `Reason` | VARCHAR(200) | not null |
| `ApprovedAt` | DATETIME |  |

### ServiceBay

| Attribute | Type | Role |
| --- | --- | --- |
| `BayID` | INT | primary key |
| `BranchID` | INT | foreign key to Branch |
| `Name` | VARCHAR(60) | not null |
| `Active` | TINYINT(1) | not null |

### JobPhoto

| Attribute | Type | Role |
| --- | --- | --- |
| `JobPhotoID` | INT | primary key |
| `MaintenanceID` | INT | foreign key to Maintenance |
| `Url` | VARCHAR(255) | not null |
| `FileName` | VARCHAR(120) |  |
| `Caption` | VARCHAR(200) |  |
| `UploadedAt` | DATETIME | not null |

### Technician

| Attribute | Type | Role |
| --- | --- | --- |
| `TechnicianID` | INT | primary key |
| `BranchID` | INT | foreign key to Branch |
| `Name` | VARCHAR(120) | not null |
| `Active` | TINYINT(1) | not null |

### Part

| Attribute | Type | Role |
| --- | --- | --- |
| `PartID` | INT | primary key |
| `BranchID` | INT | foreign key to Branch |
| `Name` | VARCHAR(120) | not null |
| `Stock` | INT | not null |
| `UnitPrice` | DECIMAL(12,2) | not null |
| `ReorderLevel` | INT | not null |

### JobReopen

| Attribute | Type | Role |
| --- | --- | --- |
| `ReopenID` | INT | primary key |
| `MaintenanceID` | INT | foreign key to Maintenance |
| `Reason` | VARCHAR(400) | not null |
| `ReopenedBy` | INT |  |
| `ReopenedAt` | VARCHAR(20) | not null |

### ModelSchedule

| Attribute | Type | Role |
| --- | --- | --- |
| `ModelScheduleID` | INT | primary key |
| `Brand` | VARCHAR(80) | not null |
| `Model` | VARCHAR(80) | not null |
| `IntervalKm` | INT | not null |
| `IntervalMonths` | INT | not null |

### StaffAccount

| Attribute | Type | Role |
| --- | --- | --- |
| `EmployeeID` | INT | primary key |
| `Email` | VARCHAR(150) | unique, not null |
| `Password` | VARCHAR(255) | not null |
| `DeactivatedAt` | DATETIME |  |
| `ReadOnly` | TINYINT(1) | not null |

### PurchaseRequest

| Attribute | Type | Role |
| --- | --- | --- |
| `PurchaseRequestID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `CustomerID` | INT | foreign key to Customer |
| `EmployeeID` | INT | foreign key to Employee |
| `Amount` | DECIMAL(12, 2) | not null |
| `PaymentMethod` | ENUM('Cash', 'Card', 'Bank Transfer', 'Installments') | not null |
| `RequestedAt` | DATETIME | not null |
| `Status` | ENUM('Pending', 'Confirmed', 'Cancelled') | not null |
| `SaleID` | INT | foreign key to Sale |

### ServiceStatus

| Attribute | Type | Role |
| --- | --- | --- |
| `MaintenanceID` | INT | primary key |
| `Status` | ENUM('Scheduled', 'In Progress', 'Waiting for parts', 'Completed', 'Cancelled') | not null |
| `UpdatedAt` | DATETIME | not null |

### ActivityLog

| Attribute | Type | Role |
| --- | --- | --- |
| `LogID` | INT | primary key |
| `ActorType` | VARCHAR(20) | not null |
| `ActorID` | INT |  |
| `ActorName` | VARCHAR(100) | not null |
| `Action` | VARCHAR(60) | not null |
| `Details` | VARCHAR(400) | not null |
| `CreatedAt` | DATETIME | not null |

### BranchTaxInfo

| Attribute | Type | Role |
| --- | --- | --- |
| `BranchID` | INT | primary key |
| `TaxRegistrationNumber` | VARCHAR(30) | not null |
| `CommercialRegister` | VARCHAR(30) | not null |

### CarPhoto

| Attribute | Type | Role |
| --- | --- | --- |
| `PhotoID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `Url` | VARCHAR(255) | not null |
| `FileName` | VARCHAR(120) |  |
| `Caption` | VARCHAR(120) |  |
| `IsPrimary` | TINYINT(1) | not null |
| `SortOrder` | INT | not null |
| `UploadedAt` | DATETIME | not null |

### CarSpec

| Attribute | Type | Role |
| --- | --- | --- |
| `CarID` | INT | primary key |
| `BodyType` | VARCHAR(30) | not null |
| `Fuel` | VARCHAR(20) | not null |
| `Transmission` | VARCHAR(20) | not null |
| `Seats` | TINYINT | not null |
| `EngineCC` | INT | not null |
| `Power` | INT | not null |
| `Origin` | VARCHAR(40) |  |
| `SafetyRating` | TINYINT |  |
| `WarrantyMonths` | SMALLINT |  |

### Supplier

| Attribute | Type | Role |
| --- | --- | --- |
| `SupplierID` | INT | primary key |
| `Name` | VARCHAR(150) | not null |
| `ContactPerson` | VARCHAR(120) |  |
| `Phone` | VARCHAR(30) |  |
| `Email` | VARCHAR(150) |  |
| `Address` | VARCHAR(200) |  |
| `Category` | VARCHAR(60) |  |
| `CreatedAt` | DATETIME | not null |

### PurchaseOrder

| Attribute | Type | Role |
| --- | --- | --- |
| `PurchaseOrderID` | INT | primary key |
| `SupplierID` | INT | foreign key to Supplier |
| `BranchID` | INT | foreign key to Branch |
| `OrderDate` | DATE | not null |
| `ExpectedDate` | DATE |  |
| `Status` | ENUM('Ordered', 'Received', 'Cancelled') | not null |
| `TotalAmount` | DECIMAL(14, 2) | not null |
| `Notes` | VARCHAR(300) |  |
| `CreatedBy` | INT | foreign key to Employee |

### PurchaseOrderItem

| Attribute | Type | Role |
| --- | --- | --- |
| `ItemID` | INT | primary key |
| `PurchaseOrderID` | INT | foreign key to PurchaseOrder |
| `Description` | VARCHAR(200) | not null |
| `Quantity` | INT | not null |
| `UnitCost` | DECIMAL(12, 2) | not null |

### CarPriceHistory

| Attribute | Type | Role |
| --- | --- | --- |
| `PriceHistoryID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `OldPrice` | DECIMAL(12, 2) | not null |
| `NewPrice` | DECIMAL(12, 2) | not null |
| `Reason` | VARCHAR(200) |  |
| `ChangedBy` | INT | foreign key to Employee |
| `ChangedAt` | DATETIME | not null |

### CarCompliance

| Attribute | Type | Role |
| --- | --- | --- |
| `CarID` | INT | primary key |
| `InsuranceProvider` | VARCHAR(120) |  |
| `PolicyNumber` | VARCHAR(60) |  |
| `InsuranceExpiry` | DATE |  |
| `LicenceExpiry` | DATE |  |

### SaleCancellation

| Attribute | Type | Role |
| --- | --- | --- |
| `CancellationID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `CustomerID` | INT |  |
| `EmployeeID` | INT |  |
| `SaleDate` | DATE |  |
| `Amount` | DECIMAL(12, 2) | not null |
| `Reason` | VARCHAR(60) | not null |
| `Note` | VARCHAR(300) |  |
| `CancelledBy` | INT |  |
| `CancelledAt` | DATETIME | not null |

### Favourite

| Attribute | Type | Role |
| --- | --- | --- |
| `CustomerID` | INT | foreign key to Customer |
| `CarID` | INT | foreign key to Car |
| `CreatedAt` | DATETIME | not null |

### ServiceRating

| Attribute | Type | Role |
| --- | --- | --- |
| `RatingID` | INT | primary key |
| `MaintenanceID` | INT | foreign key to Maintenance |
| `CustomerID` | INT | foreign key to Customer |
| `Stars` | TINYINT | not null |
| `Comment` | VARCHAR(400) |  |
| `CreatedAt` | DATETIME | not null |

### InteractionLog

| Attribute | Type | Role |
| --- | --- | --- |
| `InteractionID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `EmployeeID` | INT | foreign key to Employee |
| `Kind` | VARCHAR(40) | not null |
| `Note` | VARCHAR(400) | not null |
| `CreatedAt` | DATETIME | not null |

### BranchDetail

| Attribute | Type | Role |
| --- | --- | --- |
| `BranchID` | INT | primary key |
| `Slug` | VARCHAR(60) | unique, not null |
| `Tagline` | VARCHAR(200) | not null |
| `OpensAt` | VARCHAR(5) | not null |
| `ClosesAt` | VARCHAR(5) | not null |
| `FridayOpensAt` | VARCHAR(5) | not null |
| `Latitude` | DECIMAL(9,6) |  |
| `Longitude` | DECIMAL(9,6) |  |
| `MapUrl` | VARCHAR(300) | not null |
| `AccentColor` | VARCHAR(9) | not null |
| `IsPublic` | TINYINT(1) | not null |

### CarVideo

| Attribute | Type | Role |
| --- | --- | --- |
| `VideoID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `Title` | VARCHAR(160) | not null |
| `Url` | VARCHAR(400) | not null |
| `AddedAt` | DATETIME | not null |

### StockAlert

| Attribute | Type | Role |
| --- | --- | --- |
| `AlertID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `Name` | VARCHAR(120) | not null |
| `Phone` | VARCHAR(30) | not null |
| `Brand` | VARCHAR(60) |  |
| `Model` | VARCHAR(80) |  |
| `BodyType` | VARCHAR(30) |  |
| `BranchID` | INT | foreign key to Branch |
| `CreatedAt` | DATETIME | not null |
| `Status` | ENUM('Waiting','Notified','Closed') | not null |

### PriceAlert

| Attribute | Type | Role |
| --- | --- | --- |
| `PriceAlertID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `CarID` | INT | foreign key to Car |
| `Phone` | VARCHAR(30) | not null |
| `TargetPrice` | DECIMAL(12,2) |  |
| `CreatedAt` | DATETIME | not null |
| `Status` | ENUM('Watching','Notified','Cancelled') | not null |
| `NotifiedAt` | DATETIME |  |

### ImportRequest

| Attribute | Type | Role |
| --- | --- | --- |
| `ImportRequestID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `Name` | VARCHAR(120) | not null |
| `Phone` | VARCHAR(30) | not null |
| `Brand` | VARCHAR(60) | not null |
| `Model` | VARCHAR(80) | not null |
| `ModelYear` | INT |  |
| `Budget` | DECIMAL(12,2) |  |
| `Notes` | VARCHAR(600) |  |
| `Status` | ENUM('New','Quoted','Ordered','Closed') | not null |
| `CreatedAt` | DATETIME | not null |

### TradeIn

| Attribute | Type | Role |
| --- | --- | --- |
| `TradeInID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `Name` | VARCHAR(120) | not null |
| `Phone` | VARCHAR(30) | not null |
| `Brand` | VARCHAR(60) | not null |
| `Model` | VARCHAR(80) | not null |
| `ModelYear` | INT | not null |
| `Mileage` | INT | not null |
| `OfferLow` | DECIMAL(12,2) | not null |
| `OfferHigh` | DECIMAL(12,2) | not null |
| `Status` | ENUM('Estimated','Inspected','Accepted','Declined') | not null |
| `CreatedAt` | DATETIME | not null |

### FinanceApplication

| Attribute | Type | Role |
| --- | --- | --- |
| `FinanceID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `CarID` | INT | foreign key to Car |
| `Name` | VARCHAR(120) | not null |
| `Phone` | VARCHAR(30) | not null |
| `DownPayment` | DECIMAL(12,2) | not null |
| `Months` | INT | not null |
| `MonthlyIncome` | DECIMAL(12,2) | not null |
| `Employer` | VARCHAR(160) |  |
| `Status` | ENUM('Submitted','In review','Approved','Declined') | not null |
| `CreatedAt` | DATETIME | not null |

### Payment

| Attribute | Type | Role |
| --- | --- | --- |
| `PaymentID` | INT | primary key |
| `PurchaseRequestID` | INT | foreign key to PurchaseRequest |
| `SaleID` | INT | foreign key to Sale |
| `CustomerID` | INT | foreign key to Customer |
| `Method` | ENUM('InstaPay','Vodafone Cash','Etisalat Cash','Orange Cash','Bank Transfer') | not null |
| `Amount` | DECIMAL(12,2) | not null |
| `Reference` | VARCHAR(80) |  |
| `ReceiptPath` | VARCHAR(300) |  |
| `Status` | ENUM('Awaiting review','Confirmed','Rejected') | not null |
| `CreatedAt` | DATETIME | not null |
| `ReviewedBy` | INT |  |
| `ReviewedAt` | DATETIME |  |
| `Note` | VARCHAR(400) |  |

### Signature

| Attribute | Type | Role |
| --- | --- | --- |
| `SignatureID` | INT | primary key |
| `SaleID` | INT | foreign key to Sale |
| `SignerName` | VARCHAR(120) | not null |
| `SignerRole` | VARCHAR(30) | not null |
| `ImagePath` | VARCHAR(300) | not null |
| `Hash` | CHAR(64) | not null |
| `SignedAt` | DATETIME | not null |
| `Ip` | VARCHAR(60) |  |
| `Provider` | VARCHAR(40) | not null |

### ChatThread

| Attribute | Type | Role |
| --- | --- | --- |
| `ThreadID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `GuestKey` | VARCHAR(60) |  |
| `Name` | VARCHAR(120) |  |
| `Phone` | VARCHAR(30) |  |
| `Status` | ENUM('Bot','Waiting for staff','Answered','Closed') | not null |
| `CreatedAt` | DATETIME | not null |
| `UpdatedAt` | DATETIME | not null |

### ChatMessage

| Attribute | Type | Role |
| --- | --- | --- |
| `ChatMessageID` | INT | primary key |
| `ThreadID` | INT | foreign key to ChatThread |
| `Author` | ENUM('Customer','Bot','Staff') | not null |
| `Body` | VARCHAR(1000) | not null |
| `CreatedAt` | DATETIME | not null |

### Outbox

| Attribute | Type | Role |
| --- | --- | --- |
| `OutboxID` | INT | primary key |
| `Channel` | VARCHAR(30) | not null |
| `ToPhone` | VARCHAR(30) | not null |
| `Template` | VARCHAR(60) | not null |
| `Body` | VARCHAR(1000) | not null |
| `RelatedType` | VARCHAR(30) |  |
| `RelatedID` | INT |  |
| `Status` | ENUM('Queued','Sent','Not connected','Failed') | not null |
| `CreatedAt` | DATETIME | not null |
| `SentAt` | DATETIME |  |
| `Note` | VARCHAR(300) |  |

### Setting

| Attribute | Type | Role |
| --- | --- | --- |
| `UpdatedAt` | DATETIME | not null |

### Notification

| Attribute | Type | Role |
| --- | --- | --- |
| `NotificationID` | INT | primary key |
| `Kind` | VARCHAR(40) | not null |
| `Title` | VARCHAR(160) | not null |
| `Body` | VARCHAR(600) | not null |
| `Link` | VARCHAR(200) |  |
| `CreatedAt` | DATETIME | not null |
| `ReadAt` | DATETIME |  |

### CarIntake

| Attribute | Type | Role |
| --- | --- | --- |
| `CarID` | INT | primary key |
| `ArrivedAt` | DATETIME | not null |
| `Cost` | DECIMAL(12,2) | not null |

### CarView

| Attribute | Type | Role |
| --- | --- | --- |
| `ViewID` | INT | primary key |
| `CarID` | INT | foreign key to Car |
| `Brand` | VARCHAR(60) |  |
| `Model` | VARCHAR(80) |  |
| `ViewedAt` | DATETIME | not null |

### SavedSearch

| Attribute | Type | Role |
| --- | --- | --- |
| `SearchID` | INT | primary key |
| `CustomerID` | INT | foreign key to Customer |
| `Label` | VARCHAR(160) | not null |
| `Brand` | VARCHAR(60) |  |
| `Model` | VARCHAR(80) |  |
| `BodyType` | VARCHAR(30) |  |
| `MaxPrice` | DECIMAL(12,2) |  |
| `CreatedAt` | DATETIME | not null |
| `Status` | VARCHAR(12) | not null |
| `ShareToken` | VARCHAR(32) |  |

### SavedSearchHit

| Attribute | Type | Role |
| --- | --- | --- |
| `HitID` | INT | primary key |
| `SearchID` | INT | foreign key to SavedSearch |
| `CarID` | INT | foreign key to Car |
| `OldPrice` | DECIMAL(12,2) | not null |
| `NewPrice` | DECIMAL(12,2) | not null |
| `CreatedAt` | DATETIME | not null |
| `SeenAt` | DATETIME |  |

### How the supporting tables attach

| Parent | Child | Cardinality | Foreign key |
| --- | --- | --- | --- |
| Sale | SaleTradeIn | one to many | `SaleTradeIn.SaleID` |
| Car | DiscountApproval | one to many | `DiscountApproval.CarID` |
| Customer | DiscountApproval | one to many | `DiscountApproval.CustomerID` |
| Employee | DiscountApproval | one to many | `DiscountApproval.EmployeeID` |
| Branch | ShiftHandover | one to many | `ShiftHandover.BranchID` |
| Employee | ShiftHandover | one to many | `ShiftHandover.AddedBy` |
| Employee | ShiftHandover | one to many | `ShiftHandover.DoneBy` |
| Branch | ShiftNote | one to many | `ShiftNote.BranchID` |
| Employee | ShiftNote | one to many | `ShiftNote.AuthorID` |
| Employee | ShiftDuty | one to many | `ShiftDuty.StaffID` |
| Branch | ShiftDuty | one to many | `ShiftDuty.BranchID` |
| Car | CarTransfer | one to many | `CarTransfer.CarID` |
| Branch | CarTransfer | one to many | `CarTransfer.FromBranchID` |
| Branch | CarTransfer | one to many | `CarTransfer.ToBranchID` |
| Employee | CarTransfer | one to many | `CarTransfer.ByStaffID` |
| Employee | CarTransfer | one to many | `CarTransfer.ReceivedBy` |
| Employee | CarTransfer | one to many | `CarTransfer.CancelledBy` |
| Branch | StockCount | one to many | `StockCount.BranchID` |
| Employee | StockCount | one to many | `StockCount.CountedBy` |
| StockCount | StockCountLine | one to many | `StockCountLine.CountID` |
| Car | StockCountLine | one to many | `StockCountLine.CarID` |
| Employee | ExportLog | one to many | `ExportLog.StaffID` |
| TestDrive | TestDriveNote | one to many | `TestDriveNote.TestDriveID` |
| Employee | TestDriveNote | one to many | `TestDriveNote.EmployeeID` |
| Maintenance | JobPart | one to many | `JobPart.MaintenanceID` |
| Maintenance | JobAdjustment | one to many | `JobAdjustment.MaintenanceID` |
| Branch | ServiceBay | one to many | `ServiceBay.BranchID` |
| Maintenance | JobPhoto | one to many | `JobPhoto.MaintenanceID` |
| Branch | Technician | one to many | `Technician.BranchID` |
| Branch | Part | one to many | `Part.BranchID` |
| Maintenance | JobReopen | one to many | `JobReopen.MaintenanceID` |
| Employee | StaffAccount | one to many | `StaffAccount.EmployeeID` |
| Car | PurchaseRequest | one to many | `PurchaseRequest.CarID` |
| Customer | PurchaseRequest | one to many | `PurchaseRequest.CustomerID` |
| Employee | PurchaseRequest | one to many | `PurchaseRequest.EmployeeID` |
| Sale | PurchaseRequest | one to many | `PurchaseRequest.SaleID` |
| Maintenance | ServiceStatus | one to many | `ServiceStatus.MaintenanceID` |
| Branch | BranchTaxInfo | one to many | `BranchTaxInfo.BranchID` |
| Car | CarPhoto | one to many | `CarPhoto.CarID` |
| Car | CarSpec | one to many | `CarSpec.CarID` |
| Supplier | PurchaseOrder | one to many | `PurchaseOrder.SupplierID` |
| Branch | PurchaseOrder | one to many | `PurchaseOrder.BranchID` |
| Employee | PurchaseOrder | one to many | `PurchaseOrder.CreatedBy` |
| PurchaseOrder | PurchaseOrderItem | one to many | `PurchaseOrderItem.PurchaseOrderID` |
| Car | CarPriceHistory | one to many | `CarPriceHistory.CarID` |
| Employee | CarPriceHistory | one to many | `CarPriceHistory.ChangedBy` |
| Car | CarCompliance | one to many | `CarCompliance.CarID` |
| Car | SaleCancellation | one to many | `SaleCancellation.CarID` |
| Customer | Favourite | one to many | `Favourite.CustomerID` |
| Car | Favourite | one to many | `Favourite.CarID` |
| Maintenance | ServiceRating | one to many | `ServiceRating.MaintenanceID` |
| Customer | ServiceRating | one to many | `ServiceRating.CustomerID` |
| Customer | InteractionLog | one to many | `InteractionLog.CustomerID` |
| Employee | InteractionLog | one to many | `InteractionLog.EmployeeID` |
| Branch | BranchDetail | one to many | `BranchDetail.BranchID` |
| Car | CarVideo | one to many | `CarVideo.CarID` |
| Customer | StockAlert | one to many | `StockAlert.CustomerID` |
| Branch | StockAlert | one to many | `StockAlert.BranchID` |
| Customer | PriceAlert | one to many | `PriceAlert.CustomerID` |
| Car | PriceAlert | one to many | `PriceAlert.CarID` |
| Customer | ImportRequest | one to many | `ImportRequest.CustomerID` |
| Customer | TradeIn | one to many | `TradeIn.CustomerID` |
| Customer | FinanceApplication | one to many | `FinanceApplication.CustomerID` |
| Car | FinanceApplication | one to many | `FinanceApplication.CarID` |
| Customer | Payment | one to many | `Payment.CustomerID` |
| PurchaseRequest | Payment | one to many | `Payment.PurchaseRequestID` |
| Sale | Payment | one to many | `Payment.SaleID` |
| Sale | Signature | one to many | `Signature.SaleID` |
| Customer | ChatThread | one to many | `ChatThread.CustomerID` |
| ChatThread | ChatMessage | one to many | `ChatMessage.ThreadID` |
| Car | CarIntake | one to many | `CarIntake.CarID` |
| Car | CarView | one to many | `CarView.CarID` |
| Customer | SavedSearch | one to many | `SavedSearch.CustomerID` |
| SavedSearch | SavedSearchHit | one to many | `SavedSearchHit.SearchID` |
| Car | SavedSearchHit | one to many | `SavedSearchHit.CarID` |

## 4. Rules the schema enforces

* **One sale per car.** A car with a sale is `Sold`, and every screen refuses to sell or
  book it again (the API answers 409). The diagram's `Sale` table carries no unique
  constraint, so this rule lives in the workflow rather than in the table; the tests
  cover it.
* **Payment methods and statuses are closed lists.** `ENUM` in MySQL and `CHECK`
  constraints in SQLite reject any value outside the list.
* **A purchase request is not a sale.** `PurchaseRequest` becomes a `Sale` only when a
  sales employee confirms it; `PurchaseRequest.SaleID` then points at the sale it
  became.
* **The car's status is derived, never typed.** It is recomputed from sales, requests,
  test drives and service jobs after every change (`src/cars.js`), so it cannot
  disagree with the records.
* **Money is `DECIMAL(12,2)`.** Never a float, so totals do not drift.
* **Deletes are guarded.** A branch with cars, or a car with a sale, cannot be deleted;
  the foreign keys refuse it and the route reports the reason in the interface.

## 5. Normalisation

Every table is in third normal form: each attribute depends on the key, the whole key
and nothing but the key. Two deliberate exceptions, both documented above:

* `Sale.Amount` repeats the car's price at the moment of sale. It is not redundant:
  the price of the car can change later, and the contract must keep the number that
  was agreed.
* `PurchaseRequest.Amount` does the same for a request that has not been confirmed yet.

## 6. Indexes

Primary keys are indexed by the engine. Foreign keys are indexed explicitly
(`idx_*` in `db/schema.sql`) because every list screen filters on them: cars by
branch, sales by customer, maintenance by car, and so on.
