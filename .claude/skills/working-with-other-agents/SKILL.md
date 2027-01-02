---
name: working-with-other-agents
description: Shares work on Moonshine between several coding agents, or several sessions, on one machine without one undoing or misleading another. Covers when a second agent pays off, a folder for each, the brief, heavy commands one at a time, the review by an agent that did not write the code, and putting the work together. Use when a task is split over agents, when a subagent is started or its answer comes back, or when someone else works in the same checkout.
---

# Working with other agents

## When it pays off

Parts that do not wait for each other and do not edit the same files: a look through many files, several separate fixes, a review by fresh eyes. A job of a few commands is faster done yourself, because a brief and an answer each lose detail.

## A folder for each

Two agents in one checkout move files under each other. Each gets a worktree and a branch of its own:

```bash
git fetch origin
git ls-remote --heads origin <branch>       # must print nothing: the name is free
git worktree add -b <branch> ../<folder> origin/main
cd ../<folder> && pnpm install --frozen-lockfile
```

- Do not switch branches in a folder someone else uses.
- No `git stash`: all worktrees share one list, so a `pop` can bring in another agent's work. Commit on your branch, or copy the file aside.
- Each uses a database of its own. Two apps on one `DATABASE_URL` apply their migrations to the same tables.
- Before you remove a worktree, read `git status` in it: what is not committed is gone with it.

## The brief

The agent knows only what you write. Say what the result is for, which files to read first, what you already ruled out, which files it may change and which command proves it is done. Say that it does not push, merge or start agents of its own. If you cannot write that down, the task is not clear enough yet to hand over.

Do not tell it what you expect it to find: it will find it.

## The machine

Reading in parallel costs nothing. `pnpm run test:all`, `pnpm run journeys` and a build each fill the processors: one at a time on a laptop, whoever starts it. Tests with a time limit fail when two of these run together, and that failure says nothing about the code.

## The answer

An agent reports a mistake in the same sure voice as a finding. Before you build on an answer, open the line it names, or run the test it says passes. "Nothing found" counts only with the command that was run.

## The review

Ask an agent that did not write the change. Give it the diff and this repository's rules, not your reasons and not your doubts. Ask for what breaks, with the input that breaks it. Then check each finding against the code: fix the real ones, and say why the others are not.

## Putting it together

One agent owns the result. It takes the parts in one after the other, runs the tests of each again after it is in, and reads the whole diff once: two parts that are each right can still do the same thing twice.
