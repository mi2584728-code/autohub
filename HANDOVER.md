# Handover note

What is finished, what is not, and what is waiting on somebody else. Written to
be read by whoever picks this up next, not to look tidy.

## What this is

A car showroom management system: a public catalogue, a customer account, and a
staff console with sales, stock, service, money and reports. One Node process, one
SQLite file, no build step and no dependencies.

## Finished

The catalogue, the car pages, the customer account, the staff console, the
reports, the API with its own reference, the printable documents, the demo data
and its reset, the backups, the Arabic interface and the test suite.

## Not finished

- **Restore from a backup** is not built. A backup can be taken and downloaded;
  putting one back is a manual copy of the file.
- **Two-factor sign-in** is not built, on purpose: the demo signs in with one
  press, and a second factor in front of a one-press login protects nothing. The
  security page says so where a person will see it.
- **A content security policy** is not sent. Every page carries inline style and
  script blocks, so a policy needs a nonce threaded through the templates first.
- **Colours and spacing outside the design tokens** are still there: a handful of
  literal colours and some odd pixel values. They are counted by tests that only
  let the count fall, so they cannot grow.
- **The walkthrough video** is not linked from the README, because there is no
  link to it yet.

## Waiting on somebody else

- **A second host** for the two small course projects, so the assignment can show
  more than one deployment.
- **A deploy.** The build pipeline minutes for this billing period are spent, so
  the live site is frozen on an older commit. Nothing is lost: every change is
  committed, and the local test suite is the proof until builds come back.

## Where things are

- `IDEAS.md` - every item worked through, ticked with what was measured and built.
- `CHANGELOG.md` - one entry per round, at `/staff/changelog` in the app.
- `docs/` - the assignment documents, the API reference, the test accounts and the
  run guides.
- `tests/` - the suite; `node --test tests/*.test.mjs` runs all of it.
