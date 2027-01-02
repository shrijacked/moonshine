# Journey tests (journeys/specs)

One file per journey of journeys/steps.json: `J<number>.spec.ts` (for example `J7.spec.ts` is journey J7). The runner `journeys/run.ts` reads every `*.spec.ts` of this folder and of journeys/seams, starts the app on a scratch database, runs the files on the public Playwright test runner and names the step that fails.

## Write one

Copy `journeys/lib/example/example.spec.ts` to `journeys/specs/J<number>.spec.ts`.

```
import { test, expect, step } from "../lib/journey.ts";

test("J7: <the journey's name>", async ({ page, app, ids, plant, repoCopy }) => {
  await step("J7#1", async () => { ... });        // the words are the step's words in journeys/steps.json
  await step("J7#2", "own words", async () => { ... });   // or give them
});
```

- A step is named `<journey>#<number>`, its id in journeys/steps.json. A failing step prints `FAIL J7#2 <words>`, then the journey number, the step number, the file and line, and the assertion.
- Give every `expect` a message that says what must hold: it is printed as the assertion.
- `page` opens the app on its address: `await page.goto("/app/ui/index.html")`. The database holds the sample agency and nobody is signed in: `await app.signIn(page, "R1")` signs in a test person of `journeys/lib/signin.ts`.
- `ids.next()` gives the next record number of this file's range (journeys/ids.json); `ids.text("need")` gives `need-<number>`. Two files never get the same number.
- `plant` sets a step's starting state on the scratch database before the step: `plant.state(key, document)`, `plant.rows(table, [row])`, `plant.sql(text, params)` to read what is stored, `plant.roster()` for the invented people of sample/roster.json (it fails, naming the missing file, until that file exists).
- `repoCopy()` gives a terminal step a fresh temporary copy of the repository; what the step changes there never reaches the working tree.
- Record data is invented data only, from sample/invented-names.json.

## Run

```
node journeys/run.ts J7                       one journey
node journeys/run.ts                          every journey and seam
node journeys/run.ts journeys/specs/J7.spec.ts
node journeys/run.ts --list                   only lists the spec files it would run (no app, no database)
pnpm exec playwright install chromium          the browser a journey run launches
node journeys/run.ts journeys/lib/example     the worked example
```

`journeys/seconds.json` holds how long each journey takes; the public checks deal the journeys to machines by it. A new journey needs no line there, and a run prints the seconds of its own at its end. One machine runs one journey at a time: three at once took each of them more than twice as long, and the slow ones ran out of time.

A run starts at once. On a machine several people share, `JOURNEYS_SLOT_SCRIPT` can name a script that hands out places, and the runner waits for one.

Settings: `DATABASE_URL` or `JOURNEYS_ADMIN_URL` (a database on this machine; used only to create and drop the run's scratch database, named `JOURNEYS_DB_PREFIX` + a time stamp + the process number), `JOURNEYS_PORT`, `JOURNEYS_OUT` (the folder of the run folders: server log, results.json, sql-errors.json, traces), `JOURNEYS_KEEP=1`, `JOURNEYS_CHROMIUM`. The head of journeys/run.ts lists them all.
