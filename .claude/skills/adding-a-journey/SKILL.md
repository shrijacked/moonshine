---
name: adding-a-journey
description: Adds or repairs a click test (a journey) of Moonshine, which drives the real app in a headless browser on a scratch database. Lists every file a new journey number touches, how to plant its starting state and how to keep it from failing at random. Use when adding a screen, when a change moves what a person clicks, when a step prints FAIL J<number>#<step>, or when adding a seam test.
paths:
  - "journeys/**"
---

# Adding a journey

Read [the guide of the journey tests](../../../journeys/specs/README.md) first: how a spec is written, and what the runner hands it. This page holds what the guide leaves out.

## Is it a journey?

- A path a person takes through the screens: a journey.
- One more click on a path that is tested already: one more step of that journey. It costs far less than a new one, because each journey starts the app on a fresh database.
- A place where two parts meet: a seam, see [the seams](../../../journeys/seams/README.md). The public checks run only what `journeys/passing.json` names, so run the seam yourself when you change what it covers.
- A rule, a sum or a merge: a test file beside the code. It runs in a moment and names the fault better.

## The files of a new number

Copy `journeys/lib/example/example.spec.ts` to `journeys/specs/J<number>.spec.ts`, with the next free number. Then, in the same pull request:

1. `journeys/ids.json`: a range of record numbers above every other, of the same size.
2. `journeys/steps.json`: the number in `heads`, and the words of each step. Its note says a script makes it, from a list that is not in this repository: write the words by hand.
3. `docs/CONTRACT.md`, under "Rule: ids": the number in the line of the nearest group.
4. `journeys/passing.json`: the number, once the journey has passed whole. The list only grows; do not take a journey out to get a green check.

```bash
node journeys/lib/ids-check.ts
node scripts/check-policies.ts --rule ids
node --test scripts/journey-steps.test.ts
```

## Writing it

- Take `signIn` and `plant` from `partsOf(app)` (`journeys/lib/typed.ts`). `journeys/specs/J45.spec.ts` is a short one to copy from.
- Plant the starting state before the step. A step only does what a person would do.
- Find things as a person does: `getByRole`, `getByText`, a label. A class name changes with the look.
- Wait for what the page shows or what was stored (`expect(...)`, `expect.poll`), never for a length of time.
- Check the result where it counts: on the screen, and with `plant.sql` in the database when the step saved something.
- Give each `expect` a message that says what must hold. It is all a reader of the failed check sees.
- An outside service is a stand-in: `app.standIn.ai(...)` or `app.standIn.service(...)` (`journeys/lib/parts.ts`). No journey reaches a real one.

## Running it

```bash
pnpm exec playwright install chromium
DATABASE_URL=postgres://localhost:5432/postgres pnpm run journeys J45
```

Before you add it to the passing list, run it once more as on a slow machine, with `JOURNEYS_CPU_SLOW=4` before the same command: what fails there fails at random later. A failed run keeps a trace and a picture in the folder it prints.
