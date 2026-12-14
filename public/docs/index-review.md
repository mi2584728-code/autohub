# Index review: the reports page

What the reports page asks the database for, what the query plan says about it,
and what was changed. Measured with `EXPLAIN QUERY PLAN` on a seeded demo
database and on the same database after adding 20,000 sales, using Node's own
SQLite driver.

## How it was measured

The report queries were captured as the app really prepares them, then each one
was run through `EXPLAIN QUERY PLAN` on a freshly seeded database. A bare
`SCAN <table>` on a table that grows with trading is the thing to look for; a
`SCAN ... USING INDEX` is a walk in a useful order, which is what the sorted
reports want.

## What the plans said

| Report | Plan before | Verdict |
| --- | --- | --- |
| Sales | `SCAN s` on Sale, `USE TEMP B-TREE FOR ORDER BY` | The whole table read and sorted in memory to answer `ORDER BY SaleDate DESC` |
| Profit per car | `SCAN s` on Sale, `USE TEMP B-TREE FOR ORDER BY` | Same sort, same reason |
| Test drives | `SCAN t` on TestDrive, `USE TEMP B-TREE FOR ORDER BY` | Same |
| Inventory | `SCAN c USING INDEX idx_car_branch` | Already a useful walk; the order is by days in stock, so a sort is unavoidable |
| Dead stock | `SEARCH c USING INDEX idx_car_status` | Already filtered by status; nothing to add |
| Turnover | `SCAN b` (five branches), `SEARCH s USING AUTOMATIC PARTIAL COVERING INDEX` | Branches are a handful of rows; SQLite builds its own partial index for the subquery |
| Customer requests | `SCAN` on StockAlert, PriceRequest, ImportRequest, TradeIn, FinanceApplication | All small working tables, tens of rows; an index would be dead weight |

## What changed

Two indexes, in `db/migrations/002-report-indexes.sql` and in both schema files:

* `idx_sale_date` on `Sale (SaleDate)`
* `idx_testdrive_date` on `TestDrive (DriveDate)`

With them the plans become `SCAN s USING INDEX idx_sale_date` and the temporary
b-tree disappears: the rows arrive in the order the page prints them.

## What the numbers say

| Scale | Without the index | With the index |
| --- | --- | --- |
| 11 sales (the demo) | 0.014 ms | 0.077 ms |
| 20,011 sales | 44.8 ms | 40.8 ms |

Being straight about this: on the demo data the index is slower, because eleven
rows are cheaper to read and sort than to walk an index for, and both numbers
are far below anything a person can notice. At twenty thousand sales it wins by
about nine percent. Most of that 40ms is turning rows into objects, not finding
them, which is why the win is smaller than the plan change suggests.

The index stays because the demo data is the small case: a showroom that trades
for a few years has the large one, and the cost of the index at small scale is
measured in microseconds.

## What would change the answer

* If the reports ever filter by date range instead of listing everything, an
  index on `(SaleDate)` earns its keep far more clearly.
* If a report started sorting by something else, the index would have to follow
  the sort, or it would be dead weight.
* If the request tables grew into the thousands, they would need the same
  review; today they hold tens of rows.
