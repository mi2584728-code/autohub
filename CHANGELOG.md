# Changelog

A short record per round: what the round was for, what changed, and what it cost.
One entry per round rather than per commit - the commits say how, this says what
and why.

The repository's history starts on 13 December 2026, when the project moved into
git, so rounds 1 and 2 are recorded here from the project's own documentation
(`docs/AutoHub-Documentation.md`, the README's round 2 section) rather than from
commits. Round 3 is written from the commits themselves.

---

## Round 3 - the working demo, hardened

13-14 December 2026, 98 commits.

The round that took the application from "works on the machine that built it" to
"works for someone else, on a phone, in Arabic, with tests that fail when it
breaks". Five themes:

**It had to survive a stranger's browser.** Cold starts on a free host now say
so instead of looking broken; error pages are real Arabic pages on the site
shell; the demo banner is server-rendered; a photo re-cut gets a new address so
a returning visitor stops seeing the old one, and the catalogue's images went
from 113 MB to 59 MB with the first screen at 232 KB.

**The phone.** The console's thirty links became one Menu button that reports
its state; the garage's numbers panel moved to its own band; the catalogue
filters collapse behind a button and survive a reload or a back button because
they live in the address.

**Arabic, all of it.** Every string a staff member or a client can land on is
Arabic: the service block's buttons, the guest door, the console menu, the error
pages, the numerals. Two of these were my own misses, caught by reading the DOM
text instead of trusting a screenshot.

**The API told the truth, or said it did not.** Every answer carries its
version; a health check reports whether the database can be read, not just
whether the process is up; the docs state plainly that no rate limit is
enforced; every documented endpoint has a test driving it, which found that the
index listed twelve endpoints and left itself out; and the reference the app
serves is now proven identical to the reference in the repo.

**The schema and the seed stopped lying.** Diagrams and schema notes are
generated from the schema file and a test fails if they drift - both generators
had turned a comma inside a SQL comment into a column row reading "cleared / on",
and the published car table was missing two columns that the code queried.
Schema changes now ship as migration files with a ledger, the seed returns early
when the demo data is already there (`npm run seed:check` proves it: 12,437 rows
before and after), and the reports page walks a date index instead of sorting the
sales table in memory - measured, with the honest note that on the demo's eleven
sales the index costs a few microseconds more than it saves.

Also: the README now maps every screen to the requirement it answers, shows a
picture taken from the live demo, and no longer claims to hold seventy-seven
captures that were never in the repository.

Gate at the end of the round: 127 tests.

## Round 2 - the additions

The submission met the brief; this round built the things a showroom actually
asks for. Instalment calculator, QR code, six-view gallery and video on the car
page; WhatsApp message pre-filled with the car and price; compare three cars;
notify-me on a model that is out of stock; price-drop watch; import request;
trade-in valuation; service and parts booking; finance application; deposit by
InstaPay or mobile wallet with a receipt upload; branch pages; a chat assistant
in Arabic and English with handoff to a person; a page per model with Arabic and
English meta plus a sitemap.

On the staff side: a requests desk, a chat inbox, deposit checking, a message
outbox that shows the real delivery state of every WhatsApp message, Excel and
Arabic-correct PDF exports of seven reports, an owner dashboard with profit per
car, dead stock and turnover, and a settings page for the values an owner should
not need code to change.

Deliberately not built, and said so in the docs: a certified electronic
signature, a published native app, and live WhatsApp Business sending (the
outbox writes the message and marks it "Not connected" rather than pretending).

## Round 1 - the assignment

A management system for a car showroom built on the seven entities the brief
names - Branch, Employee, Customer, Car, Sale, TestDrive, Maintenance - with the
graded design in front of it: an ER diagram, a normalised schema in third normal
form, and a MySQL schema file next to the SQLite one the demo runs on.

A working application behind it: a public catalogue, a customer account area, a
staff console and an owner dashboard, on one Node process with no dependencies
beyond Node 22.13 and its built-in SQLite. The brief's six security measures are
each answered in the documentation, with two of them marked as only partly met
in a local demo and the reason given.
