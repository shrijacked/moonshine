---
name: making-it-faster
description: Makes a slow part of Moonshine faster, with a number before and after. Covers the first load of a page, what loads at a click, loops of imports, database reads, and the time of the tests. Use when a screen, a route, a query, a build or a test is slow, when the test first-load fails, or when someone asks to optimise code or imports.
paths:
  - "public/app/first-load.test.ts"
  - "scripts/test-seconds.json"
---

# Making it faster

Measure, change one thing, measure again the same way. A change whose number does not move goes back out, however right it looked. Take three measurements: one is luck, on a laptop and on GitHub's machines alike.

## A page that opens slowly

`public/app/first-load.test.ts` holds what each page may fetch before it shows anything:

```bash
pnpm run build && node --test public/app/first-load.test.ts
```

- The build prints the size of every file. Start with the largest the page's `index.html` names.
- What only a click opens loads at the click: `const { open } = await import("./window.ts")`. `public/app/ui/import/open.ts` is the one to copy.
- One ordinary `import` of that file from a file of the first load brings it back whole. Look for it with `git grep -n "window.ts"`; an `import type` costs nothing.
- Import the function, not the folder: a file that hands on everything of its folder loads everything.
- Lower the number in the test once the page is lighter, so it stays so.

## A loop of imports

Files that import each other load together or not at all, so nothing in the loop can wait for a click. `pnpm run lint:dead` refuses a new loop. To open an old one, move what both files need into a third, or make one of the two imports an `import type`; then run `pnpm run lint:dead --prune-suppressions`.

## A slow answer from the server

Count the statements before you tune one. Most slow routes ask the same question once per line of a list.

- One statement for the whole list (`where id = any($1)`), not one per line.
- Reads that do not wait for each other go together: `await Promise.all([...])`.
- Only the columns the screen shows, and a limit. Long texts and JSON documents load when a line is opened.
- Then `explain (analyze, buffers) <the statement>` on a copy with many rows: on ten rows the database reads the whole table and is right to. The fake CRM of `server/app/crm-copy/tests/fake-crm.ts` makes as many as you ask for.
- An index is a migration ([adding a migration](../adding-a-migration/SKILL.md)). It costs every write a little, so show the plan before and after.

## A slow test

- Wait for what you expect, not for a time: a fixed wait is too long on most days and too short on one.
- Fill a database once for the file, and give each test lines of its own.
- Node waits for whatever a file leaves open. A file that ends long after its last test has a timer nobody clears (`.unref()` it) or a server nobody closes; about 20 files once waited 5 to 60 seconds for nothing.
- `scripts/test-seconds.json` and `journeys/seconds.json` only deal the files to machines. Each run prints its long files at the end: copy the numbers from there when they moved much. It makes no test faster.
- A test that runs at every change opens too much: `pnpm exec vp run --last-details` says which file made each test run.

## In the pull request

The number before, the number after, how you measured, and on what. Say what got slower, if anything did.
