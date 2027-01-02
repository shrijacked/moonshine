---
name: adding-a-migration
description: Adds a database migration to Moonshine as a pair of SQL scripts, and changes the record schemas, the second copy of the CRM tables and the tests that must follow. Use when adding or changing a table, a column or an index, when a start of the app refuses a database step, or when two branches took the same migration number.
paths:
  - "server/app/migrations/**"
  - "server/app/crm-copy/schema.ts"
  - "src/contracts/records.ts"
---

# Adding a migration

Every installation runs the pending scripts by itself at its next start, with nobody watching. So a script works on a database full of someone's people, or it changes nothing.

## Do you need one?

What a screen saves is usually a document: a row of `app_state`, `{ v, d }`, with one zod schema in `src/contracts/documents.ts`. A new field there needs no migration. A table is for rows the server searches, joins or counts.

## 1. The pair

Take the next number in `server/app/migrations/sql/` and write both files: `NNNN_what_it_is.up.sql` and `NNNN_what_it_is.down.sql`. The runner (`server/app/migrations/runner.ts`) refuses a half pair and a number used twice. If another branch merged your number first, rename yours.

**Never edit a script that has been merged.** The runner keeps a checksum of each applied file, and an installation whose file changed refuses to start. Write a new script.

The up file:

- starts with a comment: what it adds, why, and what it does to the rows already there;
- says `if not exists`, for a table, a column and an index;
- runs in one transaction and waits at most a few seconds for a lock. So no `create index concurrently`, and no rewrite of a big table in the same script as the change;
- gives a new column a default or leaves it nullable, and says what null means.

Names are `snake_case`, and each part of a column's name starts with a letter (`server/app/db/names.ts` says why).

The down file reverses it. It drops a column with `alter table <table> drop column <column>`, the form the runner can read: it refuses to drop a table or a column that still holds something. If going back loses data, say so in its first line, as `0010_email_opt_out.down.sql` does.

## 2. What must follow

| You changed | Change too |
|---|---|
| a table or column of a record | its schema in `src/contracts/records.ts`: one field per column |
| a new table that is no record | `EXCEPTIONS` in `src/contracts/probes/_records.ts`, with the reason |
| `app_state`, `file_opt_out` or a `crm_` table | the same change in `server/app/crm-copy/schema.ts`, which also makes those tables when the app starts: in the `create table`, as `alter table ... add column if not exists`, and in the row type above them |

## 3. The test

In `server/app/migrations/migrations.test.ts`:

- add your script and the tables it makes to `EXPECTED`, and a table that is no record to `NOT_RECORDS`;
- the tests of earlier scripts walk back with `down`, one script at a time, from the newest. Each of them now has yours to reverse first;
- add a test of your own: put a row in as it was before, run the script, and check what the row says now. Then reverse it.

```bash
DATABASE_URL=postgres://localhost:5432/postgres node --test server/app/migrations/migrations.test.ts src/contracts/probes/invariants.test.ts
```

## 4. On your own database

`node server/app/migrations/run.ts status`, then `up` or `down`, on the database `DATABASE_URL` names. The runner refuses a database on another machine unless `APP_MIGRATE_ALLOW_REMOTE=1`: an agent never sets that by itself.

In the pull request, say what an installation with data sees at its next start, and what going back loses.
