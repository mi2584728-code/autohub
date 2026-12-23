# A five-minute demo, click by click

For showing the showroom to somebody who has five minutes: a client, a
recruiter, a class. It is written to be followed with one hand, in the order the
pages open, and every beat says what to press, what to say and what proves it.

Two things before you start:

- The site opens **in Arabic**. Every label below is given in Arabic first, with
  the English in brackets; the language button in the header switches the whole
  app if your audience reads English.
- The site is on a free host that sleeps. The **first click after a quiet hour
  waits while it wakes**, and the page says so at the top while it does. Open the
  link yourself a couple of minutes before you present, and that wait is over
  before anyone is watching.

Reset the data first if you have been poking at it: sign in as the admin, open
`/admin/demo`, and press **إرجاع بيانات العرض** (Put the demo data back). It is
manual on purpose - nothing resets itself behind your back - and it takes a few
seconds.

## Watch it instead of reading it

A recording of the first beats is in `docs/screenshots/autohub-demo.mp4` - half a
minute, silent, the catalogue and one car and the sales dashboard, in the order
below. It is made from the app itself, not from slides: `node scripts/record-demo.mjs`
drives a real Chrome over the DevTools protocol, keeps the frames the browser
sends while the pages load, and ffmpeg holds each frame for as long as it was on
screen. Add `--warm=92` to let the cold-start strip pass first, which is what the
committed file did.

## The beats

### 0:00 - 0:20 Open on the catalogue

**Open** `/cars`.

**Say:** "This is a car showroom in Alexandria: what is on the floor, what it
costs, who is selling it, and the workshop behind it. One system, not four
spreadsheets."

**Proves:** the catalogue loads with real photographs, prices in EGP and the
branch each car sits in.

### 0:20 - 0:50 Filter it like a customer

**Press** a brand, then a price range, then **تطبيق الفلاتر** (Apply filters).
Then switch **شبكة** (Grid) and **قائمة** (List), and add two cars to
**قارن** (Compare).

**Say:** "The filters stay in the address, so a search can be sent to somebody.
The comparison holds three cars side by side."

**Proves:** the list is a real query, not a screenshot; the compare tray follows
the page.

### 0:50 - 1:30 One car, then a test drive

**Open** any car. Point at **المواصفات** (Specifications), **مكان التواجد**
(Where it is) and **الصيانة والخدمة** (Service and maintenance).

**Press** the test-drive button, choose a day and a time, and send it.

**Say:** "The booking lands on the branch's desk and on the customer's own page.
Nothing is double-booked: the slot is checked against the bookings already
there."

**Proves:** a write that goes through the same rules the staff console reads.

### 1:30 - 2:05 The customer's side

**Press** the menu, **تسجيل الخروج** (Log out), then on the login page
(`/login`) **ادخل كعميل** (Enter as customer) - one click, no password.

**Say:** "This account has two cars bought, two test drives open, a purchase
request in progress, a price alert and a chat the assistant answered. Nothing
here is an empty state, which is the point of demo data."

**Proves:** the customer area, and that the demo data covers the screens.

### 2:05 - 2:45 The desk's day

**Log out**, then **ادخل كموظف مبيعات** (Enter as sales employee) on `/login`.

**Point at** لوحة التحكم (Dashboard): مين في الخدمة دلوقتي (who is on service
now), الجرد مستني (the count waiting), مسار البيع (the sales funnel), المخزون
حسب الفرع (stock by branch).

**Say:** "One branch, not the whole company - two branches side by side is how a
price gets quoted twice, differently."

**Proves:** the console is scoped by branch, and the dashboard is built from the
same records the lists are.

### 2:45 - 3:20 The money

**Log out**, then sign in with the manager account through the form -
`manager@autohub.eg` and its password. The manager is the one role without a
one-click button. Open **التقارير** (Reports).

**Point at** إجمالي اليوم (today's takings), المبيعات شهريًا (sales by month),
المبيعات حسب الفرع (by branch), then scroll to **كل تقرير كملف** (every report
as a file) and press **Excel** on one of them.

**Say:** "Every report leaves as Excel, CSV or a print view you can save as PDF.
The manager reads all of it, and edits the cars in their own branch - and the
server refuses every other change they could make."

**Proves:** a download that opens in a spreadsheet, and a role whose limits are
enforced by the server rather than hidden in the page.

### 3:20 - 4:00 Who may do what, and what changed

**Log out**, then press **ادخل كمدير** (Log in as Admin). Open **الأدوار**
(Roles) and then **النشاط** (Activity).

**Say:** "The role matrix is the page the server agrees with: a test walks every
row and asks the server as each role. The activity log is who changed what, with
their name on it - every edit leaves a line, even the ones nobody wrote a
message for."

**Proves:** the two pages that answer "can it be trusted with staff".

### 4:00 - 4:30 Hand it to somebody

**Log out** and press **ادخل في جولة للقراءة بس** (Enter as read-only tour), or
**ادخل كضيف** (Enter as a guest) for a visitor with no account.

**Say:** "This is the login to hand a reviewer: every page open, every write
refused by the server, so the demo is the same tomorrow."

**Proves:** the buttons for writes are gone, and the ones that remain are
disabled - a refused button is worse than a missing one.

### 4:30 - 5:00 Close

**Say:** "It is one Node process with no dependencies beyond Node 22 and its own
SQLite file, so it runs on a laptop with nothing installed. The ER diagram, the
normalised schema, the API reference and the run guide are all in the repository.
What it does not do: it takes no real payment, it sends no email or SMS, and
every name and price here is sample data."

**Proves:** the claim is checkable - `package.json` has no dependencies.

## If something goes wrong

- **The page is slow on the first click.** The host is asleep. The strip at the
  top of the page says so; wait, then carry on. Do not apologise for it, say what
  it is.
- **Somebody left a mess in the data.** Sign in as the admin and press
  **إرجاع بيانات العرض** on `/admin/demo`.
- **A write is refused.** Read the message: it names the reason. A manager can
  edit cars, record a sale and approve a discount, and nothing else; the tour
  login can change nothing; a salesperson is held to their own branch.
- **You need the accounts on paper.** `docs/test-accounts.md` has every login,
  what it is for and where it starts.

## The accounts

| Who | Email | Password | One-click button |
| --- | --- | --- | --- |
| Admin | `admin@autohub.eg` | `Admin@123` | ادخل كمدير |
| Manager | `manager@autohub.eg` | `Manager@123` | - (the form) |
| Sales employee | `karim@autohub.eg` | `Sales@123` | ادخل كموظف مبيعات |
| Customer | `customer@autohub.eg` | `Customer@123` | ادخل كعميل |
| Read-only tour | `demo@autohub.eg` | `Demo@123` | ادخل في جولة للقراءة بس |
| Guest | no account | - | ادخل كضيف |

The one-click buttons are on the login page. The manager signs in through the
form, which is why it is the one account whose password you should have to hand.

## One line per screen

If you only have the seconds between clicks, this is the whole script in a
table: one sentence for each screen, in the order you meet it.

| Screen | Say |
| --- | --- |
| The catalogue (`/cars`) | "Every car on the floor, with its price and the branch it sits in." |
| Filters | "The search lives in the address, so it can be sent to somebody." |
| One car | "Photos, the full specification, the instalment and the test-drive form on one page." |
| The test-drive form | "A booking lands on the branch's desk, and a car cannot be in two places at once." |
| The customer's account | "Two cars bought, two drives open, an alert and a chat - nothing here is an empty state." |
| The sales dashboard | "One branch, one day: who is on service, what is due, the funnel and the stock." |
| The reports | "Every report leaves as Excel, CSV or a print view you can save as PDF." |
| The role matrix | "The page the server agrees with: each role's limit is enforced, not just hidden." |
| The activity log | "Who changed what, with their name on it - every edit leaves a line." |
| The read-only tour | "The login to hand a reviewer: every page open, every write refused." |
| The demo page (`/admin/demo`) | "Putting the data back is one button, and it is manual on purpose." |
