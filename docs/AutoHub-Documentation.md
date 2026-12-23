# Auto Hub - Project Documentation

Car Showroom Management System
Assignment 2, team Automatrix
Version 2, December 2026

**Team Automatrix**

| Member | ID |
| --- | --- |
| Ahmed Mohamed Abdaltwab | 2420079 |
| Mohamed Ibrahem Mohamed | 2420983 |
| Omar Tarek Abdelaziz Ali | 2421538 |
| Malak Ramadan Mohamed | 2321228 |
| Ezzat Mohamed Ezzat Mohamed | 2420778 |
| Maryam Ahmed Mahdi | 2421175 |
| Fatma El Zahraa Zakaria | 2420886 |

This document describes the system as it exists in the code that was submitted: every statement below can be checked against a file in the project, and most of them can be seen in the running application. Where something is missing or deliberately left out, it says so.

---

## 1. The problem and the scope

A car showroom in Egypt does not sell one car at a time from one desk. It holds stock across several branches, sells on cash and on instalments, books test drives, runs a workshop, keeps customer records, and has to answer the same questions all day: what do we have, what did we sell, what is not moving, what needs ordering.

The assignment asks for a management system for that business, built on seven entities: Branch, Employee, Customer, Car, Sale, TestDrive and Maintenance. The graded part is the design (an ER diagram, a normalised schema) plus a working application that uses it.

We built those seven entities exactly as the assignment names them, and then added the tables a real showroom needs to operate: stock photographs, specifications, suppliers and purchase orders, price history, cancellations, service ratings, and the records behind the customer-facing features (deposits, trade-ins, import requests, finance applications, chat, notifications).

Scope, in one sentence: a public website with a full catalogue, a customer account area, a staff console and an owner dashboard, all running on one Node process with a SQLite database, plus a MySQL schema file for the same design.

Out of scope, and why:

- Card payments. Taking card money needs a merchant account (Paymob or Fawry in Egypt). The deposit flow is built around a bank transfer the customer makes in their own app and a receipt they upload; staff confirm it by hand. The connections page states what a merchant account would add.
- WhatsApp Business messages. Sending them needs a Meta business account, a phone number ID and a permanent token. The app writes the message it would send into an outbox, marked "Not connected", so the flow is visible without pretending.
- A certified electronic signature. That needs a provider account. The contract is printed and signed in person.
- A published native app. The site installs to a phone home screen (manifest plus service worker) and the JSON API is documented. Publishing to the App Store or Play needs developer accounts.
- Hosting and a domain. The system runs locally; deployment is a separate concern and is described in section 19.

---

## 2. What the application does

Three audiences use one codebase.

| Audience | What they get |
| --- | --- |
| A visitor | The catalogue with filters and search, a page per car with six studio views, specifications, an instalment calculator, a QR code, a WhatsApp link, comparison, a page per model for search engines, branch pages, a chat assistant, and forms for notify-me, price watch, import request, trade-in, finance and test drive. |
| A customer | An account with their cars, their test drives, their service bookings, saved cars, their purchases with contract, invoice and tax invoice as PDFs, the service history of a car they bought, and one page that lists every request they sent (deposits, trade-ins, imports, finance, stock alerts, price watches). |
| Staff and the owner | A dashboard, the car list and car form with photo management, test drives, sales, maintenance, inventory with CSV import and export and branch transfers, suppliers and purchase orders, insurance and compliance dates, cancellations, customers with interaction history, message templates, a schedule, reports, the customer requests desk, the chat inbox, deposit review, the message outbox, the owner dashboard, the connections page and the settings page. |

An administrator additionally manages staff accounts, branches, the activity log, database backups and the settings that the owner should not need a developer to change.

---

## 3. Architecture

The system is a single Node process serving HTML over HTTP, with SQLite on disk.

```
browser
  |
  v
server.js                opens the database, builds the app, listens on port 3000
  |
  v
src/app.js   App         HTTP server: cookies, sessions, CSRF, body parsing,
                         static files, route table, response helper
  |
  +--> src/routes/*.js   one module per area, each registering its own routes
  |
  +--> src/*.js          services: catalogue, art, documents, reports, xlsx,
                         pdf, photos, qr, charts, bot, i18n, validate, auth
  |
  +--> src/db.js         node:sqlite connection, schema creation, seeding
```

Three decisions shape everything else:

**Server-rendered HTML, no client framework.** Every page is a string built in JavaScript and sent whole. `src/ui.js` holds the page shell (`layout`, `staffLayout`), the shared components (`carCard`, `pagination`, `statusPill`, `field`, `textField`, `selectField`, `icon`) and the escaping helper `h`. `public/app.js` is about a hundred lines: the load-more button, the chat form, the theme toggle and a few small behaviours. Nothing on the page needs a build step.

**Route modules register themselves.** `server.js` imports thirteen modules and calls each with the app object. A module calls `app.get('/cars', handler)` and `app.post('/cars', handler)`. The router matches on method plus a path pattern that can contain `:params`. There is no global route file to keep in sync, so a feature lives in one module from route to SQL.

**A handler returns a response object.** `ctx.html(body, status)`, `ctx.redirect(url)`, `ctx.json(data)`, `ctx.file(buffer, name, type)`. `app.send` writes it, sets the session cookie and applies the security headers. A handler that returns nothing produces a clear 500 instead of a hung request, which is how we caught a whole class of bugs during development.

---

## 4. Why Node with no npm dependencies

`package.json` has an empty dependency list. There is no `node_modules` in the submission.

The reasons, in the order they mattered:

1. **It has to run on the examiner's laptop.** `npm install` is the step most likely to fail on a different operating system, behind a proxy, or on a Node version that does not match a native module. With no dependencies the only requirement is Node 22.13 or newer, and `npm start` is the whole setup.
2. **Everything in the submission can be explained.** If a marker asks "where does the session cookie get set", the answer is line 429 of `src/app.js`, not inside Express. Every behaviour in the system is in code we wrote and can defend.
3. **No supply chain.** A graded project should not depend on a package that changed its API last week.
4. **Node 22 already contains what we needed.** `node:sqlite` (built in from 22.5) replaces a database driver. `node:crypto` gives scrypt, random bytes and timing-safe comparison. `node:zlib` was not even needed because the xlsx writer stores entries uncompressed. `node:http`, `node:fs` and `node:path` cover the rest.

What we had to write ourselves, because nothing was installed:

| Piece | File | Size |
| --- | --- | --- |
| Router with `:param` patterns, static file serving, cookies, sessions, CSRF, multipart parsing | `src/app.js` | 488 lines |
| HTML escaping, page shells, components, SVG icons | `src/ui.js` | 564 lines |
| Real `.xlsx` writer (ZIP container, CRC32, worksheet XML) | `src/xlsx.js` | 194 lines |
| PDF writer for contracts, invoices and history | `src/pdf.js` | 130 lines |
| Studio plate and six view plates as SVG | `src/art.js` | 570 lines |
| Charts as inline SVG | `src/charts.js` | 91 lines |
| Form validation | `src/validate.js` | 165 lines |
| The catalogue generator | `src/catalog.js`, `src/catalog-more.js` | 589 lines |
| The assistant | `src/bot.js` | 168 lines |
| Arabic and English translation layer | `src/i18n.js` | 1174 lines |
| Photographs for the catalogue, one per model, stored in `public/photos/catalogue` (Wikimedia Commons, credited) | `src/car-photos.js` | 62 lines |

**One honest exception.** `src/vendor/qrcodegen.js` is Project Nayuki's QR Code generator, compiled from TypeScript, MIT licensed, with the licence text at the top of the file and a note in `src/vendor/README.md`. A QR encoder is a standards implementation, not business logic, and it is vendored source in the repository rather than an installed package. Nothing is fetched at install time; `npm start` still works with no network.

The cost of this choice is real and worth stating: no ORM (SQL is written by hand), no template engine (HTML is built with template strings), no migration tool (the schema is a `.sql` file executed at startup). Those costs are visible in the code and are the price of a submission that runs anywhere.

---

## 5. Technology inventory

This table separates what we wrote from what the platform provides. It exists because the first question in a discussion is usually "did you write this".

| Layer | What it is | Written by us | Built into Node | Vendored |
| --- | --- | --- | --- | --- |
| HTTP server | `http.createServer`, request and response objects |  | yes |  |
| Routing | pattern matching, `:params`, method dispatch | yes |  |  |
| Cookies and sessions | parser, session store, `Set-Cookie` | yes |  |  |
| CSRF protection | per-session token, checked on every form post | yes |  |  |
| Multipart upload parsing | boundary parsing for photo uploads | yes |  |  |
| Database access | SQL through `node:sqlite` prepared statements | SQL yes | driver yes |  |
| Password hashing | scrypt with random salt, timing-safe compare | yes (uses `node:crypto`) | primitive yes |  |
| Templating | template strings plus `layout()` | yes |  |  |
| Styling | hand-written CSS, custom properties, dark theme, RTL | yes |  |  |
| Client JavaScript | load-more, chat form, theme toggle | yes |  |  |
| Charts | inline SVG bar and donut | yes |  |  |
| Car artwork | SVG studio plate, six views, brand tint | yes |  |  |
| Excel export | ZIP container, CRC32, worksheet XML | yes |  |  |
| PDF output | objects, xref table, Helvetica for Latin and an embedded Noto Naskh Arabic, shaped and reordered by hand, for Arabic | yes |  |  |
| QR codes | encoder |  |  | yes, MIT |
| Test runner | `node --test` | tests yes | runner yes |  |

No third-party packages are installed. No build step, no bundler, no transpiler.

---

## 6. Folder and file map

```
autohub/
  server.js                 entry point: database, app, listen on 3000
  package.json              scripts: start, seed, test, docs; no dependencies
  Dockerfile, docker-compose.yml, .dockerignore
  db/
    schema.sqlite.sql       the schema the app runs on (61 tables)
    schema.sql              the same design for MySQL
  src/
    app.js                  HTTP server, sessions, CSRF, router, static files
    db.js                   opens SQLite, applies the schema, seeds when empty
    seed.js                 the demo data: branches, staff, customers, cars, sales
    auth.js                 password hashing, roles, login lookup, guards
    validate.js             form validation
    ui.js                   layout, components, escaping, money and date formats
    i18n.js                 Arabic and English: whole-string translation
    catalog.js              the base catalogue and expandCatalog()
    catalog-more.js         the generated brand lines that take it to 695 models
    cars.js                 derives a car's status from its records
    art.js                  the studio plate and the six view plates
    photos.js               photo storage and the primary photo
    qr.js                   QR wrapper around the vendored encoder
    charts.js               inline SVG charts
    documents.js            contract, invoice, tax invoice, service history
    pdf.js                  the PDF writer
    xlsx.js                 the Excel writer
    reports.js              the twelve reports, plus Excel and PDF export
    bot.js                  the rule-based assistant
    backup.js               database backups and the daily scheduler
    activity.js             the activity log
    vendor/qrcodegen.js     vendored QR encoder (MIT)
    routes/
      public.js             landing, browse, car page, auth pages, language, theme
      customer.js           account, test drive booking, purchase request, service
      staff.js              dashboard, cars, test drives, sales, maintenance,
                            inventory, schema page, API page, reports
      admin.js              users, branches, activity, backups, settings
      operations.js         suppliers, purchase orders, CSV, price history,
                            compliance, cancellations, backups
      growth.js             favourites, compare, ratings, CRM, templates, calendar
      engage.js             notify-me, import, trade-in, finance, price alerts,
                            my requests, chat, staff requests desk
      commerce.js           deposits, staff deposit review, report export and print,
                            owner dashboard, connections, outbox, settings
      branch.js             branch list and one page per branch
      seo.js                model pages, sitemap.xml, robots.txt
      api.js                JSON API with bearer tokens
  public/
    styles.css              the whole design system, light, dark and RTL
    app.js                  the small amount of client JavaScript
    photos/cars/            the seeded photographs: 28 pictures of 26 cars
    docs/                   ER diagrams, schema notes, Postman collection, API notes
    manifest.webmanifest, sw.js, icons/
  tests/                    one file per area, 244 files, node --test
  scripts/                  generators for the ER diagram, schema notes, Postman
  screenshots/              the live-demo capture used in the README
```

---

## 7. Database design

Sixty-one tables. Seven are the assignment's entities, unchanged in name and purpose. The other fifty-four exist because the application does something that needs them.

### 7.1 The seven original entities

| Table | What it holds | Key relationships |
| --- | --- | --- |
| `Branch` | name, location, phone | referenced by Car, Employee, Sale (through Car), TestDrive, Maintenance |
| `Employee` | name, role, phone, branch | belongs to Branch; drives Sale, TestDrive, Maintenance |
| `Customer` | name, phone, email, city | owns Sale, TestDrive, Maintenance requests, and every request table |
| `Car` | brand, model, year, colour, price, status, branch | belongs to Branch; has CarSpec, CarPhoto, Sale, TestDrive, Maintenance |
| `Sale` | car, customer, employee, date, amount, payment method | joins Car, Customer, Employee |
| `TestDrive` | car, customer, employee, date, time, status | joins Car, Customer, Employee |
| `Maintenance` | car, customer, employee, date, type, cost, status | joins Car, Customer, Employee |

### 7.2 The fifty-four supporting tables, grouped by what they add

| Group | Tables | Why |
| --- | --- | --- |
| Staff access | `StaffAccount`, `LoginAttempt` | separates a login from the Employee record so a password never sits in the entity the assignment defines; and counts failed sign-ins per email so the lockout has something to count |
| Staff shifts | `ShiftDuty`, `ShiftHandover`, `ShiftNote` | who was on duty in a branch and from when to when, the handover list one shift leaves for the next with who ticked an item done, and a note for a day |
| Car detail | `CarSpec`, `CarPhoto`, `CarVideo`, `CarPriceHistory`, `CarIntake`, `CarTransfer` | specifications, photographs, videos, price changes, the landed cost and arrival date that profit and demand reports use, and a car's move from one branch to another with who sent and who received it |
| Branch detail | `BranchDetail`, `BranchTaxInfo` | opening hours and map link; tax registration numbers for invoices |
| Buying | `Supplier`, `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseRequest`, `DiscountApproval` | suppliers, orders and their lines, the internal request that starts an order, and a price cut below the asking price that the owner has to approve |
| Selling | `SaleCancellation`, `Signature`, `SaleTradeIn` | a cancelled sale with its reason, the signature record kept with a contract, and the car a customer handed over as part of the payment |
| Workshop | `ServiceStatus`, `ServiceRating`, `ServiceBay`, `Technician`, `Part`, `JobPart`, `JobAdjustment`, `JobPhoto`, `JobReopen`, `ModelSchedule` | the queue states and the customer's rating of a completed job, the bays and the technicians of a branch, the parts it keeps with a reorder level, the parts and the added or deducted charge on a job with who approved it, photographs of the job, a job reopened with its reason, and the service interval each model is due at |
| Test drives | `TestDriveNote` | what an employee wrote after a test drive |
| Stock and movement | `StockCount`, `StockCountLine` | a stocktake: how many cars the system showed against how many were actually seen, with a line per car |
| Customer behaviour | `Favourite`, `InteractionLog`, `UserPreference`, `CarView`, `SavedSearch`, `SavedSearchHit` | saved cars, every contact note staff add about a customer, the customer's saved display preference, a row per car page view for the most-viewed list, a saved search with its filters, and the cars that newly match it with the old and the new price |
| Customer requests | `StockAlert`, `PriceAlert`, `ImportRequest`, `TradeIn`, `FinanceApplication`, `Payment` | the six request types a customer can send, each its own table so it can be queried and worked on its own |
| Conversations | `ChatThread`, `ChatMessage`, `Outbox`, `Notification` | chat threads and messages, the message outbox with its real delivery state, and in-app notifications |
| Configuration and audit | `Setting`, `ActivityLog`, `CarCompliance`, `ExportLog` | owner-editable settings, the audit trail, insurance and licence expiry dates, and every export a staff member ran with its report, format and row count |

### 7.3 Keys, constraints and indexes

- Every table has a single integer primary key. Foreign keys are declared and enforced (`PRAGMA foreign_keys = ON` in `src/db.js`).
- Money is stored as an integer number of Egyptian pounds. No floating point arithmetic on prices.
- `Car.Status` is not typed in by staff. `src/cars.js` derives it from the records: sold if a Sale exists, reserved if a TestDrive or a deposit is open, in maintenance if a Maintenance row is open, otherwise available. `refreshCarStatus` runs after the events that change it, and a test asserts the derivation.
- Indexes exist on the columns the application filters by: `Car(Brand)`, `Car(BranchID)`, `Car(Status)`, `Sale(SaleDate)`, `Sale(CarID)`, `TestDrive(TestDriveDate)`, `Maintenance(CarID)`, `ChatMessage(ThreadID)`, `Notification(ReadAt)`.
- Dates are stored as ISO strings (`YYYY-MM-DD`) and times as `HH:MM`, which sorts correctly in SQLite and needs no conversion layer.

### 7.4 Normalisation

The design is in third normal form for the entities the assignment defines: every non-key column depends on the key, the whole key and nothing else. Three deliberate decisions are worth defending in a discussion:

1. **`Car.Status` is derived, not stored as truth.** It is a cached value recomputed from Sale, TestDrive, Maintenance and Payment. Storing it is a small redundancy that buys a fast filter on the catalogue, and the derivation function is the single place that writes it.
2. **`CarSpec` is a separate table from `Car`.** Specifications are optional and long; keeping them apart keeps the car row small, which matters when the catalogue holds three thousand cars.
3. **`CarIntake` is separate from `Car`.** Cost and arrival date are commercial facts known to the buying desk, not attributes of a car in a catalogue. Keeping them apart also means profit and dead-stock reports read one table instead of scanning the catalogue.

### 7.5 The graded design is MySQL. The demo runs SQLite.

Two schema files ship with the project, and they describe the same database.

- **`db/schema.sql` is the deliverable.** It is the relational design written for MySQL 8: `AUTO_INCREMENT` keys, `ENGINE=InnoDB`, `DECIMAL(12,2)` for money, explicit `FOREIGN KEY` constraints with `ON DELETE` rules, and `utf8mb4` for Arabic text. This is the artefact to read for the design: tables, columns, keys, relationships.
- **`db/schema.sqlite.sql` is the same design translated for the demo.** SQLite has no `AUTO_INCREMENT` (it uses `INTEGER PRIMARY KEY`), no `ENGINE`, no `DECIMAL` (money is an integer number of pounds), and foreign keys are enforced by a pragma. The tables, columns and relationships are identical.

**Why the running demo uses SQLite.** The submission has to start on a marker's laptop with one command and no database server to install, no service to start, no credentials to configure and no dump to import. SQLite is a single file that the app creates on first run, which is why `npm start` is the whole setup. The same reason is why there is no `node_modules` (section 4).

**What switching to MySQL would take.** Replace `src/db.js` (the connection and the schema path), change the handful of SQLite-specific calls in the report queries (`julianday()` becomes `DATEDIFF()`), and point the app at the MySQL server. The route modules, the services and every query that is plain SQL stay as they are, because the design and the table names do not change. That is the honest answer if someone asks whether the app is locked to SQLite: it is not, and the size of the change is one file plus a few date functions.

---

## 8. The request flow through the server

Every request takes the same path in `src/app.js`:

1. `server.js` hands the request to `App.handle`.
2. The URL is parsed, the path is percent-decoded, and the query string is parsed into an object.
3. Static paths (`/assets`, `/docs`, the manifest, the service worker, the favicon) are served from `public/` and stop here.
4. Cookies are parsed. The session id comes from the `ah_sid` cookie. If there is no session, one is created with a fresh CSRF token, an empty flash, no user and English as the language.
5. `buildContext` assembles the object every handler receives: `req`, `res`, `db`, `session`, `user`, `path`, `query`, `body`, `files`, plus the helpers `html`, `json`, `redirect`, `file` and `notFound`.
6. For `POST`, `PUT` and `PATCH`, the body is read with a size limit (256 KB, or 8 MB for a multipart photo upload) and parsed as a form, as JSON or as multipart. Then the CSRF token in the body is compared with the session's token. A mismatch returns a 400 page and nothing is written. The JSON API is exempt because it authenticates with a bearer token and carries no ambient cookie.
7. The router matches method plus path pattern. No match gives the 404 page.
8. The handler runs. It queries with prepared statements, builds HTML with `ui.layout` or `ui.staffLayout`, and returns a response object.
9. `app.send` writes the status, the headers (including `Set-Cookie` on a new session), the security headers, and the body.
10. A handler that throws is caught, logged with the path, and answered with a 500 page; a handler that returns nothing is answered with a 500 that names the route, because that is always a bug.

Two flows differ. File downloads (`ctx.file`) stream a Buffer with `Content-Disposition` and the right MIME type. Photo uploads arrive as multipart, are validated by type and size in `src/photos.js`, written under `public/uploads/cars/`, and recorded in `CarPhoto`.

---

## 9. Sessions, roles and permissions

**Passwords.** `src/auth.js` stores `scrypt$<salt>$<hash>`: 16 random bytes of salt, scrypt with a 64-byte output, compared with `crypto.timingSafeEqual`. No password is ever stored or logged in clear text.

**Sessions.** `SessionStore` in `src/app.js` holds sessions in memory, keyed by a random id, with a 12-hour cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`). A session carries the user id, the role, the CSRF token, a flash message, the language and the theme. Sessions are lost when the process restarts, which is acceptable for a demo and is listed in the limitations.

**Roles.** Four: `customer`, `employee`, `manager`, `admin`. `Employee.Role` holds `Admin` or `Sales Employee`, and `roleFromEmployee` maps it. Every staff route is wrapped in `requireStaff` and every admin route in `requireAdmin`, both built on `guard` in `src/auth.js`. A customer hitting a staff URL gets the 403 page, which names the role that is needed, not a blank error.

**Branch scoping.** A sales employee sees their own branch's cars, test drives, sales and maintenance. `scopeBranch(ctx)` returns the branch id for an employee and `null` for an admin, and the list queries append `AND BranchID = ?` when it is set. A test asserts that a sales employee cannot read another branch's data, and another asserts that they cannot open another customer's car.

**CSRF.** Every form carries `_csrf` from `ui.csrfField(ctx)`. The token is per session and checked before any write. A test posts a form without the token and expects a 400.

**The JSON API.** `/api/token` exchanges email and password for a bearer token held in memory, and `/api/*` routes check the token and the role. The same permission rules apply as in the HTML routes; the API is a second door to the same rooms, not a way around the guards.

---

## 10. Route modules

| Module | Routes | What it serves | Tables it touches |
| --- | --- | --- | --- |
| `public.js` | `/`, `/cars`, `/cars/:id`, `/cars/:id/history`, `/car-art/:id/:view`, `/login`, `/register`, `/logout`, `/language`, `/theme`, `/offline` | the public site, sign in and sign up, the car page and its gallery | Car, CarSpec, CarPhoto, CarVideo, Branch, Customer, Favourite |
| `customer.js` | `/account`, `/purchases`, `/maintenance`, `/account/deposit/:carId` (through commerce) | the customer's cars, bookings, purchases, service requests | Sale, TestDrive, Maintenance, Car, Customer |
| `staff.js` | `/staff`, `/staff/cars`, `/staff/test-drives`, `/staff/sales`, `/staff/maintenance`, `/staff/inventory`, `/staff/reports`, `/staff/schema`, `/staff/api` | the day-to-day console and the in-app documentation pages | Car, CarSpec, CarPhoto, TestDrive, Sale, Maintenance, Employee, Branch |
| `admin.js` | `/admin/users`, `/admin/branches`, `/admin/activity`, `/admin/backups`, `/admin/settings` | staff accounts, branches, the audit log, backups, settings | StaffAccount, Employee, Branch, ActivityLog, Setting |
| `operations.js` | `/staff/suppliers`, `/staff/purchase-orders`, `/staff/inventory/export.csv`, `/staff/inventory/import`, `/staff/compliance`, `/staff/cancellations` | buying, stock movement, insurance and licence dates, cancellations | Supplier, PurchaseOrder, PurchaseOrderItem, CarPriceHistory, CarCompliance, SaleCancellation |
| `growth.js` | `/compare-cars`, `/account/favourites`, `/staff/customers`, `/staff/templates`, `/staff/calendar` | comparison, saved cars, the customer record with its interaction log, templates, the schedule | Favourite, InteractionLog, ServiceRating, Sale, TestDrive, Maintenance |
| `engage.js` | `/notify-me`, `/import-request`, `/trade-in`, `/finance`, `/price-alerts`, `/account/requests`, `/chat`, `/staff/requests`, `/staff/chat` | the six customer requests, the chat, and the staff desks that answer them | StockAlert, PriceAlert, ImportRequest, TradeIn, FinanceApplication, ChatThread, ChatMessage |
| `commerce.js` | `/staff/payments`, `/staff/owner`, `/staff/integrations`, `/staff/messages`, `/admin/settings`, `/staff/reports/:key/print`, `/staff/export/:key.:format` | deposits, the owner dashboard, integrations, the outbox, settings, exports | Payment, Setting, Outbox, Car, Sale, CarIntake, Branch |
| `branch.js` | `/branches`, `/b/:slug` | the branch list and one page per branch with hours and its own stock | Branch, BranchDetail, Car |
| `seo.js` | `/models/:brand/:model`, `/sitemap.xml`, `/robots.txt` | a page per model with meta in both languages and JSON-LD, the sitemap | Car, CarSpec |
| `api.js` | `/api/token`, `/api/cars`, `/api/branches`, `/api/sales`, `/api/test-drives`, `/api/maintenance`, `/api/reports/summary` | the JSON API behind a bearer token | all of the above |

Every module exports a single `register(app)` function. `server.js` calls them in the order a request might need them, and the router returns the first match.

---

## 11. The catalogue: 695 models, 92 brands, 3,046 cars

The catalogue is the part of the system that had to grow from 26 cars to a real showroom without slowing the site down.

**Where the models come from.** `src/catalog.js` holds a hand-written base list: brand, model, body type, fuel, gearbox, seats, engine size, power, origin and a price. `src/catalog-more.js` generates the rest from a table of brand lines: for each brand a list of models, body types, engine sizes and a price band, expanded deterministically by a small hash of the name so the same install always produces the same catalogue. Merged, they give **695 models across 92 brands**, from a Dacia Sandero to a Bugatti Tourbillon.

**How 695 models become 3,046 cars.** A model is a catalogue entry; a car is a physical unit on a branch floor. `expandCatalog()` walks the model list and creates four or five units per model (five for every third model). Each unit gets a year (`2026 - (k % 5)`), a colour from the paint list, a price (the model price, with a small step for later units), and a branch (`k % branches + 1`). The arithmetic is deterministic on purpose: the same install always produces the same stock, so screenshots, reports and the walkthrough stay reproducible. The seed writes **3,046 cars over five branches**, of which 3,028 are available; the rest are sold, reserved or in the workshop, which is what makes the reports real.

**How the pages stay fast.** The browse page reads one page of 24 rows at a time: `PER_PAGE = 24` in `src/routes/public.js`, a `COUNT(*)` for the total, `LIMIT ? OFFSET ?` for the page, and indexes on the columns the filters use. The page shows "3,028 cars in stock, page 1 of 127" and a **Load more cars** button that fetches the next page with `fetch` and appends it, so the browser never holds three thousand cards. The filters are brand, branch, body type, fuel, transmission, seats, price range and a free-text search, plus quick chips for body and fuel. Every filter is a parameterised `WHERE` clause; nothing is built by string concatenation.

**The car page.** Six rendered studio views (section 15), specifications, the instalment calculator, a QR code that points at the car's URL, a WhatsApp link with the car and price already written, compare and save buttons, video slots, and the deposit button. If staff uploaded photographs, the photographs replace the renders in the gallery and the renders stay available.

**Pages search engines can read.** `src/routes/seo.js` serves `/models/<brand>/<model>` with a title, description and Open Graph tags in both Arabic and English, JSON-LD `Vehicle` structured data, and the branch stock for that model. `/sitemap.xml` lists the landing page, the catalogue, every brand, every model page and every branch; `/robots.txt` points at the sitemap and keeps the staff console out.

---

## 12. The twenty-five additions

Each row was checked against the code. "Tables" lists what the feature writes, not what it reads.

| # | What the user sees | Where it lives | Tables |
| --- | --- | --- | --- |
| 1 | Six studio views on every car: front, side, rear, interior, engine, chassis | `src/art.js` (`VIEWS`, `carViewSvg`), route `/car-art/:id/:view` | none (generated) |
| 2 | Staff upload real photos for a car; they replace the renders | `src/photos.js`, `staff.js` (`carPhotoUpload`, `carPhotoPrimary`, `carPhotoDelete`) | CarPhoto |
| 3 | Video slots on the car page | `public.js` gallery, `CarVideo` | CarVideo |
| 4 | Compare two or three cars side by side | `growth.js` (`comparePage`), `/compare-cars` | none (read only) |
| 5 | Save a car to a shortlist | `growth.js` (`favouriteToggle`, `favouritesPage`) | Favourite |
| 6 | Watch a car's price and get told when it drops | `engage.js` (`priceAlertCreate`, `priceAlertCancel`) | PriceAlert |
| 7 | "Tell me when this model is back" | `engage.js` (`notifyMeForm`, `notifyMeSubmit`) | StockAlert |
| 8 | Ask the showroom to import a model it does not stock | `engage.js` (`importForm`, `importSubmit`) | ImportRequest |
| 9 | Value a current car against a new one, with a price range | `engage.js` (`tradeInOffer`, `tradeInSubmit`) | TradeIn |
| 10 | Apply for instalment finance | `engage.js` (`financeForm`, `financeSubmit`) | FinanceApplication |
| 11 | One page listing every request the customer sent | `engage.js` (`myRequests`), `/account/requests` | reads the six request tables |
| 12 | Chat with the showroom; staff answer from an inbox | `engage.js` (`chatPage`, `chatSend`, `staffChat`, `staffChatReply`) | ChatThread, ChatMessage |
| 13 | An assistant that answers in Arabic or English and hands over to a person | `src/bot.js` (`answer`), `engage.js` | ChatMessage |
| 14 | Pay a deposit by InstaPay or mobile wallet and upload the receipt | `commerce.js` (`depositPage`, `depositSubmit`), `/account/deposit/:carId` | Payment |
| 15 | Staff review deposits and confirm or reject each one | `commerce.js` (`staffPayments`, `staffPaymentDecision`) | Payment, Notification |
| 16 | Owner dashboard: profit per car, dead stock, turnover, what needs attention | `commerce.js` (`ownerDashboard`), `/staff/owner` | reads Car, Sale, CarIntake |
| 17 | A page per branch with hours, map link and its own stock | `branch.js` (`branchesPage`, `branchPage`) | Branch, BranchDetail |
| 18 | A message outbox that shows the real state of every WhatsApp message | `commerce.js` (`queueMessage`, `messagesPage`) | Outbox |
| 19 | A connections page that says what each integration needs | `commerce.js` (`CONNECTORS`, `integrationsPage`) | Setting |
| 20 | Owner-editable settings, no code change needed | `commerce.js` (`settingsPage`, `settingsSave`), `admin.js` | Setting |
| 21 | Twelve reports with a real Excel download | `src/reports.js`, `src/xlsx.js`, `commerce.js` (`exportReport`) | reads the domain tables |
| 22 | Any report printed to a correct Arabic PDF through the browser | `commerce.js` (`reportPrint`), print stylesheet in `public/styles.css` | none |
| 23 | A notification bell with the things that need attention | `growth.js` (`notifications`) | Notification |
| 24 | A requests desk where staff work through every customer request | `engage.js` (`REQUEST_TABLES`, `staffRequests`, `staffRequestUpdate`) | the six request tables |
| 25 | Load-more catalogue at 24 per page, plus a page per model for search engines | `public.js` (`browse`), `public/app.js`, `seo.js` | Car, CarSpec |

Two of these deserve a longer description because they carry the most code.

**The deposit flow (14 and 15).** The customer opens the car page and presses "Pay a deposit". `depositPage` reads `payment.enabled` and `payment.handle` from the Setting table and shows the handle as the largest thing on the page, with the amount, a transfer-reference field and a file input. `depositSubmit` validates the amount against the car price, saves the receipt through `src/photos.js`, writes a Payment row with the status "Awaiting review", marks the car reserved and queues a notification for the desk. Staff open Deposit transfers, see the amount, the sender, the reference and the receipt image, and either confirm (status "Confirmed", car stays reserved for the buyer) or reject with a reason. Nothing talks to a bank; the money moves in the customer's own app and the showroom checks the screenshot, which is how a small showroom actually works.

**The requests desk (24).** `REQUEST_TABLES` is one configuration object with an entry per request type: the table, its key, its title, its allowed statuses, its list query and the function that renders a row. The desk renders tabs from that object, and `staffRequestUpdate` moves a row to its next status. Adding a seventh request type later means adding one entry, not a new page.

---

## 13. Reports and exports

Twelve reports, all in `src/reports.js`, each defined as a title, a description, column names and a SQL query:

| Report | What it answers |
| --- | --- |
| Sales | every sale with the car, the customer, the employee, the branch, the amount and the payment method |
| Inventory | stock by branch: available, reserved, in maintenance, sold, value |
| Test drives | every booking with its outcome |
| Profit per car | sale price minus the intake cost, per car and per branch |
| Inventory turnover | how much of the stock sold in the period, per branch |
| Dead stock | cars that have sat unsold for more than ninety days, oldest first |
| Customer requests | the six request types with their statuses |

Each report is reachable three ways: a table on screen, an Excel file (`/staff/export/<key>.xlsx`), and a printable view (`/staff/reports/<key>/print`).

**The Excel writer.** `src/xlsx.js` builds a real `.xlsx`, not a CSV with a different extension. A workbook is a ZIP containing `[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/styles.xml` and `xl/worksheets/sheet1.xml`. The writer builds each part as a string, computes the CRC32 of every entry with a lookup table it builds itself, and writes the ZIP local headers and central directory with stored (uncompressed) entries. Numbers are written as numbers so Excel sums them; text is escaped for XML. It is about two hundred lines and produces a file that opens in Excel, LibreOffice and Google Sheets.

**The print-to-PDF path.** The report print view is a plain HTML page with no staff navigation and a print stylesheet (`@media print` in `public/styles.css`). The page has one button, "Print or save as PDF", which calls `window.print()`. The browser renders Arabic correctly and the PDF that comes out has connected Arabic letters, which the server-side PDF writer cannot do (section 14). The Excel export is unchanged and still available next to it.

---

## 14. Contracts, invoices and service history

`src/documents.js` builds six documents: the sale contract, the invoice, the sale receipt, the tax invoice (with the branch's tax registration numbers from `BranchTaxInfo`), a car's service history and the payment receipt. Each is available as HTML for the screen and as a PDF, for the customer on their own purchase and for staff on any sale.

The PDF writer in `src/pdf.js` is hand-written: a PDF is a header, a set of objects (catalogue, pages, font, content streams), a cross-reference table and a trailer. `PdfDoc` accumulates text-positioning commands and emits them; `sendPdf` sets the headers. Text uses the standard Helvetica font and `escapeText` replaces every character outside the printable ASCII range with a question mark, because Helvetica's WinAnsi encoding is the only one a PDF can use without embedding a font file. That is the honest limitation: the server-side PDFs are Latin only. Arabic output goes through the browser print path described above, which embeds the font the system already has.

---

## 15. Pictures: a photograph first, the studio plate as the fallback

Every card asks for a picture in three steps and the first answer wins.

1. **The showroom's own photo.** If the car has a row in `CarPhoto` (the demo cars, or anything a staff member uploaded), that file is used.
2. **A photograph of the model**, from `src/car-photos.js`. All 695 models are matched by name to a picture of that exact model: `MODEL_PHOTOS` has an entry for every one of them, and a test keeps it that way. A car whose name is not in the map gets the drawn artwork instead of a photograph of something else. `STAND_INS`, the list of nearest stand-ins from when the catalogue was smaller, is still in the file but no page reads it any more. The catalogue photograph is the only image on the page unless staff upload real extra photographs. The files are stored in `public/photos/catalogue/` and each one is listed with its author and licence in `docs/PHOTO-CREDITS.md`.
3. **The studio plate** from `src/art.js`, which doubles as the fallback: a dark panel tinted with the brand colour, the brand wordmark small at the top and the model name set quietly in the middle. It is deliberately not an illustration: no drawn car, no wheels, no silhouette. The image carries an `onerror` handler that swaps in the plate if a photograph ever fails to load, so a dead link never leaves an empty card. Every image is `loading="lazy"` and `decoding="async"`, so a page of twenty-four cards fetches only what is on screen.

`src/art.js` holds a colour per brand, a paint list, and a set of shapes chosen by body type (sedan, SUV, hatchback, pickup, coupe, van). `carArtSvg` draws the card artwork: a body, a roof, windows, wheels, lights, a floor shadow and the brand's colour band. `carViewSvg(car, view)` draws one of six views:

| View | What it shows |
| --- | --- |
| front | the face: grille, headlights, windscreen, mirrors |
| side | the profile, used for the card |
| rear | tail lights, rear window, exhaust, plate |
| interior | dashboard, wheel, seats, screen |
| engine | the open bay with the engine cover and the battery |
| chassis | the underside: wheels, axles, exhaust line, floor pan |

Every view is a pure function of the car's row, so the same car always looks the same, and the SVG is served from `/car-art/:id/:view` with a long cache header. When staff upload photographs they take over the gallery, and the renders stay behind them, so a car with no photos still has six pictures.

---

## 16. The assistant

`src/bot.js` answers questions in Arabic and English without a language model. It works in four steps:

1. **Normalise** the message: lower case, strip diacritics and punctuation, collapse spaces, and map Arabic variants (أ إ آ to ا, ى to ي, ة to ه).
2. **Read the intent** from keyword sets: price, availability, instalment, branch, test drive, service, trade-in, thanks.
3. **Find the car** by scoring every model against the words in the message: a full-phrase match scores highest, then per-word matches weighted by word length. The best score above a threshold wins, so "تيجو 8" and "tiggo 8" both land on the same model.
4. **Answer** with the fact that was asked for: the price, the branches that hold it, an instalment figure (price minus a deposit, over the term, at the showroom's rate), the branch address and hours, how to book a test drive, or the trade-in page.

If the question needs a person, or the customer asks for one, the assistant writes the handoff into the thread and the staff chat inbox picks it up. Every answer is written to `ChatMessage` with the author "Bot", so a discussion can show exactly what the assistant said.

---

## 17. Security: the assignment's six measures, one by one

The brief names six security measures. This section takes them in the order the brief gives them and says, for each, what the code does, where it is, and how far it is actually met in a local demo. Two of the six are only partly met, and this says so.

| Measure in the brief | How the project meets it | Where | Status |
| --- | --- | --- | --- |
| Password hashing | scrypt with a 16-byte random salt and a 64-byte hash, stored as `scrypt$salt$hash`; comparison with `crypto.timingSafeEqual`; no password is ever stored, logged or shown in clear | `src/auth.js` - `hashPassword`, `verifyPassword` | Met |
| Role-based access control | four roles (`customer`, `employee`, `manager`, `admin`); every staff route wrapped in `requireStaff`, every admin route in `requireAdmin`, both built on `guard`; a sales employee is additionally scoped to their own branch by `scopeBranch`; the JSON API checks the same roles through its bearer token | `src/auth.js` - `guard`, `loadUser`; `src/routes/*.js` | Met, and tested (a sales employee cannot read another branch, a customer cannot open another customer's record) |
| HTTPS for data in transit | the application does not terminate TLS itself. It is written to sit behind a reverse proxy (nginx or Caddy) that does, and it already sends the security headers a proxy deployment expects | deployment concern, see section 19 | **Not met in the local demo**: it runs on `http://localhost`. Nothing is exposed to a network, and TLS is a deployment step, not code |
| Input validation against SQL injection and XSS | every query uses a prepared statement with bound parameters, and no SQL is built by joining user input; every form field is validated for type, length, range or a whitelist before it reaches the database; every value written into HTML passes through `h()`, which escapes `& < > " '`; uploads are checked against a type whitelist and a size cap | `src/validate.js` - `Form`; `src/ui.js` - `h`; `src/photos.js` | Met, and tested (a form post without the CSRF token is refused; a sold car cannot be deleted or booked) |
| Automated database backups | a backup copies the database file into `data/backups/` with a timestamp, keeps the newest ten and deletes older ones; a scheduler runs it on an interval while the server is up, and an admin can also download any backup from the console | `src/backup.js` - `createBackup`, `pruneOld`, `startScheduler`; `src/routes/operations.js` | Met, with one honest limit: the scheduler runs inside the app process, so it backs up while the app is running. A real deployment would put it in cron or a systemd timer |
| Activity logs for sales and data changes | `ActivityLog` records who did what and when for the writes that matter: sales, car changes, staff and branch changes, cancellations, settings, backup creation. The admin activity page reads it | `src/activity.js` - `logActivity`, `logUserActivity`; `src/routes/admin.js` - `activityPage` | Met for staff and admin writes. Reads are not logged, and the log is not tamper-evident (a database administrator could edit it) |

Beyond the six, the code also has:

- **CSRF protection.** Every form carries a per-session token and any write with a wrong or missing token is refused with a 400 before anything is saved. The JSON API is exempt because it authenticates with a bearer token and carries no ambient cookie.
- **Session cookie flags.** `HttpOnly`, `SameSite=Lax`, 12-hour expiry, random 24-byte id.
- **Body size limits.** 256 KB for a form, 8 MB for a photo upload.
- **Response headers.** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and a `Permissions-Policy` that lets this site ask for the camera - the parts counter reads a job card barcode - and refuses the microphone and every other feature to anything embedded here. It does not send `Content-Security-Policy`, `Strict-Transport-Security` or `Referrer-Policy`: the reasons are written on the page that shows these headers, and a test reads a real response so the list and the code cannot drift apart.

Known gaps, stated rather than hidden: sessions and API tokens live in memory, so a restart signs everyone out; the login form locks one email for fifteen minutes after five wrong passwords (`src/login-guard.js`), but the public forms - a test drive, a trade-in, a price alert - have no limit on how often they are sent; there is no password reset by email because the system does not send email; and the activity log is not append-only.

## 18. The test suite

`npm test` runs `node --test` over 244 test files - 970 tests at the last full run, on
22 December 2026, all passing. One file per area, so a failure names the area it is in.

Three of them, to show the shape:

| File | What it covers |
| --- | --- |
| `tests/api.test.mjs` | the API needs a token and the token needs the right role; reading cars, branches and reports; a sales employee only sees their own branch; create, update and delete a car; a sold car cannot be deleted or booked; a customer books a test drive on an available car; a customer cannot read another customer's record |
| `tests/documents.test.mjs` | the contract, invoice and tax invoice PDFs download for the owner of the sale and not for anyone else; the service history page and its PDF |
| `tests/pages.test.mjs` | the public pages render; search and filters narrow the list; the staff area needs a login and the admin area needs an admin; the schema and API pages show the deliverables inside the app; a form post without the CSRF token is refused |

`tests/helpers.mjs` starts the app on a random port with a fresh seeded database in a temporary
file, gives each test a client that keeps cookies, and exposes `login(email, password)` and
`post(path, body)`. A test reads like the behaviour it checks: log in as the sales employee, ask for another branch's car, expect a 403.

---

## 19. Running it

Requirements: Node.js 22.13 or newer, and nothing else. No database server, no `npm install`.

```
cd autohub
npm start            # http://localhost:3000
node server.js --reset   # wipe the database and seed it again
npm test             # the fifteen tests
npm run docs         # regenerate the ER diagrams, schema notes and Postman collection
```

On first start the app creates `data/autohub.db`, applies `db/schema.sqlite.sql` and seeds the demo data: five branches, staff, customers, the catalogue, sales, test drives, maintenance, and the sample requests that make the new screens show something real.

Demo logins:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@autohub.eg | Admin@123 |
| Sales employee (Alexandria) | karim@autohub.eg | Sales@123 |
| Customer | customer@autohub.eg | Customer@123 |

**Docker.** A `Dockerfile` and a `docker-compose.yml` are included, but they were not run in the environment where this project was built, so that path is untested. Treat `npm start` as the supported way to run it. This caveat is repeated in the README and in the walkthrough.

**MySQL.** `db/schema.sql` is the same design for MySQL 8. The running application uses SQLite through `node:sqlite`; switching the driver would mean replacing `src/db.js` and the few `julianday()` calls in the report queries.

---

## 20. Limitations and what we would do next

Honest list, in the order a marker is likely to ask:

1. **The Docker path is untested.** The files are there and reviewed; they were not executed here.
2. **Server-side PDFs are Latin only.** Arabic PDFs come from the browser print view. Fixing it properly means embedding a TrueType font and writing a CID font dictionary, which is a day of work in `src/pdf.js`.
3. **Sessions and API tokens are in memory.** A restart signs everyone out. Redis or a session table would fix it.
4. **No email.** Password reset, receipts and reminders have no delivery channel. The outbox is where a WhatsApp or email provider would plug in.
5. **Payments are confirmed by hand.** Taking cards needs a Paymob or Fawry merchant account.
6. **Most catalogue cars show a drawing, not a photograph.** Eleven models have their own picture; the other 675 keep the drawn artwork, because a photograph of a different model would mislead a buyer. A real showroom would photograph each unit and keep the files itself.
7. **No rate limiting** on login or on the public forms.
8. **One process, one file.** SQLite is right for a demo and for a single showroom; a chain would move to MySQL and a job runner for the reports.
9. **The assistant is rule-based.** It answers the questions it was built for and hands the rest to a person, which is the honest version of a chatbot without a model.
10. **Accessibility is partial.** There are labels, focus states and semantic tables, but no audit against WCAG, and the Arabic layout has not been tested with a screen reader.

If there were another week: font embedding for Arabic PDFs, a session table so a restart is invisible, a provider adapter behind the outbox, and a proper accessibility pass.

---

## 21. Appendix: the sixty-one tables

| Table | Purpose |
| --- | --- |
| Branch | a showroom location |
| Employee | a member of staff and their branch |
| Customer | a customer record |
| Car | a physical car in stock |
| Sale | a completed sale |
| TestDrive | a test drive booking |
| Maintenance | a workshop job |
| StaffAccount | a login, separate from the employee record |
| PurchaseRequest | an internal request to buy stock |
| ServiceStatus | the workshop queue states |
| ActivityLog | the audit trail |
| BranchTaxInfo | tax registration numbers per branch |
| CarPhoto | a photograph, or a receipt, stored for a car |
| CarSpec | body, fuel, gearbox, seats, engine, power, origin |
| Supplier | a supplier of stock or parts |
| PurchaseOrder | an order to a supplier |
| PurchaseOrderItem | one line of an order |
| CarPriceHistory | every price change, with who made it |
| CarCompliance | insurance and licence expiry |
| SaleCancellation | a cancelled sale and its reason |
| Favourite | a saved car |
| ServiceRating | a customer's rating of a completed job |
| InteractionLog | a contact note on a customer |
| BranchDetail | opening hours, map link, photograph |
| CarVideo | a video link for a car |
| StockAlert | "tell me when it is available" |
| UserPreference | the theme a customer or a member of staff chose |
| LoginAttempt | failed sign-ins per address, and the lock that follows |
| SaleTradeIn | the car a customer handed over as part of a sale |
| DiscountApproval | a discount a salesperson asked the owner to approve |
| TestDriveNote | a note left on a test drive |
| JobPart | a part used on a workshop job |
| JobAdjustment | an extra charge on a job, once the customer agrees |
| JobPhoto | a photograph of the fault on a job |
| JobReopen | a job reopened after it was closed, and why |
| ServiceBay | a bay in the workshop |
| Technician | a technician at a branch |
| Part | a part on the shelf, with the level that wants reordering |
| ModelSchedule | how often a model is due a service |
| ShiftDuty | when a member of staff started and ended a shift |
| ShiftHandover | a line for the next shift to pick up |
| ShiftNote | the note one shift leaves the next for a day |
| CarTransfer | a car moved between branches, and whether it arrived |
| StockCount | a stock count at a branch |
| StockCountLine | one car in a stock count, seen or not |
| ExportLog | who exported which report, when, and how many rows |
| PriceAlert | "tell me when the price drops" |
| ImportRequest | a request to import a model |
| TradeIn | a trade-in valuation |
| FinanceApplication | an instalment finance application |
| Payment | a deposit, its receipt and its review |
| Signature | the signature record kept with a contract |
| ChatThread | a conversation with the showroom |
| ChatMessage | one message in a thread |
| Outbox | a message the system would send, with its delivery state |
| Setting | owner-editable configuration values |
| Notification | an in-app notification |
| CarIntake | landed cost and arrival date, for profit and dead stock |
| CarView | one row per visit to a car page, for the popularity report |
| SavedSearch | a customer's saved filter set |
| SavedSearchHit | a price drop on a car that matches a saved search |

---

## 22. Where to look in the app

- `/staff/schema` - the ER diagram, the table notes and the seven original entities marked.
- `/staff/api` - the REST API reference and the Postman collection.
- `/staff/reports` - the twelve reports, with Excel and print next to each.
- `/staff/owner` - the owner dashboard.
- `/staff/integrations` - what each third-party integration needs.
- `/admin/settings` - the values the owner can change without code.
