---
name: writing-a-test
description: Tests Moonshine's code with Node's own test runner. Covers where a test file goes so that the checks run it, the scratch database, the stand-ins for outside services and how to draw a screen without a browser. Use when a *.test.ts file is added or edited, when a bug is fixed (its test comes first), or when a test passes alone and fails beside others.
paths:
  - "**/*.test.ts"
  - "server/app/db/test-server.ts"
  - "server/app/db/fake-database.ts"
  - "public/app/ui/tests/open-page.ts"
---

# Writing a test

A test is worth the bug it would catch. For a fix, write it first and watch it fail on the old code: a test that never failed proves nothing.

## Where it goes

Beside the code: `x.test.ts` next to `x.ts`, or in the `tests/` folder next to it. Add to the file that already tests the module before you start a second one.

The checks run the folders `scripts/lib/test-tasks.ts` names, and `.github/tests/`. A test file anywhere else runs nowhere, and `.github/tests/workflows.test.ts` fails on it. `pnpm test` is the short list: no database, no browser.

## How it is written

- `import { test } from "node:test"` and `import assert from "node:assert/strict"`. No other test library.
- The first lines say what the test protects, that its data is invented, and how to run it: `Run: node --test <path>`.
- The name of a test is a sentence that says what holds: "a search offers the same town once".
- Check what came out: the row, the answer, the words on the screen. A test that only checks that its own stand-in was called proves the stand-in.
- Pass the clock and the waiting time in (`now`, a number of milliseconds), and give the test a fixed one. Do not sleep.
- In a test file a parameter needs no written type (`tsconfig.tests.json`). No cast and no `any` still hold.

## Pick the lightest way that can see the bug

| You test | Use | Example |
|---|---|---|
| a function | call it | `connectors/_lib/linkedin.test.ts` |
| code that asks the database, but not the SQL itself | `fakeDatabase` of `server/app/db/fake-database.ts` | `server/app/schedule/tests/messaging-events.test.ts` |
| the SQL | a scratch database | `server/app/routes/v3/crm-company.test.ts` |
| a route | its `routes` entry, called with a small `ctx` | `server/app/routes/v3/crm-company.test.ts` |
| what a route refuses | a line in the tables | `server/app/routes/body.test.ts` |
| a connector | `pnpm run test:connector <kind> <name>`, then a `fetch` of your own | [write a connector](../../../docs/guides/write-a-connector.md) |
| a `.tsx` part of a screen | `scripts/lib/load-tsx.ts`, then `await import(...)` | `public/app/ui/client/record.test.ts` |
| a whole page with its stored documents | `openPage`, once per file | `public/app/ui/known.test.ts` |
| a path a person clicks through | a journey, not a test file | the skill `adding-a-journey` |

## The scratch database

`DATABASE_URL` only names the server (`server/app/db/test-server.ts`). The file makes its own database there and drops it in `after`, also when a test failed. Put the process id in its name, because test files run side by side: `ms_scratch_<what>_${process.pid}`. `testScratchDb` of `journeys/lib/scratch-db.ts` does both, and clears what a stopped run left. Never write to the database `DATABASE_URL` itself names.

## Data

- Names are plainly made up (`sample/invented-names.json` holds a list); addresses use `example.com`, `example.org` or `example.net`. `node scripts/check-invented.ts <folder>` checks the recorded replies of a connector.
- A made-up key holds the word `invented`, or the secret scanner stops the pull request.
- No test reaches the network. Give the code a `fetch` that answers what the test holds, and throws on anything else.

## Run it

```bash
node --test server/app/routes/body.test.ts
node --test --test-name-pattern="a few words of its name" server/app/routes/body.test.ts
DATABASE_URL=postgres://localhost:5432/postgres node --test server/app/routes/v3/crm-company.test.ts
```

A test that reads the built screens (`dist/`) needs `pnpm run build` once before it.
