---
name: splitting-a-module
description: Takes a long Moonshine file apart into smaller ones that do the same as before. Covers finding the seam, the tests and checks that name the file, the baselines that do not move with the code, and a diff a reviewer can read. Use when someone asks to split, carve up or move code out of a file, or when the check file-lines fails because a file grew past its limit.
paths:
  - "scripts/code-rules-baseline.json"
---

# Splitting a module

A split moves code. The reviewer must be able to see from the diff that nothing else changed, so a bug you find on the way goes in its own pull request.

## 1. Pin what it does today

Find a test that runs the code you will move, not one that only names it. If there is none, write one first, of what the code does now, odd parts included.

## 2. Choose the seam

- Cut where the parts change for different reasons, not at a line number. Code that is always edited together stays together.
- The new file does not import from the old one while the old one imports from it. Move the value both need into a file of its own.
- Name the file after what it holds. `helpers.ts` and `utils.ts` fill up again.
- In `server/app/routes/`, a file without `routes` starts with `_`, or the router reports it as failed.
- A screen file does its work in the `start()` that `public/app/ui/main.ts` calls in the page's order. Do not let the new file work at import: it would run earlier than before. What only a click needs can come with `await import(...)`.

## 3. Find who names the old file

Imports are the easy half. Some tests and checks read a file as text, by its path:

```bash
git grep -n "screen-need.ts"
```

Look at the hits in `*.test.ts`, `scripts/check-policies.ts`, `docs/CONTRACT.md`, `knip.json`, `journeys/` and `scan/`. Point each to the file that holds the code now. Take most care with a test that says a text is **not** in the old file: it stays green after the move and checks nothing.

## 4. Move

- Move whole functions with their comments, unchanged and in the same order.
- Change the importers to the new path. Do not leave a line in the old file that only passes the name on.
- The header of each file says what is in it now.

## 5. The baselines

`scripts/code-rules-baseline.json`, `scripts/lint-baseline.json` and `scripts/types-baseline.json` allow an old file the findings it had. A new file is allowed none, so a finding that moves with the code must be fixed on the way. Put those fixes in a commit of their own.

The old file is then under its allowance, and the checks fail until the baselines say so:

```bash
node scripts/check-code-rules.ts --update
node scripts/check-lint.ts --update
```

They write lower counts only.

## 6. Show that it is a move

`git diff --color-moved=dimmed-zebra origin/main` greys out the lines that only moved. Read what is left, and say in the pull request which lines changed and why.
