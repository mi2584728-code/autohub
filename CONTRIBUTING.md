# Contributing

How work happens on this project: how to run it, how to change it, and what a
reviewer looks for. It is written from what the repository actually does, so a
new person can follow it without asking anyone.

## Run it and gate it

```
npm start          # the app on http://localhost:3000, demo data on first run
npm test           # the whole suite
npm run docs       # regenerate the diagrams, the schema notes, the Postman collection, and copy them into public/docs
npm run seed:check # prove the seed can run twice without duplicating rows
```

Nothing else is needed: no dependencies to install, no database server, Node
22.13 or newer.

The suite is large enough that it is worth running in two halves on a slow
machine; each file is independent and starts its own application on a free port
against a throwaway database.

## Before you change anything

1. **Find the item.** Work is listed in `IDEAS.md`, one numbered line each.
   Ticked items are done: do not redo one. If the item you want is not there,
   add it first so the change has a reason attached.
2. **Write the test first.** Every change in this project arrives with a test
   that fails without it. If the change is visual, the test asserts the
   structure or the DOM text, and a screenshot confirms it by eye.
3. **Check the facts you are about to write down.** A number in a document is a
   claim: measure it. The README once said the walkthrough was 65 seconds (it is
   57), the guides said the demo had 3,038 cars (it has 3,046), and the schema
   notes listed a column called "cleared / on" that came from a comma inside a
   SQL comment.

## Rules that have already cost someone a day

- **No dependencies.** The project runs on Node's standard library and its
  built-in SQLite. Adding a package means `npm install` can fail on the
  examiner's machine, which is the one thing this project refuses to risk.
- **Arabic goes through the translator.** A string built from data plus words
  needs a pattern entry, and a long sentence with a dash keeps its English tail
  unless each sentence is its own node. Check every string a staff member or a
  client can land on: a mixed-language line is a defect.
- **A static file under `/photos`, `/icons`, `/video` or `/uploads` is cached
  for a month.** Change one and the address needs a new version (`?v=`) or
  returning visitors keep the old copy.
- **A schema change ships as a migration.** Add a file to `db/migrations`, add
  the same change to both schema files, and run the docs scripts. The tests fail
  if the schema files and the migrations disagree.
- **Documents are generated and then copied.** `docs/*.md` and the diagrams are
  made from `db/schema.sql`; the app serves the copies in `public/docs`. Run
  `npm run docs` or a client never sees the change.
- **Do not trust a screenshot's timestamp.** Check it is after the deploy before
  calling a fix verified, and prefer the DOM text when a glyph or a number is in
  question.

## Commit messages

One line saying what changed, then a short paragraph saying why and what it
costs. The changelog (`CHANGELOG.md`) is written per round, not per commit, so a
commit does not need to summarise the project.

## Deploying

The demo runs at <https://autohub-f1p8.onrender.com>, deployed by hand from the
main branch. Deploy only after `npm test` is green, then verify the live site
with a real request rather than a page that merely loads.

## Team roles

The project was built for Assignment 2 by team **Automatrix**. The roles below
are the ones the work actually divides into; the names belong to the team lead's
record, because a repository cannot know them.

| Role | What it owns |
| --- | --- |
| Data model | The ER diagram, the normalised schema, the MySQL and SQLite files, the migrations |
| Application | The routes, the data access, the API, the tests |
| Interface and Arabic | The design system, the Arabic copy and its patterns, the phone layout, the dark theme |
| Documentation | The README, the run guides, the schema notes, the API reference, the changelog |
| Delivery | The gate, the deploy, the walkthrough recording, the presentation |

## Reviewing a change

- The gate is green, and the new test fails when the change is reverted.
- Nothing in the diff adds a dependency, a mixed-language string, or a schema
  change without a migration.
- Any number in the diff was measured, and any document the change touches was
  regenerated and copied.
