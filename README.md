# Auto Hub — Car Showroom Management System

![AutoHub](https://mi2584728-code.github.io/assets/shots/autohub.jpg)

Live demo: https://autohub-f1p8.onrender.com

Assignment 2 project · team **Automatrix**

A web application for a multi-branch car showroom: customers browse stock, book test
drives, buy cars online and keep a service history; staff and administrators manage
cars, test drives, sales, invoices, maintenance, inventory and reports from one
dashboard.

---

## 1. Run it

You need [Node.js](https://nodejs.org) **22.13 or newer** (SQLite is built in).
Nothing else: no database server, no build step, no configuration.

```bash
cd autohub
npm start
```

On Windows you can skip the terminal completely: double-click **`START-AutoHub.bat`** in the
project folder. On macOS double-click **`start-autohub.command`**, and on Linux run
`./start-autohub.sh`. All three start the server and open the browser by themselves,
and they check that Node.js is installed and new enough before they do.

Then open **http://localhost:3000**.

On the first start the app creates `data/autohub.db` and fills it with demo data
(five branches, seven employees, six customers, 3,038 cars, sales, test drives, service records).
Later starts reuse that file.

| Command | What it does |
| --- | --- |
| `npm start` | Start on port 3000 |
| `PORT=4000 npm start` | Start on another port |
| `node server.js --reset` | Delete the database and re-create the demo data |
| `node scripts/backup.mjs` | Write a backup of the database into `data/backups` |
| `node scripts/backup.mjs --restore latest` | Put the newest backup back |
| `npm test` | Run the automated tests (19 of them, no extra tools needed) |
| `npm run docs` | Regenerate the ER diagrams, the schema notes and the Postman collection |
| `docker compose up` | Run it in Docker, on port 3000, with the database on a volume |

If you are on Node older than 22.13, run `npm install better-sqlite3` once and the app
uses that driver instead — no code changes.

With Docker there is nothing to install but Docker itself:

```bash
docker compose up --build
```

The `Dockerfile` uses `node:22-alpine`, runs as a normal user, keeps the database on
the `autohub-data` volume and has a health check. `AUTOHUB_DB` and `PORT` are the only
settings; both have defaults.

Two extras ship with the source: a run guide for someone who has never opened a
terminal, in Arabic ([`docs/run-guide-ar.pdf`](docs/run-guide-ar.pdf), also as
[`.md`](docs/run-guide-ar.md)) and in English
([`docs/run-guide-en.md`](docs/run-guide-en.md)), and a **57-second recording** of the
app being used role by role: [`docs/walkthrough.mp4`](docs/walkthrough.mp4) (1280x800, h264, silent). The
notes behind the recording, and what each part of it shows, are in
[`WALKTHROUGH.md`](WALKTHROUGH.md).

For showing the demo to somebody who has five minutes, there is a script:
[`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) - timed beats, the exact button to
press on each page in Arabic and English, what to say, and what to do if the
host is asleep or somebody left the data in a mess.

## 2. Demo accounts

| Role | Email | Password | What they can do |
| --- | --- | --- | --- |
| Admin | `admin@autohub.eg` | `Admin@123` | Everything: all branches, users, branches, reports, activity log |
| Sales employee | `karim@autohub.eg` | `Sales@123` | Cars, test drives, sales, invoices, maintenance for **Auto Hub Alexandria** |
| Sales employee | `salma@autohub.eg` | `Sales@123` | Same, for **Auto Hub Cairo** |
| Sales employee | `youssef@autohub.eg` | `Sales@123` | Same, for **Auto Hub Giza** |
| Customer | `customer@autohub.eg` | `Customer@123` | Browse, book a test drive, buy, book a service, see own documents |

Other customers (`mona.khaled@example.com`, `hassan.ali@example.com`, …) use the same
customer password. Customers can also register their own account from the home page.

Two more accounts are there to be looked through rather than used:

| Role | Email | Password | What they can do |
| --- | --- | --- | --- |
| Branch manager | `manager@autohub.eg` | `Manager@123` | Every staff screen for **Auto Hub Alexandria**, read-only: nothing can be changed |
| Demo viewer | `demo@autohub.eg` | `Demo@123` | The whole staff dashboard, every branch, read-only |

### The role model

Four roles, and one list that says what each may do: `src/permissions.js`. The page at
`/staff/roles` draws that same list, and the training notes read it too, so the page a
person reads and the guard that refuses them cannot drift apart — if a route's guard
changes, the row is wrong and a test fails.

| Role | Who it is | What it reaches |
| --- | --- | --- |
| `admin` | The owner | Everything: every branch, staff accounts, branches, reports, the activity log |
| `manager` | A branch manager who reports to the owner | Every staff screen for reading — stock and its ageing, sales, maintenance, reports, the activity log — and no write at all |
| `employee` | A salesperson at one branch | Cars, test drives, sales, invoices and maintenance for their own branch |
| `customer` | A buyer | The catalogue, their own bookings, cars and documents |

Two rules hold it together:

- **A manager reads and does not change.** The account is loaded read-only, and the
  gate that protects the demo account refuses any POST from it. The page itself still
  opens, because a manager needs the numbers, so the refusal sits on the action rather
  than the page — and the read-only view takes away the buttons the server would
  refuse instead of showing a control that fails.
- **A customer sees their own rows.** The catalogue is public; bookings, cars, service
  history and documents are read back through the signed-in customer's own id, so one
  customer never sees another's file.

The demo viewer is an admin-shaped account marked read-only: the whole dashboard is
open to look at, and nothing in it can be changed.

## 3. A five-minute tour

1. **Home page** — live stock count, branch list, and a search box that jumps into the
   filtered list.
2. **Cars** — filter by brand, model, year, price and branch; sort by price or year.
   Open a car to see its specs, branch and status.
3. **As a customer** — book a test drive, request to buy (the car becomes *Reserved*),
   and book a service on a car you own.
4. **As the branch (sales employee)** — confirm the test drive, confirm the purchase
   request (this creates the sale, the car becomes *Sold*), move a service job from
   *Scheduled* to *In Progress* to *Completed*, transfer stock between branches.
5. **As the customer again** — the sale now has a printable **sales contract** and
   **invoice**, and the car has a **service history**.
6. **As the admin** — the dashboard charts (sales per branch, top models, maintenance
   cost), reports for every branch, employee management, branches, and the activity
   log of every change.
7. **As the customer again** — save cars, put two or three side by side on the compare
   page, and rate a completed service visit.
8. **As the sales employee** — the customer file with its interaction notes, the
   ready-made message templates, and the week's test drives and deliveries on one
   calendar.
9. **On the cars page** — one search box across brand, model and colour, and a
   "nearest branch first" sort.
10. **On the reports page** — how test drives turn into sales, the top customer, and a
    branch-by-branch comparison month by month.
11. **Switch the interface** — العربية / English and Dark / Light in the header, or at
    the bottom of the staff sidebar.
## 4. Which screen answers which requirement

The brief is a management system for a showroom, built on seven entities, with a
working application behind it. This table takes each screen and names the
requirement it answers, so a reviewer can go from the brief to the page that
proves it instead of reading the code to find out.

**Anyone, without signing in**

| Screen | Address | The requirement it answers |
| --- | --- | --- |
| The showroom home | `/` | The public face of the business: what is in stock now, which branches, and the way in to everything else |
| The catalogue | `/cars` | Customers find a car: filter by brand, model, year, price, branch and status, and the filters live in the address so a reload or a back button keeps them |
| One car | `/cars/<id>` | The detail a buyer asks for: photos, specification, service history, price history, and the booking or hold action |
| Compare | `/compare-cars` | Three cars side by side, because the choice is between cars, not one car at a time |
| Branches | `/branches` | The Branch entity, as a visitor sees it: where the showroom is and what each branch holds |
| Book a test drive | `/cars/<id>`, the booking form on the car page | The TestDrive entity from the customer's side; the form posts to `/test-drives` |
| Finance estimate | `/finance` | The instalment side of a sale, which is how most cars in Egypt are bought |
| Register and sign in | `/register`, `/login` | The Customer entity: an account that keeps favourites, requests and bookings |
| Guest door | `/guest` | A visitor who wants to see the numbers without an account, in a read-only dashboard |

**A signed-in customer**

| Screen | Address | The requirement it answers |
| --- | --- | --- |
| My account | `/account` | The Customer entity from their own side: their details, their cars, their documents |
| Favourites | `/account/favourites` | The shortlist a buyer keeps while deciding |
| My requests | `/account/requests` | What they asked for: a trade-in, an import, finance, a hold |
| My account, with the cars I bought | `/account` | The Sale entity from the buyer's side, with the invoice, the contract and the tax invoice |

**Staff**

| Screen | Address | The requirement it answers |
| --- | --- | --- |
| Console home | `/staff` | The day's work: what is booked, what is waiting, what needs attention |
| Stock | `/staff/cars`, `/staff/cars/new` | The Car entity: create, read, update, delete, with soft delete and restore |
| Sales | `/staff/sales`, `/staff/sales/new` | The Sale entity, including the branch scoping a sales employee is held to |
| Test drives | `/staff/test-drives` | The TestDrive entity from the showroom's side: confirm, complete, cancel |
| Workshop | `/staff/maintenance` | The Maintenance entity: service jobs and their status |
| Customers | `/staff/customers` | The Customer entity as a record staff maintain |
| Suppliers and orders | `/staff/suppliers`, `/staff/purchase-orders` | Where the stock comes from, and what has been ordered |
| Reports | `/staff/reports` | The reports the owner asks for: sales, inventory, test drives, profit, turnover, dead stock, requests |
| Calendar | `/staff/calendar` | Everything dated in one place: drives, services, deliveries |

**The owner and the admin**

| Screen | Address | The requirement it answers |
| --- | --- | --- |
| Owner dashboard | `/staff/owner` | The numbers a decision needs: revenue, stock value, margin, what is not moving |
| Analytics | `/staff/analytics` | Which cars are looked at, searched for and compared |
| Staff and roles | `/staff/roles`, `/admin/users` | The Employee entity and the role-based access control behind every staff page |
| Branches | `/admin/branches` | The Branch entity as the admin maintains it |
| Activity log | `/admin/activity` | The record of who changed what, which is one of the brief's six security measures |
| Backups | `/admin/backups` | The automated backup measure, and a download of any copy |
| Database schema | `/staff/schema` | The design itself: the seven entities, the tables around them, and the index review |

**Cross-cutting**

| Screen or file | Address | The requirement it answers |
| --- | --- | --- |
| The JSON API | `/api`, `/staff/api` | A client that is not a browser: the same data and rules, documented in `docs/api.md` |
| Health check | `/health` | Whether the service is serving, including whether the database can be read |
| Security headers and CSRF | every page | The brief's security measures; section 12 says which are met and which are not |
| Arabic and dark mode | `/language`, `/theme` | A showroom in Egypt works in Arabic; the interface switches and remembers |

## 5. Project structure

```
autohub/
├── server.js              entry point: opens the database, registers routes, listens
├── package.json
├── db/
│   ├── schema.sql         MySQL schema (the submission version of the data layer)
│   └── schema.sqlite.sql  the same schema for SQLite, used by the running app
├── src/
│   ├── app.js             tiny web framework: routing, sessions, CSRF, static files
│   ├── db.js              opens SQLite, creates and seeds the database on first run
│   ├── seed.js            demo data
│   ├── auth.js            password hashing (scrypt), sessions, role guards (RBAC)
│   ├── validate.js        input validation for every form
│   ├── cars.js            the car status rules (Available / Reserved / Sold / In Maintenance)
│   ├── activity.js        writes the activity log
│   ├── documents.js       sales contract and invoice
│   ├── art.js             neutral studio plate for cars with no photo (SVG, no external images)
│   ├── charts.js          bar and donut charts drawn as inline SVG, no chart library
│   ├── i18n.js            the Arabic translation pass and its dictionary
│   ├── photos.js          car photos: gallery, upload, primary photo
│   ├── pdf.js             a small PDF writer for the invoice, contract and reports
│   ├── qr.js              turns the vendored QR matrix into an SVG
│   ├── backup.js          database backups: manual from the admin panel, plus a 24-hour scheduler
│   ├── ui.js              HTML layout and components
│   └── routes/
│       ├── public.js      home, cars, car details, service history, login, register
│       ├── customer.js    account dashboard, test drives, purchases, maintenance
│       ├── staff.js       dashboard, cars, test drives, sales, maintenance, inventory, reports
│       ├── operations.js  suppliers, purchase orders, CSV import/export, compliance, cancellations, backups
│       ├── growth.js      favourites, compare, service ratings, CRM, message templates, calendar
│       └── admin.js       users, branches, activity log
├── scripts/
│   ├── er-diagram.mjs     draws the ER diagrams from db/schema.sql
│   ├── schema-notes.mjs   writes docs/schema-notes.md from the same schema
│   ├── postman.mjs        builds the Postman collection
│   ├── pwa-icons.mjs      renders the app icons
│   └── docs-copy.mjs      copies the documents into public/docs for the app to serve
├── tests/                 automated tests (node --test), one file per area
├── docs/                  ER diagrams, schema notes, API reference, index review
├── CHANGELOG.md           one entry per round: what it was for, what changed
├── CONTRIBUTING.md        how to run, change and review the project
├── postman/               the Postman collection
├── Dockerfile             one-command run, node:22-alpine
├── docker-compose.yml     the same with a named volume for the database
├── public/
│   ├── styles.css         the whole design system
│   ├── app.js             small progressive enhancements
│   └── favicon.svg
└── screenshots/           the live-demo capture used in the README
```

Photos of the cars live in `public/photos/cars/` (the demo set) and
`public/uploads/cars/` (anything uploaded through the app).

The three tiers of the architecture are visible in the folders: `public/` and `ui.js`
are the presentation layer, `routes/` and the modules in `src/` are the application
layer, and `db/` plus `src/db.js` are the data layer.

## 6. Database

The seven tables of the assignment diagram are implemented exactly as drawn:
`Branch`, `Employee`, `Customer`, `Car`, `Sale`, `TestDrive`, `Maintenance`, with the
same primary keys, foreign keys and attributes.

Fifteen supporting tables are added for things the diagram does not model, so that the
seven entities stay untouched. The schema has grown to sixty-one tables since, and
`docs/AutoHub-Documentation.md` lists every one with what it holds:

| Table | Why it exists |
| --- | --- |
| `StaffAccount` | Employee login (email + password). The diagram stores a password only for `Customer`. |
| `PurchaseRequest` | A customer's online request to buy. It becomes a `Sale` row only when a sales employee confirms it. |
| `ServiceStatus` | The workshop state of a `Maintenance` record (Scheduled / In Progress / Completed / Cancelled). |
| `ActivityLog` | The "activity logs for sales and data changes" security measure from the document. |
| `CarPhoto` | Photos of a car: the main one on the cards, the rest in the gallery on the car page. |
| `BranchTaxInfo` | Tax registration and commercial register numbers used on the tax invoice. |
| `Supplier` | Who the showroom buys stock, parts and consumables from. |
| `PurchaseOrder` / `PurchaseOrderItem` | Orders sent to a supplier, with their lines and status. |
| `CarPriceHistory` | Every price change of a car, with the reason and who made it. |
| `CarCompliance` | Insurance provider, policy number, insurance expiry and licence expiry per car. |
| `SaleCancellation` | A cancelled sale with the reason, kept after the sale is removed. |
| `Favourite` | A car a customer saved, for the saved-cars and compare pages. |
| `ServiceRating` | Stars and an optional comment a customer leaves on a completed service visit. |
| `InteractionLog` | Notes the team writes on a customer file: phone call, WhatsApp, visit, email. |

`db/schema.sql` is the MySQL version for the submission. The app itself runs on
SQLite with the same tables (`db/schema.sqlite.sql`) so it can be opened without
installing a database server. To load the MySQL schema on a machine that has MySQL:

```bash
mysql -u root -p < db/schema.sql
```

### Car status rules

The status is never typed in by hand. It is derived from the records, so it cannot
disagree with them:

| Status | When |
| --- | --- |
| **In Maintenance** | the car has a service job that is Scheduled or In Progress |
| **Sold** | a sale exists for the car |
| **Reserved** | a purchase request is pending, or a test drive is confirmed for a future date |
| **Available** | none of the above |

Every action that touches a car re-derives its status (`src/cars.js`).

## 7. Car photos

Every demo car comes with a photo. A sales employee or the admin can add more from
**Staff → Cars → Edit → Photos**: choose a JPG, PNG or WebP up to 6 MB, add a caption
and upload. The first photo is the **main photo** (the one on the car cards and at the
top of the car page); "Make main" switches it, "Remove" deletes it and its file. A car
with no photo falls back to a neutral studio plate, so no screen is ever empty.

The generated catalogue works the same way: `src/car-photos.js` maps 662 models to a
real photograph when we hold a picture of that exact model (the other 33 use a recorded stand-in, labelled "Representative photograph"), and the studio plate otherwise.
Those pictures come from Wikimedia Commons, are stored in `public/photos/catalogue/`, and every
URL, author and licence is in `docs/PHOTO-CREDITS.md`. If one fails to load, the page
swaps in the studio plate, so a dead link never leaves an empty card.

Uploaded files are stored in `public/uploads/cars/` and served like any other asset;
the demo photos are in `public/photos/cars/`. The file type is checked against a
whitelist, the size against a limit, and the name on disk is random, so a visitor
cannot choose a path on the server.

## 8. Arabic interface and dark mode

The header carries two switches: **العربية / English** and **Dark / Light**. Both are
remembered in the session, so they follow you from page to page.

**A visitor who has not chosen a language lands on the Arabic site.** The showroom is in
Egypt and most of its customers read Arabic, so `DEFAULT_LANG` in `src/app.js` is `ar`.
The switch in the header takes a visitor to English in one click, and that choice is
remembered for the session; a returning visitor with the app installed gets the new
default because the service worker cache version was bumped (`autohub-v3`).

Arabic mode sets the page to `dir="rtl"`: the layout mirrors, tables align right, and
the interface vocabulary is translated. The translation is done in one pass over the
finished page (`src/i18n.js`): a dictionary for whole phrases, a few patterns for
prices, dates and counts, and a word list for colours, weekdays and months. Anything
without an entry stays in English, so a missing translation never breaks a page, and
data such as car models, customer names and street addresses is left as entered.

Dark mode is a second set of CSS custom properties plus a few component overrides.
The printed contract and invoice stay white on purpose, so they print the same way in
either theme.

## 9. PDF documents and the instalment estimate

The contract and the invoice open as printable pages and can also be downloaded as
PDF: the **Download PDF** button on either document calls the same data and writes a
PDF file directly (`src/pdf.js`), so there is no PDF library and no headless browser
involved. The PDF is A4, uses the built-in Helvetica fonts and contains the same
numbers as the page.

The **Egyptian tax invoice** (فاتورة ضريبية) is a third document: the branch's tax
registration and commercial register numbers (kept in the `BranchTaxInfo` table, so the
diagram's Branch entity is untouched), the buyer, the price before VAT, VAT at 14% and
the total. It has a page and a PDF, and it is linked from the invoice.

The **service history of a car** prints from its page and downloads as a PDF, with every
visit, its status and the total cost of completed work.

Every car page carries a **QR code** that opens that car on a phone (handy on the
showroom floor), with a link to download the SVG. The encoder is Project Nayuki's
MIT-licensed library, vendored in `src/vendor/qrcodegen.js` so there is still nothing
to install; `src/qr.js` turns the matrix into an SVG.

The same code prints in two places: on the A4 **spec sheet**, beside the price, and on
a **window sticker** - one 100 x 62 mm card cut from ordinary A4, with the car, its
price, the branch phone and a 30 mm code, for the windscreen of the car itself. Both
take their address from `src/public-url.js`, which is also where the canonical link,
the sitemap and `robots.txt` get theirs, so a code that was printed last month still
names the page the site advertises today.

Operations (approved extras): a **suppliers** list and **purchase orders** with their
lines and status, **inventory import and export** as CSV that opens in Excel (UTF-8
with a BOM, so Arabic survives), **backups** you can take from the admin panel plus a
scheduled one every 24 hours, a **price change history** written automatically when a
car's price is edited, **insurance and licence tracking** with expired and
expiring-soon warnings, and **cancellation reasons** with a small breakdown.

The car page carries an **instalment calculator**: move the down payment and the term
and it shows the estimated monthly payment for a 21.5% annual rate. It is labelled as
an estimate, because the real rate depends on the bank.

## 10. The REST API

Every part of the showroom is also available as JSON, for a mobile client or an
integration: cars, branches, sales, test drives, service jobs and the report numbers.
Sign in with the same email and password, then send the token:

```bash
curl -X POST http://localhost:3000/api/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@autohub.eg","password":"Admin@123"}'

curl -H "Authorization: Bearer <token>" http://localhost:3000/api/cars
```

* The full reference is `docs/api.md`, and the running app shows the same list at
  **/staff/api**.
* The Postman collection is `postman/AutoHub.postman_collection.json`; run
  "Auth / Get token (admin)" first and it fills the token for every other request.
* The API authenticates with the bearer token, not the session cookie, which is why it
  does not need the CSRF token the forms carry.
* A sales employee's token only sees their own branch; a customer's token can book a
  test drive and nothing else.

## 11. Install it on a phone (PWA)

The app is a Progressive Web App: open it on a phone and "Add to home screen" installs
it with its own icon, a splash colour and no browser bar. `public/manifest.webmanifest`
holds the name, icons and shortcuts; `public/sw.js` is the service worker, which caches
the design system and serves a friendly **/offline** page when the phone has no
connection. Pages are network-first, so a signed-in screen is never a stale copy.

## 12. Configuration and dependencies

Every setting the app reads lives in one place, `src/config.js`, and every name
is listed in `.env.example` with a comment. Nothing there is a secret: the app
holds no keys, and a login lives in the database.

| Variable | Default | What it does |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` turns the slow-query report off |
| `PORT` | `3000` | The port the web server listens on |
| `HOST` | `0.0.0.0` | The interface it binds to |
| `AUTOHUB_DB` | `data/autohub.db` | Where the SQLite file lives |
| `AUTOHUB_PUBLIC_URL` | from the request | The address the site is reached at behind TLS |
| `AUTOHUB_DEMO` | off | `1` shows the banner saying the data is sample data |
| `AUTOHUB_LOG` | on | `off` silences the request log line |
| `AUTOHUB_SLOW_QUERY_MS` | `50` | A statement slower than this is printed, in development |
| `AUTOHUB_SLOW_QUERIES` | on in development | `off` turns that report off |

A value that is wrong fails at start-up with the name of the variable, rather
than a strange failure on a page later.

**Dependencies: none.** `npm run deps:check` says the same thing by asking npm
for anything out of date and finding nothing to ask about. `package.json` has no `dependencies` and no
`devDependencies`. The database driver is Node's own `node:sqlite` (Node 22.13
or newer), the web server is Node's `http`, the PDFs are printed by the browser,
the icons are drawn by Chrome through a script, and the tests are
`node --test`. That is why the install step is `git clone` and nothing else.

## 12. Security

* **Password hashing** — scrypt with a random salt per password (Node's `crypto`), never
  stored in clear text. The document mentions `crypt`; scrypt is the modern replacement
  and needs no extra dependency.
* **Role-based access control** — every staff and customer route is wrapped in a guard
  (`requireStaff`, `requireAdmin`, `requireCustomer`). A sales employee only sees their
  own branch; a customer only sees their own cars, bookings and documents.
* **SQL injection** — every query uses bound parameters (`?`), never string
  concatenation. Sort options come from a fixed whitelist.
* **XSS** — every value printed into HTML goes through an escape function.
* **CSRF** — every form carries a per-session token that is checked on submit.
* **Input validation** — every field is checked for type, length and range before it
  reaches the database (`src/validate.js`), with friendly error messages.
* **Activity log** — sales, car changes, bookings, account changes and logins are
  written to `ActivityLog` and shown to the admin.
* **Session handling** — server-side sessions, `HttpOnly` + `SameSite=Lax` cookie, and
  password-check comparison in constant time.

HTTPS is a deployment concern: put the app behind a reverse proxy (nginx, Caddy) that
terminates TLS.

### What is public

Everything else in the console needs a login. These are open on purpose, because
a visitor who has not signed in still has to be able to look:

| Path | Why |
| --- | --- |
| `/` `/cars` `/cars/:id` and its spec sheet, sticker, QR and instalment estimate | The shop window |
| `/branches` `/b/:slug` `/b/:slug/cars` `/models/:brand/:model` | Branch and model pages a search engine may index |
| `/car-art/:file` | The generated car drawings the pages show |
| `/tour` `/offline` | The first-run tour, and the page a phone shows with no network |
| `/tools.html` | The showroom tools: instalment, deposit, trade-in, insurance, fuel, comparison, commission, contract, quote CSV and payment schedule |
| `/login` `/guest` `/register` | Signing in, the read-only tour login, and creating an account |
| `/notify-me` `/import-request` `/trade-in` `/finance` `/chat` | The five things a visitor may ask for without an account |
| `/s/:token` | A shared short link to one car |
| `/health` `/sitemap.xml` `/robots.txt` | The health check and what a crawler reads |
| `/api` `/api/cars` `/api/cars/:id` `/api/branches` | The public read side of the API; the rest needs a bearer token |
| `/app` | A customer page drawn in the browser from that API, to show the API can carry a catalogue on its own |

`tests/public-routes.test.mjs` asks the router for every route, calls each one with
no session, and fails if a page answers as readable without being on this list.

## 13. Screenshots

The capture below is from the live demo, not from a local copy: the demo banner,
the Arabic interface and the counters are what a visitor sees at
<https://autohub-f1p8.onrender.com>, taken on 14 December 2026.

![The live demo home page](screenshots/live-demo-home.png)

During development the project was captured screen by screen - the catalogue, a
car page, the customer account, the staff console, the reports, the dark theme,
the Arabic interface on a phone - and those captures are the ones used in the
written documentation and the presentation. They are not all kept in this
repository; the folder here holds the live-demo picture so the README shows the
running site rather than a drawing of it.

## 14. Analytics, saved searches and the demo reset

**Analytics** (`/staff/analytics`, staff console). Every time a customer opens a car page
the server writes one row to `CarView` (car, model, time). The page reads it three ways:
the most-viewed cars, the most-viewed models, and a bar for each of the last seven days.
Staff previews are not counted, so the numbers describe customers. No outside analytics
service, no cookies, nothing to accept.

**Saved searches and price-drop alerts.** A signed-in customer presses "Save this search"
beside the catalogue filters; the filters are stored in `SavedSearch`. When a member of
staff lowers a car's price on the car form, `onPriceDrop()` in `src/saved-searches.js`
matches the car against every active search and writes a `SavedSearchHit` with the old
and the new price. The customer sees it in their account ("1 new price drop"), with the
old price struck through, a link to the car and a button to stop watching. The schema has
no e-mail or push channel, so the alert is deliberately in-account only: that is what the
code can actually promise.

**Demo data reset** (`/admin/demo`, admin console). It is manual on purpose: a demo that
wipes itself on a schedule would take a visitor's work out from under them mid-visit, and
the host offers no scheduler to do it safely. One button writes the demo data again,
exactly as a fresh install has it, without restarting the app: `reseedDatabase()` in
`src/db.js` re-runs the schema file (which drops and recreates every table) and the seed.
The admin who presses it stays signed in. Use it right before a presentation.

## 15. Backup and restore

`node scripts/backup.mjs` writes a consistent snapshot of the SQLite file into
`data/backups` with `VACUUM INTO` (safe while the app is running). `--list` shows the
backups and `--restore <file|latest>` puts one back, first copying the current database
aside so a restore can itself be undone. The same folder feeds the admin console page
`/admin/backups`, so a backup taken from the terminal appears there and the other way
round. Restore with the app stopped: a running app keeps the old file open.

## 16. Offline copy, social preview and accessibility

**Offline copy.** `README-OFFLINE.md` (Arabic first, then English) explains the two-step
install for a laptop: install Node.js once, then double-click the start file for the
system. Nothing on the page comes from another server, so the site works with no internet
at all. `autohub-source.zip` is that folder, ready to unzip.

**Social preview.** Every page carries `og:title`, `og:description`, `og:image` (a
1200x630 `public/og-image.png`, generated from `scripts/og-image.html`), `twitter:card`
and a canonical link, built from the request's own host, so a pasted link shows the
picture and the title in WhatsApp instead of a bare URL. `public/favicon.ico` is a real
multi-size icon next to the SVG one.

**Accessibility.** A skip link before the header, a 3px focus ring on every control,
`aria-expanded` on the menu button (with Escape to close it), alt text on every car
photograph, labelled form fields, and a print stylesheet that keeps the invoice and the
contract on A4 with their headings and rows never split across a page break. The
documents isolate phone numbers with `<bdi>` so a number reads left to right inside an
Arabic page.

## What round 2 added

The catalogue is now the whole showroom: 695 models across 92 brands, from a
Dacia Sandero to a Bugatti Tourbillon, and 3,038 physical cars spread over the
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

## When something goes wrong

The failures a person actually meets, and what to do about each.

| What you see | What it means | What to do |
| --- | --- | --- |
| `Auto Hub needs SQLite support` on start | Node is older than 22.13, so it has no built-in SQLite | Install the current LTS from <https://nodejs.org>, or `npm install better-sqlite3` |
| `EADDRINUSE` when starting | Something else is already on port 3000 | Close the other copy, or start with `PORT=3001 npm start` |
| `Auto Hub: PORT is set to "..."` | The environment names a value that is not a number | Fix or unset it; the message names the variable and what it expected |
| The page loads with no styling | A cached stylesheet from an older version | Reload once; the stylesheet carries a version tag, so a hard reload fixes it |
| "That upload is too large" | The picture is over 6 MB | Shrink it, or take the photo at a smaller size |
| "The server just woke up" | The free host had put the app to sleep | Nothing: the next request is quick. See the note on the cold start below |
| The demo data is full of your test rows | You have been clicking around | Reset it from `/admin/demo`, or `node server.js --reset` |
| A login is locked | Five wrong passwords lock an account for a while | Wait it out, or reset the demo data |
| A restore did nothing | The app was running and kept the old file open | Stop the app, run `node scripts/backup.mjs --restore latest`, start it again |
| `no such table` after an update | The database file predates the change | It is migrated on start; if it still fails, reset the demo data |

**The free host's cold start.** The demo runs on a free instance that sleeps when
nobody has asked for a page for a while. The first visit after that takes a few
seconds and the page says so; every visit after it is quick. A screenshot taken
during the cold start is a screenshot of a slow page, not a broken one.

## What was left out, and why

These are decisions, not oversights. Each one is here because doing it properly
would have meant something the project does not have.

| Left out | Why |
| --- | --- |
| PostgreSQL as a second runtime | It needs a driver and a second code path through every query. The submission carries `db/schema.sql` for MySQL and the app runs on SQLite; one data layer, two schema files. |
| A scheduled demo reset | A demo that wipes itself takes a visitor's work out from under them mid-visit, and the host offers no scheduler. The reset is a button and a command on purpose. |
| Sending email or SMS | The app has no provider configured and no dependencies to add one. Confirmations and reminders are written into the app: the customer's messages page, the console's message list. |
| Taking a real payment | The demo records a transfer reference and a deposit, and reconciles it by hand. Card data never touches the app, which is also why nothing here needs a secret. |
| A second currency or a second language | Prices are EGP and the interface is Arabic and English. A currency picker would need exchange rates from somewhere. |
| A mobile app | The site installs to a phone home screen and works offline; that was the cheaper way to the same place. |
| A walkthrough video | It is being made separately, so the README does not carry a placeholder for it. |

## What another month would buy

The list of open ideas is the honest answer, and it clusters:

* **Reports, deeper.** Filters by branch and by staff member on every report,
  side-by-side months, a comparison with the same month last year, average
  discount and average time from enquiry to sale, and a single summary figure at
  the top of the reports page.
* **Phones, properly.** A bottom bar with the four main pages, a filter sheet
  instead of a column, a car card that fits three to a screen, and checks that
  no table scrolls sideways and every form can be filled with one thumb.
* **The offline copy, proven.** A check that the app opens with no network after
  one visit, a note on what the offline copy cannot do, and a splash screen that
  matches the theme colour.
* **Small proofs rather than features.** A check that the manifest icons exist at
  every declared size, that the date picker works on a phone, and that the photo
  upload works from a phone camera.

None of those are blocked by anything but time.

## Tested on

Node 22.24 with its built-in SQLite 3.54, on Linux. The pages were checked in
Chrome (headless, at 1440 and 390 wide) and the screenshots in `docs/screenshots`
are those renders. Nothing else was installed: no database server, no framework,
no browser driver beyond Chrome itself.

The API is plain HTTP, so any client works; the Postman collection in
`postman/` was checked against the running app.

### Importing the Postman collection

1. Open Postman, then **Import** and choose `postman/AutoHub.postman_collection.json`.
2. Set the `baseUrl` variable to where the app runs - `http://localhost:3000` locally.
3. Run **Auth / Get token (admin)** first: its test script stores the token in the
   collection variable `{{token}}`, which every other request sends.
4. **Auth / Refresh a token** swaps that token for a fresh one when a long session
   is about to expire.

## Licence

MIT. The code is the team's own; the photographs carry their sources and
licences in `docs/PHOTO-CREDITS.md`. The demo data - branches, cars, customers,
prices - is invented for the assignment and is not real.

## Running it

One environment variable changes what the site claims about itself. `AUTOHUB_DEMO=1` turns on the "demo build, every car and price here is sample data" banner; with it unset the banner is off, so a deployment that forgets to set anything serves the honest shop site. The public demo sets it to `1`.
