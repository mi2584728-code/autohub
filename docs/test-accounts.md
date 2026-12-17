# Test accounts, one per role

Every role has a login of its own, and each one lands on a page with something
on it: the point of a demo account is to show the role working, not an empty
list. The seeded demo data is written by `src/seed.js`; `npm run seed` or a
fresh deploy rebuilds it.

| Role | Email | Password | What it is for | Start at |
| --- | --- | --- | --- | --- |
| Admin | `admin@autohub.eg` | `Admin@123` | Every branch, every number, the staff accounts and the activity log. | `/staff` |
| Manager | `manager@autohub.eg` | `Manager@123` | Reads the reports and the money, and edits the cars and their photos in their own branch. Every other write is refused by the server. | `/staff/reports` |
| Sales employee | `karim@autohub.eg` | `Sales@123` | One branch: its cars, test drives, sales and count sheet. | `/staff/cars` |
| Read-only tour | `demo@autohub.eg` | `Demo@123` | Every page open, every write refused. For showing the console to somebody. | `/staff` |
| Customer | `customer@autohub.eg` | `Customer@123` | The customer side: cars bought, open test drives, a request in progress, alerts and a chat. | `/account` |

The other salespeople (`salma@`, `youssef@`, `omar@`, `nada@`, `hany@`, same
`Sales@123`) each work a different branch, so a branch-scoped screen can be
seen from more than one side.

## What each login carries in the demo data

- **Customer** (`customer@autohub.eg`, CustomerID 1): two cars bought, two open
  test drives, one purchase request, a stock alert, a price alert, a saved
  search, a trade-in estimate, a finance application and a chat the bot
  answered. Nothing on `/account` is an empty state.
- **Sales employee**: sales, invoices, test drives and workshop jobs at their
  branch; a count sheet for that branch.
- **Manager**: the same books to read, and the cars of their own branch to edit - price, photos, description. Every other write is refused, so the reports stay a place a manager reads.
- **Admin**: the whole shop, including the role matrix and the training notes.

## Checking it still holds

`tests/test-accounts.test.mjs` signs in as each account and fails if the page
its training note points at is empty, so a seed change that empties a demo
screen is caught before a deploy.
