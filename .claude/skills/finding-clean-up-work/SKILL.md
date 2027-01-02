---
name: finding-clean-up-work
description: Finds the clean-up in Moonshine that is worth doing, and reports it without changing code. Covers ranking files by how often they change and how long they are, the lists of old findings the checks keep, trying to prove each candidate wrong, and the shape of the report. Use when someone asks what to clean up or simplify, where the technical debt is, which file to split first, or for a look at the quality of the code. Not for the review of one change, nor for splitting a file already chosen.
---

# Finding clean-up work

The answer is a short ranked list of changes, each with its proof. "This file is long" is not one: a long file that nobody edits costs nothing.

## 1. Let tools name the candidates

Work on `origin/main`, in a worktree of its own. Files that change often and are long, the highest first (score, changes, file):

```bash
git log origin/main --since=90.days --no-merges --name-only --format= -- '*.ts' '*.tsx' | sort | uniq -c |
  while read -r n f; do [ -f "$f" ] && echo "$((n * $(wc -l < "$f") / 1000)) $n $f"; done | sort -rn | head -20
```

The checks keep lists of what was there before the rule came:

| List | What it names |
|---|---|
| `scripts/code-rules-baseline.json` | casts, loose types and files past their limit |
| `scripts/types-baseline.json` | errors of the type check |
| `scripts/knip-baseline.json` | loops of imports |
| `scripts/knip-shipped-baseline.json` | code only tests use |
| `scripts/copies-baseline.json` | code that is there twice |

A candidate comes from one of these, not from a file you happened to open. Take the ones high in the first list: clean-up pays where people work. Open four or five, not forty.

## 2. Gather the proof of each

- Its numbers: score, changes, lines, findings.
- The bugs fixed there: `git log --since=90.days --oneline -- <file>`. Three fixes of one kind are the best reason there is.
- Who works on it now: the files of the open pull requests. A split under someone's open change costs them a rebase.
- The test that would notice a mistake. If there is none, writing it is the first step of the change.
- The change itself, with the functions it moves or removes, and about how many lines.

## 3. Try to prove it wrong

Read every caller, or have an agent that has not seen your reasons do it. Drop a candidate when

- something outside the imports uses it: a path in `package.json`, a workflow, a page's HTML, a connector found by its folder;
- the two copies are alike today and change for different reasons;
- the change would only move the lines.

## 4. Report

For each, at most five: the file, the problem in one line, the proof, the change, its size and its risk. Then what you dropped and why, so nobody looks there again. Change nothing until someone picks from the list; each pick is a pull request of its own.
