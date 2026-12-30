/* "Find 25 more like these" (next.ts), on the page as a whole: the answers leave only when it is pressed, before anything is paid for, and the
   need's search runs again for people nobody found yet. Invented data only.
   Run: node --test public/app/ui/criteria/next.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { z } from "zod";
import { openPage } from "../tests/open-page.ts";

const ASK = { fields: { key: { inc: ["buyer"], groups: [["buyer"]] } } };
const found = (id: string, score: number, more: object = {}) => ({
  ...{
    who: `id:pdl-${id}`,
    id: `pdl-${id}`,
    mode: "real",
    status: "Found",
    s: 0,
    search: "Buyers",
    sx: 0,
    run: "run-1"
  },
  ...{ at: "2026-12-29T09:00:00.000Z", by: null, fit: { score, reason: `Invented reason for ${id}` } },
  ...more
});
await openPage({
  "x.needs": {
    v: "1.2",
    d: [{ uid: "need-1", need: "Buyer", client: "Invented", state: "running", own: [], closes: "", started: true }]
  },
  "x.searches": {
    v: "1.2",
    d: [
      { name: "Buyers", need: 0, src: "LinkedIn", ask: ASK, found: 3, run: { id: "run-1" } },
      { name: "Alike", need: 0, src: "LinkedIn", way: "similar", ask: ASK },
      { name: "Asks for nobody yet", need: 0, src: "LinkedIn", ask: { titles: [], yearsMin: null, fields: {} } },
      { name: "Written now", need: 0, src: "LinkedIn", draft: true, ask: ASK }
    ]
  }
});
const { APP } = await import("../../_kit/app.ts"),
  { APPSERVICE } = await import("../words.ts"),
  { data } = await import("../people/members.ts"),
  { O01NEEDPPL } = await import("../screen-need.ts"),
  { keepOnce } = await import("../searches/need-add.ts"),
  { pdlPerson } = await import("../searches/person.ts"),
  STATE = await import("./state.ts"),
  { findMore, huntOf, huntSaid } = await import("./next.ts");
Object.assign(APPSERVICE, { searchScores: true, searchFeedback: true });
const X = data(APP),
  n = X.needs[0];

/* the server: what each address was asked, in order, and the answers to give */
const Body = z.record(z.string(), z.unknown()),
  asked: [string, z.infer<typeof Body>][] = [],
  answers: { [address: string]: object[] } = {},
  plain = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const address = String(url).replace("/api/v3/", "");
  if (!/^(people-search\/|known-people)/.test(address)) return plain(url, init);
  asked.push([address, Body.parse(JSON.parse(String(init?.body ?? "{}")))]);
  const next = answers[address]?.shift();
  if (next instanceof Error) throw next;
  return next ? Response.json(next) : new Response("{}", { status: 503 });
};
const RUN = "people-search/run",
  TELL = "people-search/feedback";
const page = (ids: string[], status = "done", more: object = {}) => ({
  ...{ runId: "run-2", status, at: `at-${ids.join()}-${status}`, progress: { taken: ids.length } },
  people: ids.map(id => ({ id, name: `Invented ${id}`, fit: { score: 80, reason: `Invented reason for ${id}` } })),
  ...more
});
const spoken = (id: string) => STATE.C.calib?.of.one.person()?.reviewId === id;
/** a decision on the person who is up */
function decide(verdict: string, ...reasons: string[]) {
  const one = STATE.C.calib?.of.one;
  assert.ok(one);
  one.verdict(verdict);
  for (const r of reasons) one.reason(r);
  one.note("Their own words, which stay here");
  one.save();
}
const find = () => findMore(APP, X, n);
beforeEach(async () => {
  asked.length = 0;
  Object.assign(answers, {
    [TELL]: [{ ok: true }],
    [RUN]: [],
    "known-people": [{ total: 0, people: [], ruledOut: [] }]
  });
  for (const id of ["a", "b", "c", "known"])
    await keepOnce(APP, X, pdlPerson({ id, name: `Invented ${id}`, title: "Buyer" }, id), {});
  Object.assign(n, {
    added: [
      found("a", 90),
      found("b", 70),
      found("c", 50),
      found("known", 0, { fit: undefined, known: { by: null, on: null } })
    ],
    ...{ gone: [], reviews: undefined, reviewApplied: undefined }
  });
  Object.assign(X.searches[0], { found: 3, run: { id: "run-1" }, state: "Done" });
  for (const p of APP.P) Object.assign(p, { o01st: undefined, o01skip: undefined });
  X.open = n;
  STATE.C.need = n;
  STATE.calibrate(APP, X);
});

test("the people the search found are judged, the best first; one known before has no score to judge, and one selected or skipped was judged", () => {
  assert.equal(STATE.C.calib?.of.one.total(), 3);
  assert.ok(spoken("pdl-a"));
  O01NEEDPPL.set(APP.P.find(p => p.id === "pdl-a") ?? assert.fail(), 1);
  O01NEEDPPL.set(APP.P.find(p => p.id === "pdl-b") ?? assert.fail(), -1);
  STATE.calibrate(APP, X);
  assert.equal(STATE.C.calib?.of.one.total(), 1);
  assert.ok(spoken("pdl-c"));
});

test("nothing leaves before the press; then the answers go first, and the same search asks for 25 people nobody found yet", async () => {
  decide("yes", "Insurance");
  decide("no", "Dutch");
  decide("unsure", "Dutch");
  assert.equal(asked.length, 0);
  answers[RUN] = [page(["d", "e"])];
  await find();
  assert.deepEqual(
    asked.map(([address]) => address),
    [TELL, "known-people", RUN]
  );
  assert.deepEqual(asked[0][1], {
    people: [
      { id: "a", fits: true, about: ["Insurance"] },
      { id: "b", fits: false, about: ["Dutch"] }
    ]
  });
  const { key, ...run } = asked[2][1];
  assert.match(String(key), /^\w{8,}$/);
  assert.deepEqual(run, { criteria: ASK, max: 25, needId: "need-1", exclude: ["a", "b", "c", "known"] });
  const one = STATE.C.calib?.of.one;
  STATE.enter(APP);
  assert.deepEqual([one?.total(), one?.left(), n.reviewApplied], [5, 2, 3], "they wait to be judged");
  assert.deepEqual(X.searches[0].run, { id: "run-2", prev: ["run-1"] }, "its earlier people stay readable from it");
  assert.equal(X.searches[0].found, 5);
  assert.equal(huntSaid(huntOf(n) ?? assert.fail()), "2 new people joined this need.");
});

test("one selected or skipped since is told as the need says, with what mattered when both say the same", async () => {
  decide("yes", "Insurance");
  decide("no", "Dutch");
  const of = (id: string) => APP.P.find(p => p.id === id) ?? assert.fail();
  O01NEEDPPL.set(of("pdl-a"), 1);
  O01NEEDPPL.set(of("pdl-b"), 1);
  asked.length = 0;
  answers[TELL] = [{ ok: true }];
  answers[RUN] = [page(["d"])];
  await find();
  assert.deepEqual(asked[0][1], { people: [{ id: "a", fits: true, about: ["Insurance"] }] });
});

test("answers that do not arrive stop it before anything is paid for, and are told again by the next press", async () => {
  decide("yes", "Insurance");
  answers[TELL] = [{ ok: false }];
  await find();
  assert.deepEqual(
    asked.map(([address]) => address),
    [TELL]
  );
  assert.match(huntSaid(huntOf(n) ?? assert.fail()), /did not take your answers\. Nothing was searched\.$/);
  answers[TELL] = [{ ok: true }];
  answers[RUN] = [page(["d"])];
  await find();
  assert.deepEqual(asked[1], asked[0]);
});

test("what is judged while the answers are on their way is kept, and told by the next press", async () => {
  decide("yes", "Insurance");
  answers[TELL] = [{ ok: false }];
  const press = find();
  STATE.calibrate(APP, X); /* closed, and opened again */
  decide("no", "Dutch");
  await press;
  assert.deepEqual([n.reviews?.map(r => r.verdict), n.reviewApplied], [["yes", "no"], 0]);
});

test("a search whose answer was lost is asked again as the same one, so nobody is paid for twice", async () => {
  answers[RUN] = [new TypeError("the connection is lost"), page(["d"]), page(["e"])];
  await find();
  await find();
  await find();
  const keys = asked.filter(([address]) => address === RUN).map(([, body]) => body.key);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2], "the next press is another search");
});

test("one press runs one search, and one that has to wait is read when the people search says so", async () => {
  answers[RUN] = [
    page([], "running", { waiting: true, retryAt: new Date(Date.now() - 1000).toISOString() }),
    page(["d"], "running"),
    page(["e"], "done", { progress: { taken: 2, ruledOut: [{ why: "invented", n: 1 }] } })
  ];
  const first = find();
  assert.equal(
    huntSaid(huntOf(n) ?? assert.fail()),
    `${APPSERVICE.searchCap} is searching. This can take a few minutes.`
  );
  await Promise.all([first, find()]);
  assert.deepEqual(
    asked.filter(([address]) => address === RUN).map(([, body]) => body.runId),
    [undefined, "run-2", "run-2"]
  );
  assert.equal(
    huntSaid(huntOf(n) ?? assert.fail()),
    "2 new people joined this need. 1 person was left out by your team's rules of contact."
  );
});

test("a search that finds nobody new, or fails, says so and what to do", () => {
  const run = { busy: false, found: 0, ruled: 0, err: "", key: "" };
  assert.match(huntSaid(run), /found nobody new\. Loosen the criteria of the search to find more\.$/);
  assert.equal(huntSaid({ ...run, busy: true, found: 12 }), "12 found so far.");
  assert.equal(huntSaid({ ...run, err: "No credits left." }), "No credits left.");
  assert.equal(huntSaid({ ...run, err: "It stopped", found: 1 }), "It stopped. 1 new person joined this need.");
});
