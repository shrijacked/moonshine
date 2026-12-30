/* The first run of a new need is read a page at a time, and says how it stands (run.ts). Invented people only.
   Run: node --test public/app/ui/newneed/run.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";

const plain = { addEventListener() {}, body: { dataset: {} } };
const answers: object[] = [],
  asked: string[] = [];
for (const [name, value] of Object.entries({
  window: plain,
  document: plain,
  location: { search: "?nostore=1" },
  fetch: async (_url: string, init: { body: string }) => {
    asked.push(init.body);
    return Response.json(answers.shift() ?? {});
  }
}))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const words = await import("../words.ts"),
  { ranOn, runSaid, runsFirst } = await import("./run.ts"),
  { pages } = await import("../searches/need-run.ts"),
  STATE = await import("./state.ts"),
  { S } = STATE,
  { readSearchForm } = await import("./search.ts"),
  { keepOnce } = await import("../searches/need-add.ts"),
  { pdlPerson } = await import("../searches/person.ts");

const page = (n: number, status: string, more: object = {}) => ({
  ...{ runId: "run-invented", status, at: `2026-12-01T09:00:0${n}.000Z` },
  people: [{ id: `inv-${n}`, name: `Invented Person ${n}` }],
  ...more
});
/** the people each answer brought, in the order the need gets them */
async function read(first: Parameters<typeof pages>[0], ...rest: object[]) {
  answers.splice(0, answers.length, ...rest);
  asked.length = 0;
  const got: (string | undefined)[] = [];
  for await (const a of pages(first)) got.push(...(a.people ?? []).map(p => p.name));
  return got;
}

test("a run is read to its end, one page a request, each page handed on before the next is asked", async () => {
  const names = await read(page(1, "running"), page(2, "running"), page(3, "done"));
  assert.deepEqual(names, ["Invented Person 1", "Invented Person 2", "Invented Person 3"]);
  assert.deepEqual(asked, [JSON.stringify({ runId: "run-invented" }), JSON.stringify({ runId: "run-invented" })]);
});

test("a run that waits, or that another request reads, is left to the server", async () => {
  assert.equal((await read(page(1, "running", { waiting: true }))).length, 1);
  assert.equal(asked.length, 0);
  assert.equal((await read(page(1, "running"), page(1, "running", { people: [] }))).length, 1);
  assert.equal(asked.length, 1);
});

test("the first search says it runs only while pages are read; ended, it says how many it found and what to do next", () => {
  const run = (o: object) => runSaid({ busy: false, source: "invented", found: 0, err: null, ...o });
  words.start();
  const on = ranOn("invented");
  assert.deepEqual(run({ found: 25, reading: true }), {
    state: "Running",
    text: `The first search runs on ${on}: 25 found so far. They show under People on the need.`
  });
  assert.deepEqual(run({ found: 40 }), {
    state: "Done",
    text: `The first search on ${on} is done: 40 found. They show under People on the need.`
  });
  assert.deepEqual(run({ found: 0 }), {
    state: "Done",
    text: `The first search on ${on} is done: nobody found. Open the search, loosen its criteria and run it again.`
  });
  assert.deepEqual(
    runSaid({ busy: false, source: "invented", found: 0, err: null }, true),
    {
      state: "Done",
      text: `The first search on ${on} found nobody new. The people below are not from this search.`
    },
    "never nobody found alone, above a list of people"
  );
  assert.equal(
    runSaid({ busy: false, source: "invented", found: 0, err: null, ruled: 2 }, true).text,
    `The first search on ${on} found nobody new to contact. 2 people were left out by your team's rules of contact. The people below are not from this search.`
  );
  assert.deepEqual(run({ found: 25, left: true }), {
    state: "Not finished",
    text: `The first search on ${on} is not finished: 25 found so far. Open the search to read the rest.`
  });
  assert.deepEqual(run({ found: 25, err: "The people search did not answer." }), {
    state: "Stopped",
    text: `The first search on ${on} stopped: The people search did not answer. 25 found. Open the search to run it again.`
  });
  assert.equal(run({ busy: true, source: "" }).state, "Starting");
  assert.equal(run({ source: "", err: "No answer." }).state, "Not run");
});

test("a first search runs only now, on a people search that is ready: the last button promises no other", () => {
  Object.assign(S, { first: "now", src: new Set(["LinkedIn", "CRM"]), srch: null });
  assert.equal(runsFirst(), false, "nobody is asked for: the people search would refuse it");
  S.srch = readSearchForm({ keywords: [{ concept: "Crane", en: ["crane"] }] });
  assert.equal(runsFirst(), true);
  assert.equal(runsFirst(true), false, "no people search is ready: a CRM alone runs nothing");
  S.first = "tomorrow";
  assert.equal(runsFirst(), false, "it runs tomorrow");
  S.first = "now";
  S.src.delete("LinkedIn");
  assert.equal(runsFirst(), false, "only the CRM is searched");
});

test("where the people search scores its people, the first search takes 25 and the calibration comes after it", () => {
  const form = () => [STATE.most(), STATE.steps().map(s => s.id), STATE.stepOf("schedule")];
  STATE.restart();
  words.start();
  assert.deepEqual(form(), [100, ["start", "jd", "criteria", "calibrate", "schedule", "done"], 4]);
  words.APPSERVICE.searchScores = true;
  assert.deepEqual(form(), [25, ["start", "jd", "criteria", "schedule", "done"], 3], "a draft begun before it too");
  S.most = 40;
  assert.equal(STATE.most(), 40, "the recruiter's own number stays");
  words.start();
});

test("a person a search finds again is the one kept before, under either id, and one kept without an address is read again", async () => {
  const found = pdlPerson(
      { id: "inv-1", name: "Invented Person", linkedin: "linkedin.com/in/invented-person", years: 7 },
      0
    ),
    kept: { id: string; linkedin?: string }[] = [],
    X = JSON.parse("{}"),
    K = (...P: object[]) => JSON.parse(JSON.stringify({ P }));
  X.keepFound = async (p: { id: string }) => {
    kept.push(p);
    return p;
  };
  for (const id of ["inv-1", "pdl-inv-1"]) await keepOnce(K({ id, xf: 1, pdl: true }), X, found, {});
  await keepOnce(K(), X, found, {});
  assert.deepEqual(
    kept.map(p => [p.id, p.linkedin]),
    ["inv-1", "pdl-inv-1", "pdl-inv-1"].map(id => [id, "https://linkedin.com/in/invented-person"])
  );
  const own = await keepOnce(K({ id: "own-1", roster: "inv-1" }), X, found, {});
  assert.deepEqual([own?.id, kept.length], ["own-1", 3], "a person of the agency is never kept twice");
});
