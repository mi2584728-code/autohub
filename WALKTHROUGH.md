# Auto Hub — what is built, and what is not

Notes on the implementation, written for the team and for whoever reviews the project.

## 1. The document, point by point

| Document requirement | Where it lives |
| --- | --- |
| Browse available cars with filters (brand, model, year, price, branch) | `/cars` — filter sidebar, sorting, pagination |
| Full car details | `/cars/:id` — specs, branch, stock number, status |
| Book a test drive online | Car page → *Request test drive*; staff confirm it in `/staff/test-drives` |
| Purchase a car, generate a sales contract and invoice | Car page → *Request to buy*; staff confirm in `/staff/sales`; documents at `/account/sales/:id/contract` and `/invoice` |
| Book maintenance, keep a service history per car | Car page → *Book a service*; history at `/cars/:id/history` |
| Inventory management across branches | `/staff/inventory` — stock per branch, stock value, transfer a car between branches |
| Management reports (sales, inventory, employee performance, maintenance costs) | `/staff/reports` |
| Automatic car status (Available, Reserved, Sold, In Maintenance) | `src/cars.js` — status is derived from the records after every change |
| Admin role: full control over users, branches, cars, sales, reports | `/admin/users`, `/admin/branches`, `/admin/activity`, plus everything staff can do |
| Sales employee: cars, test drives, sales and invoices for their branch | Staff area, scoped to the employee's `BranchID` |
| Customer: browse, book, view own purchases and history | `/account` |
| Password hashing, RBAC, input validation, activity logs | `src/auth.js`, `src/validate.js`, `ActivityLog` |
| Three-tier architecture | Presentation: `public/` + `src/ui.js`; application: `src/routes/*` + modules; data: `db/` + `src/db.js` |
| Car photos: upload from the staff area, gallery on the car page (approved extra) | `CarPhoto` table, `src/photos.js`, the Photos panel of the car form |
| Arabic interface with an English toggle (approved extra) | `src/i18n.js`, the switch in the header, `dir="rtl"` on the page |
| Charts dashboard: sales per branch, top models, maintenance cost (approved extra) | `src/charts.js`, the three chart cards on `/staff` |
| Dark mode (approved extra) | `[data-theme="dark"]` in `public/styles.css`, the switch in the header |
| PDF export of the invoice and contract (approved extra) | `src/pdf.js`, the Download PDF button on both documents |
| Instalment calculator on the car page (approved extra) | the calculator card on the car page, `public/app.js` |
| Egyptian-format tax invoice (approved extra) | `taxInvoice` / `taxInvoicePdf` in `src/documents.js`, `BranchTaxInfo` table |
| Printable per-car maintenance history (approved extra) | the service history page and `historyPdf` |
| QR code per car (approved extra) | the QR card on the car page and `GET /cars/:id/qr.svg`, `src/qr.js` |
| Suppliers and purchase orders (approved extra) | `/staff/suppliers`, `/staff/purchase-orders`, `src/routes/operations.js` |
| Excel import and export (approved extra) | the card on `/staff/inventory`, `inventoryExport` / `inventoryImport` |
| Backup button (approved extra) | `/admin/backups`, `src/backup.js` |
| Scheduled backups (approved extra) | `startScheduler` in `src/backup.js`, started from `server.js` |
| Price change history (approved extra) | `/staff/cars/:id/price-history`, written in `carUpdate` |
| Insurance and licence tracking (approved extra) | `/staff/compliance`, `CarCompliance` table |
| Cancellation reasons (approved extra) | `/staff/cancellations`, `SaleCancellation` table |
| Save a car, compare up to three side by side (approved extra) | the save button on the car page, `/account/favourites`, `/compare-cars` |
| Rate a completed service (approved extra) | the rating card on the service history page, `ServiceRating` table |
| Customer file with interaction notes (approved extra) | `/staff/customers`, `/staff/customers/:id`, `InteractionLog` table |
| Message templates for the team (approved extra) | `/staff/templates` — five ready messages filled in with the next booking and the latest sale |
| One calendar for test drives and deliveries (approved extra) | `/staff/calendar` |
| Free-text search and nearest-branch sort (approved extra) | the search box and the "Nearest to branch" filter on `/cars` |
| Dashboard warnings and commission (approved extra) | the "Needs attention" and "Your month" cards on `/staff` |
| Test-drive-to-sale conversion and top customer (approved extra) | the "How leads convert" card on `/staff/reports` |
| Branch comparison month by month (approved extra) | the "Branches, month by month" table on `/staff/reports` |
| Employee accounts, roles and role changes (approved extra) | `/admin/users` — add, edit role, reset password, delete |
| REST API and Postman collection (approved extra) | `src/routes/api.js`, `/staff/api`, `docs/api.md`, `postman/AutoHub.postman_collection.json` |
| ER diagram (approved extra) | `docs/er-diagram.svg` (the seven entities), `docs/er-supporting.svg`, `docs/schema-notes.md`, and the same diagrams at `/staff/schema` |
| Docker one-command run (approved extra) | `Dockerfile`, `docker-compose.yml`, `.dockerignore` |
| Automated tests (approved extra) | `tests/` — 20 tests over the status rules, the guards, the API, the documents and the backups; `npm test` |
| PWA so it installs on a phone (approved extra) | `public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`, the offline page at `/offline` |

## 2. Decisions worth knowing

**The seven tables are exactly as drawn.** The diagram gives `Customer` a password but
no login for staff, no place to keep a purchase that has not been confirmed yet, and no
state for a service job. Instead of adding columns to the document's entities, supporting
tables were added (`StaffAccount`, `PurchaseRequest`, `ServiceStatus`, `ActivityLog`,
`CarPhoto`, `BranchTaxInfo`, `Supplier`, `PurchaseOrder`, `PurchaseOrderItem`,
`CarPriceHistory`, `CarCompliance`, `SaleCancellation`, `Favourite`, `ServiceRating`,
`InteractionLog`). The seven entities therefore match the diagram column for column, and
the extra behaviour is visible as extra tables rather than as altered ones.

**A sale only exists once it is a sale.** The customer's "buy" action creates a
`PurchaseRequest`; when a sales employee confirms it, the app inserts the `Sale` row and
links the request to it. That keeps `Sale` exactly as the diagram defines it and gives
`Reserved` a real meaning.

**Status is derived, not edited.** No screen writes `Car.Status` directly. Every action
calls `refreshCarStatus()`, which recomputes it from sales, requests, test drives and
service jobs. This is why a car cannot get stuck in the wrong state.

**No external images.** Each car's artwork is generated as an SVG from its brand, so the
project has no image licensing, no broken links and no uploads to manage. The colour is
taken from a small brand palette in `src/art.js`. Since photos were added, the artwork is
the fallback for a car that has no photo yet.

**Two schemas, one app.** `db/schema.sql` is the MySQL version for the submission. The
running demo uses SQLite with the identical tables (`db/schema.sqlite.sql`) so the app
opens with no database server. All SQL is plain, portable SQL — no SQLite-only syntax.

**The Arabic interface is a translation pass, not a rewrite.** Instead of a
translation call in every template, the finished page is translated in one pass. That
keeps one dictionary in one file, but it means a string without an entry stays in
English. The dictionary covers the whole interface; names, models and addresses stay
as entered.

## 3. Not implemented

* **Native mobile app.** The document says "web and mobile application". The web app is
  fully responsive and was checked at 390 px, but there is no separate iOS/Android build.
* **HTTPS.** Encryption in transit is a server/deployment setting, not application code.
  The app is meant to run behind a TLS-terminating reverse proxy.
* **A separate mobile app.** The PWA installs on a phone and works offline, but it is
  the same web app; there is no separate iOS/Android build.
* **Docker was not executed here.** The `Dockerfile` and `docker-compose.yml` are
  written and reviewed, but this machine has no Docker daemon, so the image build
  itself is unverified. The app has no dependencies, so the build has nothing to
  compile.
* **Email/SMS notifications.** Nothing in the document asks for them, so nothing is sent;
  every confirmation is shown in the app itself.

## 4. Known limits of the demo

* Sessions are kept in memory: restarting the server logs everyone out.
* The SQLite file is fine for a demo and a few dozen users, not for a real showroom
  network. The MySQL schema is the path to a production deployment.
* There is no pagination on the staff tables (the dataset is small); the customer car list
  is paginated.
* API tokens live in memory, like the browser sessions, so restarting the server
  invalidates them.

## 5. Where to look first in the code

1. `src/cars.js` — the status rules, about 40 lines, the heart of the business logic.
2. `src/routes/staff.js` → `requestStatus()` — how a purchase request becomes a sale.
3. `src/auth.js` — hashing, sessions and the role guards.
4. `src/routes/public.js` → `carDetail()` — the customer-side actions.


## What round 2 added

The catalogue is now the whole showroom: 686 models across 89 brands, from a
Dacia Sandero to a Rolls-Royce Cullinan, and 2,999 physical cars spread over the
five branches. Every car carries full specifications (body, fuel, gearbox,
seats, engine, power, origin) and six rendered studio views: front, side, rear,
interior, engine and chassis. Staff can upload real photographs for a car and
they replace the renders on its gallery.

What a customer can do without phoning:

| Feature | Where it lives |
| --- | --- |
| Instalment calculator, QR code, six-view gallery, video | the car page |
| WhatsApp message pre-filled with the car and price | the car page |
| Compare two or three cars side by side | /compare-cars |
| Notify me when the model arrives | /notify-me |
| Price-drop watch on a car | the car page, and My requests |
| Import request for a model we do not stock | /import-request |
| Trade-in valuation with a price range | /trade-in |
| Service and parts booking | the account area |
| Finance application to the showroom's finance desk | /finance |
| Deposit by InstaPay or mobile wallet, with a receipt upload | the car page, staff confirm in the console |
| Branch pages with hours, map link and their own stock | /branches and /b/<branch> |
| Chat assistant in Arabic and English, with handoff to a person | /chat and the staff chat inbox |
| A page per model with Arabic and English meta, plus a sitemap | /models/<brand>/<model>, /sitemap.xml |

What the staff and the owner get: a requests desk for every customer request,
the chat inbox, deposit checking, a message outbox that shows the real delivery
state of every WhatsApp message, Excel and printable (Arabic-correct PDF via the
browser) exports of seven reports, an owner dashboard with profit per car, dead
stock, turnover and low-stock warnings, and a settings page for the values the
owner should not need code to change.

Two things are deliberately not built: a certified electronic signature (the
contract is printed and signed in person) and a published native app (the site
installs to a phone home screen and the JSON API is documented, which is the
honest half of that job). WhatsApp Business messages are written to the outbox
and marked "Not connected" until a Meta business account exists; the connections
page lists exactly what each integration needs.
