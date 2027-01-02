/* A run of the people search whose server goes away between two pages: the screen reads what the server kept, then asks it to go on.
   Run: node --test public/app/ui/searches/run.test.ts */

import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { shared } from "../shared.ts";
import { start } from "../words.ts";
import { data, HELD, HERE, R } from "./base.ts";
import { model } from "./model.ts";
import { runToNeed } from "./need-add.ts";
import { nextOf, stateOf } from "./overview.ts";
import { askPDL } from "./run.ts";
import { addRunPeople, loadRun, runStop } from "./run-more.ts";
import { startRun, timing } from "./timer.ts";
import { enter, isGoing } from "./visit.ts";
import { missText } from "./why.ts";

/* the few parts of a page's object that a test needs */
const part = v => v;
/** a page that shows motion, with the people search on */
const moving = () =>
  Object.assign(globalThis, {
    window: { __appPdlAsk: true },
    location: { search: "?nopdl=1" },
    document: { documentElement: { classList: { contains: () => false } }, body: { dataset: {} } }
  });
const person = (n: number) => ({ id: `p${n}`, name: `Person ${n}`, positions: [], education: [] });

test("a connection lost between two pages: the run is asked to go on, and nobody is listed twice or missed", async () => {
  /* the names of the steps, which the line that ends a run says */
  start();
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  /* the server: three pages of two people; the second ask is refused, the third finds the run held by another request, which then reads
     a page this screen never got */
  const kept = { at: "t1", taken: 2 };
  let posts = 0;
  const run = (from: number, to: number) => ({
    runId: "run-1",
    status: kept.taken < 6 ? "running" : "done",
    at: kept.at,
    from,
    progress: { taken: kept.taken, total: 6, done: kept.taken >= 6, pages: 1 },
    people: Array.from({ length: to - from }, (_, i) => person(from + i))
  });
  mock.method(globalThis, "fetch", async (url: string, init?: { method?: string }) => {
    const ok = (body: object) => ({ ok: true, status: 200, json: async () => body });
    if (init?.method !== "POST") return ok(run(Number(new URL(url, "http://x").searchParams.get("from")), kept.taken));
    posts++;
    if (posts === 1) return ok(run(0, 2));
    if (posts === 2) throw new TypeError("fetch failed");
    if (posts === 3) return ok(run(2, 2));
    if (posts === 4) Object.assign(kept, { at: "t2", taken: 4 });
    const from = kept.taken;
    Object.assign(kept, { at: `t${posts}`, taken: 6 });
    return ok(run(from, 6));
  });
  const S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, runKey: "" }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} }),
    X = part({ searches: [{}], real: true, groups: [], count: () => 1, save() {}, critOK: () => false, open: null });
  shared.O01 = part(() => X);
  HELD.m = part({ n: 1, L: [S] });
  R.run = part({ s: 0, read: 0, tot: 1 });
  askPDL(K, 0);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 30; j++) await Promise.resolve();
    mock.timers.tick(3000);
  }
  mock.timers.reset();
  S.o01skCancel?.(); /* a run that never ends asks nothing more once the test is over */
  assert.deepEqual(
    S.people.map(p => p.id.replace(/^pdl-/, "")),
    ["p0", "p1", "p2", "p3", "p4", "p5"]
  );
  assert.equal(S.state, "Done");
});

test("the list of searches is made again while a run is asked: the run goes on in its own search", async t => {
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  let answer = (_: object) => {};
  mock.method(globalThis, "fetch", () => new Promise(ok => (answer = ok)));
  const at = "2026-12-01T09:00:00.000Z",
    searches = [{ name: "Planners", src: "LinkedIn", at, f: { rep: "once" } }],
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  Object.assign(data(K), { searches, count: (l: unknown[]) => l.length }); /* the page reads its document once */
  HELD.m = undefined;
  const S = model(K).L[0];
  t.after(() => S.o01skCancel?.());
  R.run = part({ s: 0, read: 0, tot: 1 });
  askPDL(K, 0);
  searches.push({ name: "A colleague's", src: "LinkedIn", at, f: { rep: "once" } });
  assert.equal(model(K).L.length, 2);
  const body = {
    runId: "run-2",
    status: "done",
    at: "t1",
    progress: { taken: 1, total: 1, done: true },
    people: [person(1)]
  };
  answer({ ok: true, status: 200, json: async () => body });
  for (let j = 0; j < 30; j++) await Promise.resolve();
  assert.equal(model(K).L[0].people.length, 1);
  assert.equal(model(K).L[0].state, "Done");
});

test("a page opened again on a run that goes on: an answer lost, or a run another request holds, is read again until it ends", async () => {
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const kept = { at: "t1", taken: 1 };
  let asks = 0;
  const run = (from: number) => ({
    runId: "run-3",
    status: kept.taken < 4 ? "running" : "done",
    at: kept.at,
    from,
    progress: { taken: kept.taken, total: 4, done: kept.taken >= 4, pages: 1 },
    people: Array.from({ length: kept.taken - from }, (_, i) => person(from + i))
  });
  mock.method(globalThis, "fetch", async (url: string, init?: { method?: string }) => {
    const ok = (body: object) => ({ ok: true, status: 200, json: async () => body });
    asks++;
    if (asks === 1) return { ok: false, status: 502, json: async () => ({}) };
    if (asks === 3) throw new TypeError("fetch failed");
    if (init?.method !== "POST") return ok(run(Number(new URL(url, "http://x").searchParams.get("from"))));
    if (asks === 5)
      return ok({ ...run(kept.taken), people: [] }); /* held by another request, which reads one more person */
    const from = asks === 7 ? kept.taken + 1 : kept.taken;
    Object.assign(kept, { at: `t${asks}`, taken: from + 1 });
    return ok(run(from));
  });
  const S = part({ k: "x0", at: 0, people: [], crit: [], state: "Running", run: { id: "run-3", status: "running" } }),
    /* the draw that follows the first people starts the read-out of the rows, as visit.ts does */
    K = part({
      P: [],
      redraw: () => (R.run = part({ s: 0, read: 0, tot: 9 })),
      state: () => "one",
      view: "o01-searches",
      toast() {}
    });
  const stored = part({});
  Object.assign(data(K), { searches: [stored], count: () => 1 });
  HELD.m = part({ n: 1, L: [S] });
  R.run = null;
  HERE.on = true;
  loadRun(K, 0);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 40; j++) await Promise.resolve();
    mock.timers.tick(3000);
  }
  mock.timers.reset();
  assert.deepEqual(
    S.people.map(p => p.id.replace(/^pdl-/, "")),
    ["p0", "p1", "p2", "p3"]
  );
  assert.deepEqual([S.state, stored.state, stored.found], ["Done", "Done", 4]);
  assert.ok(asks < 14, `it waits between two asks: ${asks}`);
});

test("a found person whose record could not be saved is tried again until it is, and no longer", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const K = part({ P: [], redraw() {} }),
    S = part({ k: "x0", at: 0, name: "Planners", people: [1, 2].map(n => ({ ...person(n), pdl: true })) }),
    tried: string[] = [];
  HELD.m = part({ n: 1, L: [S], real: true });
  Object.assign(data(K), {
    searches: [{ need: 0 }],
    needs: [{ id: "n1", added: [] }],
    count: () => 1,
    keepFound: async (p: { id: string }) => {
      tried.push(p.id);
      return p.id === "p2" && tried.length < 4 ? null : { ...p, xf: true };
    }
  });
  runToNeed(K, 0, part([{ id: "p1" }, { id: "p2" }]));
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 10; j++) await Promise.resolve();
    mock.timers.tick(3000);
  }
  mock.timers.reset();
  assert.deepEqual(tried, ["p1", "p2", "p2", "p2"]);
});

test("a run leaves out everybody its need holds, and says that nobody is new; what the run before it answered is gone at once", async t => {
  const asked: { exclude?: string[] }[] = [];
  let answer = (_: object) => {};
  mock.method(globalThis, "fetch", (_url: string, init?: { body?: string }) => {
    asked.push(JSON.parse(init?.body ?? "{}"));
    return new Promise(ok => (answer = ok));
  });
  const S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, runKey: "", pdlMiss: { t: "run", msg: "Old." } }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  Object.assign(data(K), {
    searches: [{ name: "Planners", need: 0 }],
    needs: [{ added: [{ id: "pdl-per_1" }, { id: "pdl-per_2" }, { id: "crm-4" }, "app-3"], gone: ["id:pdl-per_2"] }],
    count: () => 1
  });
  HELD.m = part({ n: 1, L: [S] });
  t.after(() => S.o01skCancel?.());
  R.run = part({ s: 0, read: 0, tot: 1 });
  askPDL(K, 0);
  assert.equal(S.pdlMiss, null);
  assert.deepEqual(asked[0].exclude, ["per_1", "per_2"]);
  const body = { runId: "run-5", status: "done", at: "t1", source: "invented", notSearched: [], people: [] };
  answer({ ok: true, status: 200, json: async () => ({ ...body, progress: { taken: 0, total: 0, done: true } }) });
  for (let j = 0; j < 30; j++) await Promise.resolve();
  assert.equal(missText(S.pdlMiss), "No new person: the people search has nobody else with these criteria.");
});

test("a search that failed, was stopped or has not run says so, not that it is scheduled", () => {
  R.run = null;
  const K = part({}),
    f = { rep: "day", n: 1, at: "07:00" };
  Object.assign(data(K), { searches: [], needs: [] });
  assert.deepEqual(
    ["Failed", "Stopped", "Not run yet", "Scheduled"].map(state => stateOf(K, part({ state, f }), 0).label),
    ["Failed", "Stopped", "Not run yet", "Scheduled"]
  );
});

test("a search its need stopped, or booked for a time that is past, does not say it is scheduled or runs again", () => {
  start();
  R.run = null;
  const K = part({}),
    daily = { rep: "day", n: 1, at: "07:00" },
    past = { rep: "once", n: 1, at: "07:00", date: "2020-01-06" },
    of = (need: object, f: object, last = "2020-01-06T07:00:00Z") => {
      Object.assign(data(K), { searches: [{ need: 0 }], needs: [need] });
      const S = part({ at: 0, state: "Scheduled", f, last });
      return [stateOf(K, S, 0).label, nextOf(K, S)];
    };
  assert.equal(of({ state: "running" }, daily)[0], "Scheduled");
  assert.notEqual(of({ state: "running" }, daily)[1], "None");
  assert.deepEqual(of({ state: "paused" }, daily), ["Need paused", "None"]);
  assert.deepEqual(of({ state: "closed" }, daily), ["Need closed", "None"]);
  const late = { state: "running", closes: "2020-01-06" };
  assert.equal(of(late, daily)[0], "Scheduled", "it goes on past the closing day unless told to stop there");
  assert.deepEqual(of(late, { ...daily, until: "close" }), ["Past the closing day", "None"]);
  assert.deepEqual(of({ state: "running" }, past), ["Done", "None"]);
  assert.deepEqual(of({ state: "running" }, past, "Not run yet"), ["Not run yet", "None"]);
});

test("Read more takes no more at once than the search may take in a run, and leaves that limit as it was for the next runs", async t => {
  /* no answer comes, and the screen's wait for one would keep this file running */
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const asked: { runId?: string; max?: number }[] = [];
  mock.method(globalThis, "fetch", async (_url: string, init?: { body?: string }) => {
    asked.push(JSON.parse(init?.body ?? "{}"));
    return new Promise(() => {});
  });
  const stored = { name: "Planners", need: 0, max: 6 },
    S = part({
      ...{ k: "x0", at: 0, people: [1, 2, 3, 4, 5, 6].map(person), crit: [], hasF: false, runKey: "", max: 6 },
      ...{ runId: "run-4", runP: { taken: 6, found: null, done: true, more: true } }
    }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  Object.assign(data(K), { searches: [stored], count: () => 1 });
  HELD.m = part({ n: 1, L: [S] });
  t.after(() => S.o01skCancel?.());
  R.run = part({ s: 0, read: 0, tot: 1 });
  askPDL(K, 0, true);
  for (let j = 0; j < 30; j++) await Promise.resolve();
  assert.deepEqual(asked, [{ runId: "run-4", max: 12 }]);
  assert.deepEqual([S.max, stored.max], [6, 6]);
});

test("the search just started is the one that opens and runs, also when another one was open before", () => {
  Object.assign(globalThis, { location: { search: "?view=o01-searches&s=1" } });
  const at = "2026-12-01T09:00:00.000Z",
    searches = ["Planners", "Business analysts"].map(name => ({ name, src: "LinkedIn", at, f: { rep: "once" } })),
    K = part({ P: [], state: () => "one", arg: () => null });
  Object.assign(data(K), { searches, count: (l: unknown[]) => l.length });
  HELD.m = undefined;
  /* the page was left with the first search open, and its code is there: it is drawn first in the state it was left in */
  Object.assign(R, { init: true, last: "one", sel: 0, go: null, goAt: 1 });
  enter(K, "one");
  assert.deepEqual([R.sel, R.go, R.goAt], [1, 1, null]);
  Object.assign(R, { sel: null, go: null, last: "" });
});

test("a draft launched while a run is read moves every later search one place: the people still go to the search that ran", async () => {
  Object.assign(globalThis, { window: { __appPdlAsk: true }, location: { search: "?nopdl=1" } });
  const gate: { open?: () => void } = {};
  mock.method(globalThis, "fetch", async () => {
    await new Promise<void>(r => {
      gate.open = r;
    });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        runId: "run-9",
        status: "done",
        at: "t1",
        from: 0,
        progress: { taken: 1, total: 1, done: true },
        people: [person(1)]
      })
    };
  });
  const mine = part({ k: "x1", at: 1, people: [], crit: [], hasF: false, run: { id: "run-9" } }),
    launched = part({ k: "x0", at: 0, people: [], crit: [], hasF: false }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} }),
    X = part({ searches: [{}], real: true, groups: [], count: () => 1, save() {}, critOK: () => false, open: null });
  shared.O01 = part(() => X);
  /* the list counts as current, so nothing makes it again but this test */
  const n = data(K).count(data(K).searches);
  HELD.m = part({ n, L: [mine] });
  loadRun(K, 0);
  for (let j = 0; j < 5; j++) await Promise.resolve();
  HELD.m = part({ n, L: [launched, mine] });
  gate.open?.();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(launched.people.length, 0, "the launched need's search is not given people it did not run");
  assert.equal(mine.people.length, 1, "the search that ran has them");
});

test("the day a person was found stays theirs when the search runs again", async () => {
  const S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, runP: { taken: 1, total: 1 } }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  const n = data(K).count(data(K).searches);
  HELD.m = part({ n, L: [S] });
  addRunPeople(K, 0, part([person(7)]), false, "r1");
  const first = S.people[0].foundAt;
  assert.ok(first);
  await new Promise(r => setTimeout(r, 5));
  addRunPeople(K, 0, part([person(8)]), false, "r2");
  assert.equal(S.people[0].foundAt, first);
});

test("the people of a run show as soon as they arrive, and the run ends with its last answer: no clock holds them back", async t => {
  moving();
  const answers: ((body: object) => void)[] = [],
    said: string[] = [];
  mock.method(
    globalThis,
    "fetch",
    () =>
      new Promise(r => {
        answers.push(body => r({ ok: true, status: 200, json: async () => body }));
      })
  );
  const run = (from: number, to: number, status: string) => ({
      ...{ runId: "run-5", status, at: `t${to}`, from, people: [person(from), person(from + 1)] },
      progress: { taken: to, total: null, max: 4, done: status === "done" }
    }),
    wait = async () => {
      for (let j = 0; j < 30; j++) await Promise.resolve();
    },
    S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, runKey: "", f: { rep: "once" } }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast: (t: string) => said.push(t) });
  HELD.m = part({ n: data(K).count(data(K).searches), L: [S], real: true });
  Object.assign(R, { sel: 0, run: null });
  /* its deadline of five minutes ends with the test */
  t.after(() => S.o01skCancel?.());
  startRun(K, 0);
  askPDL(K, 0);
  assert.equal(timing(), false, "nothing counts the people but the server");
  answers.shift()?.(run(0, 2, "running"));
  await wait();
  assert.equal(R.run?.read, 2, "both people of the first page are shown while the next one is read");
  assert.deepEqual(said, []);
  answers.shift()?.(run(2, 4, "done"));
  await wait();
  assert.equal(R.run, null);
  assert.equal(S.people.length, 4);
  assert.match(said.join(), /^Run done: 4 new, 4 people/);
  Object.assign(R, { sel: null });
});

test("a run that failed ends at once, and is never said to be done", async t => {
  moving();
  const said: string[] = [];
  mock.method(globalThis, "fetch", async () => ({
    ...{ ok: true, status: 200 },
    json: async () => ({
      ...{ runId: "run-6", status: "failed", at: "t1", people: [], error: "no credits", outOfCredits: true },
      progress: { taken: 0, total: 0, done: true }
    })
  }));
  const S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, mine: true, runKey: "", f: { rep: "once" } }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast: (t: string) => said.push(t) });
  HELD.m = part({ n: data(K).count(data(K).searches), L: [S], real: true });
  Object.assign(R, { sel: 0, run: null });
  /* its deadline of five minutes ends with the test */
  t.after(() => S.o01skCancel?.());
  startRun(K, 0);
  askPDL(K, 0);
  for (let j = 0; j < 30; j++) await Promise.resolve();
  assert.deepEqual([S.state, S.pdlMiss?.t, R.run, said], ["Failed", "credits", null, []]);
  Object.assign(R, { sel: null });
});

test("a run read back after a reload keeps the time it ran, and an earlier one does not take its place", () => {
  const S = part({ k: "x0", at: 0, people: [], crit: [], hasF: false, runP: { taken: 1, total: 1 } }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} }),
    ran = "2026-12-01T09:00:00.000Z",
    before = "2026-11-20T09:00:00.000Z";
  HELD.m = part({ n: data(K).count(data(K).searches), L: [S] });
  addRunPeople(K, 0, part([person(21)]), false, "r1", ran);
  addRunPeople(K, 0, part([person(22)]), false, "r0", before);
  assert.equal(S.last, ran);
  assert.deepEqual(
    S.people.map(p => p.foundAt),
    [ran, before]
  );
  assert.notEqual(S.foundAt(S.people[0]), S.foundAt(S.people[1]), "each line says when its own run found them");
});

test("Run now after a first search that failed asks a run of its own, not the failed one again", async t => {
  moving();
  const keys: string[] = [];
  t.mock.timers.enable({ apis: ["setTimeout"] }); // the request below never ends: its 25 s would keep this file open
  mock.method(globalThis, "fetch", async (_: string, init?: { body?: string }) => {
    keys.push(JSON.parse(init?.body ?? "{}").key);
    return new Promise(() => {});
  });
  const { noteRun } = await import("../newneed/run.ts"),
    s = part({
      ...{ name: "First search", src: "LinkedIn", at: "2026-12-01T09:00:00.000Z", state: "Not run yet" },
      ...{ f: { rep: "once" }, found: 0, runKey: "nn-first" }
    }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  Object.assign(data(K), { searches: [s], count: (l: unknown[]) => l.length, real: true });
  HELD.m = undefined;
  assert.equal(model(K).L[0].runKey, "nn-first", "Searches is drawn while the first search is asked");
  noteRun(data(K), s, { runId: "run-first", status: "failed", error: "no credits", outOfCredits: true });
  const S = model(K).L[0];
  t.after(() => S.o01skCancel?.());
  assert.deepEqual([S.state, S.pdlMiss?.t], ["Failed", "credits"]);
  Object.assign(R, { sel: 0, run: null });
  startRun(K, 0);
  askPDL(K, 0);
  assert.equal(keys.length, 1);
  assert.notEqual(keys[0], "nn-first");
  Object.assign(R, { sel: null, run: null });
});

test("a run that asks nobody, as the sample's, is still read out by the clock", () => {
  moving();
  mock.timers.enable({ apis: ["setInterval"] });
  const S = part({ k: "x0", at: 0, people: [person(1), person(2)], crit: [], hasF: false, f: { rep: "once" } }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  HELD.m = part({ n: data(K).count(data(K).searches), L: [S], real: true });
  Object.assign(R, { sel: 0, run: null });
  startRun(K, 0, 0);
  assert.equal(timing(), true);
  mock.timers.tick(650 * 3);
  mock.timers.reset();
  assert.equal(R.run, null, "it ends by itself");
  Object.assign(R, { sel: null });
});

test("a run that goes on after a reload takes no second one, and says why when it fails", async () => {
  moving();
  const answers: ((body: object) => void)[] = [];
  mock.method(
    globalThis,
    "fetch",
    () =>
      new Promise(r => {
        answers.push(body => r({ ok: true, status: 200, json: async () => body }));
      })
  );
  const wait = async () => {
      for (let j = 0; j < 30; j++) await Promise.resolve();
    },
    S = part({
      ...{ k: "x0", at: 0, people: [], crit: [], hasF: false, state: "Running", f: { rep: "once" } },
      run: { id: "run-8", status: "running", running: true }
    }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  HELD.m = part({ n: data(K).count(data(K).searches), L: [S], real: true });
  Object.assign(R, { sel: null, run: null });
  loadRun(K, 0);
  assert.equal(isGoing(S, 0), true, "Run now would pay for a second run");
  const run = { runId: "run-8", from: 0, people: [person(1)] };
  answers.shift()?.({ ...run, status: "running", at: "t1", progress: { taken: 1, total: null, done: false } });
  await wait();
  assert.equal(isGoing(S, 0), true);
  answers.shift()?.({
    ...{ ...run, from: 1, people: [], status: "failed", at: "t2", error: "no credits", outOfCredits: true },
    progress: { taken: 1, total: null, done: true }
  });
  await wait();
  assert.deepEqual([isGoing(S, 0), S.state, S.pdlMiss?.t], [false, "Failed", "credits"]);
});

/** a search left while it ran, opened again: what the server answers is handed over one answer at a time */
function leftRunning() {
  moving();
  const answers: ((body: object) => void)[] = [];
  mock.method(
    globalThis,
    "fetch",
    (url: string) =>
      new Promise(r => {
        if (!String(url).endsWith("/stop")) answers.push(body => r({ ok: true, status: 200, json: async () => body }));
      })
  );
  const S = part({
      ...{ k: "x0", at: 0, people: [], crit: [], hasF: false, state: "Not run yet", f: { rep: "once" } },
      run: { id: "run-8", status: "running", running: true }
    }),
    K = part({ P: [], redraw() {}, state: () => "one", view: "o01-searches", toast() {} });
  Object.assign(data(K), { searches: [{}], count: () => 1 });
  HELD.m = part({ n: 1, L: [S], real: true });
  Object.assign(R, { sel: null, run: null });
  const say = async (body: object) => {
    answers.shift()?.({ runId: "run-8", from: 0, people: [person(1)], ...body });
    for (let j = 0; j < 30; j++) await Promise.resolve();
  };
  return { S, K, say };
}
const going = { status: "running", progress: { taken: 1, total: null, done: false } },
  ended = (status: string) => ({ status, progress: { taken: 1, total: null, done: true } });

test("a run that ended while the page was away is said to have ended, whatever the search said before", async () => {
  for (const [more, state, miss] of [
    [{}, "Done", undefined],
    [{ error: "no credits", outOfCredits: true }, "Failed", "credits"]
  ] as const) {
    const { S, K, say } = leftRunning();
    loadRun(K, 0);
    await say({ ...ended(state === "Done" ? "done" : "failed"), at: "t2", ...more });
    assert.deepEqual([isGoing(S, 0), S.state, S.run.status], [false, state, state === "Done" ? "done" : "failed"]);
    assert.equal(S.pdlMiss?.t, miss);
  }
});

test("Stop pressed while a page is read keeps the run stopped, and the people of that page", async () => {
  const { S, K, say } = leftRunning();
  loadRun(K, 0);
  await say({ ...going, at: "t1" });
  runStop(K, S);
  await say({ ...going, at: "t2", from: 1, people: [person(2)], progress: { ...going.progress, taken: 2 } });
  assert.deepEqual([isGoing(S, 0), S.state, S.run.status, S.people.length], [false, "Stopped", "stopped", 2]);
});
