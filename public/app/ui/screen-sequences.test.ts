/* What a person's line says on the Sequences screen from their run in x.sequences: why the next step waits (held, the sequences job's
   own words, escaped) and who stopped them. Invented data only.
   Run: node --test public/app/ui/screen-sequences.test.ts */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { scriptOf } from "../../../scripts/lib/module-as-script.ts";
import type { PersonRun } from "../../../server/app/schedule/stored-docs.ts";
import { settingsSchema } from "../../../server/settings/schema.ts";
import { keptUpTo } from "../../../src/contracts/sequence-places.ts";
import { spread, weekdays } from "./needs/angles.ts";
import { answered, dayAfter, figuresOf, LIMITS, nextStep, sentByWeek, sentSteps } from "./sequence-figures.ts";
import { campaignRules } from "./sequences/campaign.ts";
import * as joining from "./sequences/joining.ts";
import { whyKept } from "./sequences/places.ts";
import { readySequences } from "./sequences/ready.ts";
import * as recorded from "./sequences/records.ts";
import * as said from "./sequences/said.ts";
import { firstDoc, holdPeople, sampleOf } from "./sequences/sample.ts";
import { sendingTimes } from "./sequences/times.ts";
import { FRESH } from "./sequences/types.ts";
import { APPSERVICE } from "./words.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* the page file is a plain browser script: it runs in a context whose window holds the few parts it reads at a load */
const BRUSSELS = { start: "09:00", end: "17:00", zone: "Europe/Brussels", place: "Brussels" };
type Fn<T = unknown> = (...args: unknown[]) => T;
type Seq = {
  runLine: Fn<{ st: string } | null>;
  doneLine: Fn<{ st: string }>;
  stateOf: Fn<{ st: string; why?: string }>;
  firstStep: Fn<string>;
  guide: Fn<{ at: number; start: string; check: string; add: string }>;
  fitNote: Fn<string>;
  hours: Fn<string>;
  where: Fn<{ next: string; at: number; done: number }>;
  Q: { over: string; add: Set<number>; D: { enrolled: { [sequence: string]: string[] } } };
} & { [method: string]: Fn };
type Shared = {
  all(): { id: string }[];
  open(ids: (string | number)[]): { id: string }[];
  join(id: string, ids: (string | number)[]): string;
};
function sequences(
  live: boolean | null = null,
  campaigns: boolean = false,
  sending: typeof BRUSSELS = BRUSSELS,
  page: { Date: new () => Date; Intl: typeof Intl } = { Date, Intl },
  more: object = {}
) {
  const win: { [name: string]: unknown; SEQ?: Seq; O01SEQ?: Shared } = {
    APPSERVICE: {
      networkHead: "The network",
      network: "the network",
      networkCap: "The network",
      networkName: "network",
      email: "e-mail",
      emailHead: "E-mail",
      emailCap: "E-mail",
      emailName: "e-mail",
      live,
      campaigns
    },
    APPWORDS: { KEY: { replied: "Replied", contacted: "Contacted" } },
    APPBRAND: { name: "Moonshine" },
    APPSENDING: sending,
    answered,
    sentSteps,
    keptUpTo,
    whyKept,
    campaignRules,
    readySequences,
    ...said,
    ...recorded,
    sampleOf,
    holdPeople,
    firstDoc,
    ...joining,
    sendingTimes,
    FRESH,
    O01TEAM: { keptOut: () => null, ofUser: () => undefined },
    addEventListener() {},
    ...more
  };
  vm.runInContext(
    scriptOf(path.join(HERE, "screen-sequences.ts")),
    vm.createContext({
      window: win,
      document: { addEventListener() {}, body: { dataset: {} } },
      structuredClone,
      URL,
      location: { href: "http://moonshine.test/app" },
      history: { replaceState() {} },
      ...page
    })
  );
  assert.ok(win.SEQ && win.O01SEQ);
  return Object.assign(win.SEQ, { others: win.O01SEQ });
}
const st = run => sequences().runLine(run)?.st ?? null;

test("a person whose next step waits shows why, in the job's words", () => {
  assert.equal(st({ steps: {}, held: "no value for {sector}" }), "Waiting: no value for {sector}");
  assert.equal(
    st({ steps: { 0: { dry: false } }, held: "waiting for the invitation to be accepted" }),
    "Waiting for the invitation to be accepted"
  );
  assert.equal(
    st({ steps: {}, held: "the owner's own LinkedIn account is not connected" }),
    "Waiting: the owner's own LinkedIn account is not connected"
  );
  assert.equal(
    st({ steps: {}, held: "could not check for a reply: <b>refused</b>" }),
    "Waiting: could not check for a reply: <b>refused</b>",
    "the words as they are: React writes them as text"
  );
  assert.equal(st({ steps: { 0: { dry: true } } }), null, "nothing waits: the line of the step stays");
});

test("a person the job stopped on a reply shows they replied; one stopped on the screen shows it was you", () => {
  assert.equal(st({ steps: {}, stopped: "replied", held: "the person replied" }), "Stopped: they replied");
  assert.equal(st({ steps: {}, stopped: true }), "Stopped by you");
  assert.equal(
    st({ steps: {}, stopped: "do not contact <in the CRM>" }),
    "Stopped: do not contact <in the CRM>",
    "the job's own words, which React writes as text"
  );
});

test("once people are added, step 1 is said to go in dry run only when the messaging connection sends dry runs", () => {
  assert.match(sequences(false).firstStep(), /in dry run\. Nothing is sent\./);
  for (const live of [true, null]) {
    const line = sequences(live).firstStep();
    assert.match(line, /^Queued: the next run sends step 1/, `live ${live}`);
    assert.doesNotMatch(line, /dry run/);
  }
});

test("a person's steps done say practice only when every one of them was a practice run", () => {
  const s = {
      steps: [
        { ch: "out", d: 0 },
        { ch: "out", d: 4 }
      ]
    },
    Q = sequences(true);
  assert.equal(Q.doneLine({ steps: { 0: { dry: true } } }, s, 1).st, "Step 1 done, practice");
  assert.equal(Q.doneLine({ steps: { 0: { dry: false } } }, s, 1).st, "Step 1 done");
  assert.equal(Q.doneLine({ steps: { 0: { dry: false }, 1: { dry: false } } }, s, 2).st, "Every step done");
});

test("the line of a person whose e-mail was skipped says so, and the one after a later step leaves it out", () => {
  const s = { steps: [{ ch: "out" }, { ch: "msg" }, { ch: "msg" }] },
    skipped = { ch: "out", dry: false, skipped: "opted out of e-mail in the CRM" },
    Q = sequences(false);
  assert.equal(Q.doneLine({ steps: { 0: skipped } }, s, 1).st, "Skipped: opted out of e-mail in the CRM");
  assert.equal(Q.doneLine({ steps: { 0: skipped, 1: { dry: true } } }, s, 2).st, "Step 2 done, practice");
  assert.equal(Q.doneLine({ steps: { 0: skipped, 1: { dry: false } } }, s, 2).st, "Step 2 done");
});

test("Results says of each step what its record says: a dry run only for a dry run", () => {
  const on = "2026-12-01T11:03:00.000Z",
    records = [
      { on, dry: false },
      { on, dry: true },
      { on, dry: false, already: "connected" },
      { on, failed: "the account is off" },
      { on, dry: false, skipped: "opted out of e-mail in the CRM" },
      { on, by: "timer" }
    ];
  assert.deepEqual(
    records.map(r => said.recordSaid(r).st),
    [
      "Sent",
      "Not sent: dry run",
      "Not needed: already connected",
      "Failed: the account is off",
      "Skipped: opted out of e-mail in the CRM",
      "Asked to send, no answer yet"
    ]
  );
  assert.equal(said.recordsLine(records), "1 sent, 1 dry run, 1 failed, 1 skipped, 2 other");
  assert.equal(
    said.recordsLine([
      { on, dry: true },
      { on, dry: true }
    ]),
    "0 sent, 2 dry runs"
  );
});

test("when the messaging connection runs each sequence as a campaign: an invitation first and messages only, no note, and a started sequence keeps its steps", () => {
  const C = sequences(true, true),
    plain = sequences(true, false),
    js = v => JSON.parse(JSON.stringify(v)); /* the page's arrays are of its own context */
  assert.deepEqual(
    js([C.kinds(0), C.kinds(1)]),
    [["inv"], ["msg"]],
    "step 1 is an invitation: a message reaches only people already connected"
  );
  assert.deepEqual(js(plain.kinds(1)), ["inv", "msg", "inm", "out"], "the own setup keeps every kind");
  assert.deepEqual(
    [
      C.locked({ state: "draft" }),
      C.locked({ state: "active" }),
      C.locked({ state: "paused" }),
      plain.locked({ state: "active" })
    ],
    [false, true, true, false]
  );
  const ready = [
    { ch: "inv", d: 0, b: "A note." },
    { ch: "msg", d: 3, b: "Hello {first}.", cond: "Once the invitation is accepted" },
    { ch: "out", d: 4, b: "An e-mail." },
    { ch: "inm", d: 5, b: "Paid." },
    { ch: "msg", d: 7, b: "Again." }
  ];
  assert.deepEqual(
    js(C.fit(ready)).map(x => [x.ch, x.b]),
    [
      ["inv", ""],
      ["msg", "Hello {first}."],
      ["msg", "Again."]
    ]
  );
  assert.deepEqual(
    js(C.fit([{ ch: "out", d: 0, b: "Mail." }])).map(x => x.ch),
    ["inv", "msg"],
    "never an empty sequence, nor one without a message"
  );
  assert.equal(
    js(C.fit([{ ch: "out", d: 0, b: "Mail." }]))[1].b,
    "",
    "the message put in has no text yet: it cannot be sent"
  );
  const offered = c => js(c.READY).map(r => r.name),
    all = [
      "Specific mission",
      "Young graduate",
      "Open to work",
      "General screening",
      "Paid message first",
      "E-mail only"
    ];
  assert.deepEqual(offered(plain), all);
  assert.deepEqual(offered(C), all.slice(0, 4), "a sequence of e-mails or paid messages only is not offered");
  assert.deepEqual(
    js(C.READY[0].steps).map(x => x.ch),
    ["inv", "msg", "msg"],
    "each is shown with the steps that will run"
  );
  assert.equal(plain.fit(ready), ready, "the own setup keeps the steps as they are");
});

test("a ready sequence turned into a campaign says each step it left out, moved or changed, and why: never message-only, never silently", () => {
  const C = sequences(true, true),
    js = v => JSON.parse(JSON.stringify(v)),
    fit = steps => {
      const notes = [];
      return [js(C.fit(steps, notes)).map(x => x.ch), js(notes)];
    };
  assert.deepEqual(
    fit([
      { ch: "out", d: 0, b: "Mail." },
      { ch: "inv", d: 2, b: "" },
      { ch: "msg", d: 3, b: "Hello {first}." }
    ]),
    [
      ["inv", "msg"],
      [
        "step 2 (invitation) was moved first: a campaign starts with an invitation: a message reaches only people already connected",
        "step 1 (email) was left out: a campaign sends an invitation and messages only"
      ]
    ]
  );
  assert.deepEqual(
    fit([
      { ch: "msg", d: 0, b: "Hello." },
      { ch: "msg", d: 3, b: "Again." }
    ]),
    [["inv", "msg", "msg"], ["an invitation was put first: a message reaches only people already connected"]],
    "a message-first template gets an invitation first"
  );
  assert.deepEqual(
    fit([
      { ch: "inv", d: 0, b: "A note." },
      { ch: "msg", d: 3, b: "Hi." },
      { ch: "inv", d: 5, b: "" }
    ])[1],
    [
      "the invitation's note was taken out: a campaign's invitation has none",
      "step 3 (invitation) was left out: an invitation goes only first"
    ]
  );
  assert.deepEqual(
    fit([
      { ch: "inv", d: 0, b: "" },
      { ch: "msg", d: 3, b: "Hi." }
    ]),
    [["inv", "msg"], []],
    "nothing to change: nothing said"
  );
  const draft = {
    fresh: true,
    ready: "Specific mission",
    people: 0,
    steps: [
      { ch: "inv", ok: false },
      { ch: "msg", ok: false }
    ],
    fitted: ["step 3 (email) was left out: a campaign sends an invitation and messages only"]
  };
  assert.match(
    C.fitNote(draft),
    /Changed to run as a campaign: step 3 \(email\) was left out: a campaign sends an invitation and messages only\./,
    "the draft's guide says what changed"
  );
});

test("with no sequence open (the New sequence sheet) nothing is locked: a click there never throws when each sequence runs as a campaign", () => {
  for (const C of [sequences(true, true), sequences(true, false)]) assert.equal(C.locked(undefined), false);
});

test("the guide says dry run only when the messaging connection sends dry runs", () => {
  const s = people => ({
    fresh: true,
    ready: "Open to work",
    people,
    steps: [
      { ch: "inv", ok: true },
      { ch: "msg", ok: true }
    ]
  });
  assert.match(sequences(false).guide(s(0)).add, /Then it starts, in dry run/);
  assert.match(sequences(false).guide(s(1)).add, /1 person, dry run/);
  for (const live of [true, null]) {
    const g = [0, 1].map(n => sequences(live).guide(s(n)).add).join(" | ");
    assert.doesNotMatch(g, /dry run/, `live ${live}`);
    assert.match(g, /Then it starts( \||$)/);
  }
});

test("the sending hours say Weekdays only while the rule Weekdays only is on", () => {
  const Q = sequences(true);
  assert.equal(Q.hours({}), "Weekdays, 09:00 to 17:00, Brussels time", "the rule's own default is on");
  assert.equal(Q.hours({ rules: [true, true, true, false] }), "Weekdays, 09:00 to 17:00, Brussels time");
  assert.equal(Q.hours({ rules: [true, false, true, false] }), "Every day, 09:00 to 17:00, Brussels time");
  const ny = sequences(true, false, { start: "08:30", end: "18:00", zone: "America/New_York", place: "New York" });
  assert.equal(ny.hours({}), "Weekdays, 08:30 to 18:00, New York time", "the settings' own hours and zone");
});

test("a running sequence whose campaign does not send says Waiting with the campaign's own why, never Running; the own setup and a campaign that sends say Running", () => {
  const C = sequences(true, true),
    plain = sequences(true, false),
    s = { id: "s1", state: "active", steps: [] };
  const runs = c => ({ s1: { "@campaign": c } }),
    said = (Q, c) => {
      const { st, why = "" } = Q.stateOf(s, runs(c));
      return [st, why];
    };
  assert.deepEqual(
    said(C, { campaign: "cmp_1", status: "paused", held: "real sending is off: the campaign starts once it is on" }),
    ["Waiting", "Waiting: real sending is off: the campaign starts once it is on"]
  );
  assert.deepEqual(said(C, { campaign: "cmp_1", status: "paused" }), ["Waiting", "Waiting: its campaign is paused"]);
  assert.deepEqual(
    said(C, { campaign: "cmp_1", status: "active", held: "a <b>held</b> why" }),
    ["Waiting", "Waiting: a <b>held</b> why"],
    "the words as they are: React writes them as text"
  );
  assert.deepEqual(said(C, { campaign: "cmp_1", status: "active" }), ["Running", ""]);
  assert.deepEqual(
    said(plain, { campaign: "cmp_1", status: "paused" }),
    ["Running", ""],
    "the own setup has no campaign"
  );
  assert.equal(
    C.stateOf({ id: "s1", state: "paused", steps: [] }, runs({ status: "active", held: "x" })).why,
    "Not stopped yet: x",
    "a pause the service did not take is said"
  );
  assert.equal(
    C.stateOf({ id: "s1", state: "paused", steps: [] }, runs({ status: "paused", held: "x" })).st,
    "Paused",
    "a sequence paused on the page says Paused"
  );
});

test("a running sequence whose people are all held says Waiting and why; one person who may be written to, or who is waited for, and it runs", () => {
  const S = sequences(true),
    s = { id: "s1", state: "active", steps: [{ ch: "li" }, { ch: "li" }] },
    at = "works at a company the agency does not recruit from",
    of = (...runs) => {
      S.Q.D.enrolled.s1 = runs.map((_, i) => `p${i}`);
      const { st, why = "" } = S.stateOf(s, { s1: Object.fromEntries(runs.map((r, i) => [`p${i}`, r])) });
      return why || st;
    },
    held = { steps: {}, held: at },
    done = { steps: { 0: { on: "2026-12-01", dry: false }, 1: { on: "2026-12-08", dry: false } } };
  assert.equal(of(held, held, { stopped: "replied" }, done), `Waiting: everybody left in it is held: ${at}`);
  assert.equal(
    of(held, held, { steps: {}, held: "no e-mail address" }),
    `Waiting: everybody left in it is held: ${at} (2); no e-mail address (1)`
  );
  for (const other of [undefined, { steps: {} }, { steps: {}, held: "waiting for the invitation", wait: "2026-12-01" }])
    assert.equal(of(held, other), "Running");
  assert.equal(of(done), "Running", "nobody is left to hold");
});

test("a step never sent again by itself asks a person: one that failed, or may have gone; one on its way, sent or skipped does not", () => {
  const { toSettle, settleStep } = recorded,
    step = { on: "2026-12-08", by: "timer" },
    s = { sent: 2 };
  for (const run of [
    undefined,
    { steps: { 0: step } },
    { steps: { 0: { ...step, dry: false } }, held: "waiting for the invitation to be accepted" },
    { steps: { 0: { ...step, dry: false, skipped: "opted out of e-mail" } }, held: "no profile link" },
    { steps: { 0: step }, held: "step 1 may have gone", stopped: "replied" }
  ]) {
    assert.equal(toSettle(run), null);
    assert.equal(settleStep(s, run, "again"), 0);
  }
  const gone = () => ({ steps: { 0: { ...step, dry: false }, 1: { ...step } }, held: "step 2 may have gone" }),
    [went, again] = [gone(), gone()];
  assert.equal(settleStep(s, went, "went"), 2);
  assert.deepEqual(went, {
    steps: { 0: { ...step, dry: false }, 1: { ...step, dry: false } },
    settled: { 1: { how: "went", on: "2026-12-08" } }
  });
  assert.equal(s.sent, 3);
  settleStep(s, again, "again");
  assert.deepEqual(again, {
    steps: { 0: { ...step, dry: false } },
    settled: { 1: { how: "again", on: "2026-12-08" } }
  });
  assert.equal(s.sent, 3);
  assert.deepEqual(toSettle({ steps: { 0: { ...step, failed: "the mailbox is full" } } }), {
    i: 0,
    on: "2026-12-08",
    failed: true
  });
});

test("Add people only adds: those ticked join the people already in the sequence; leaving someone unticked never takes them out", () => {
  const Q = sequences(true, true),
    js = v => JSON.parse(JSON.stringify(v));
  assert.equal(typeof Q.added, "function", "the sheet's add, as the screen runs it");
  assert.deepEqual(
    js(Q.added(["p-1", "p-2", "p-3"], ["p-2"])),
    ["p-1", "p-2", "p-3"],
    "a teammate who ticks one person removes nobody"
  );
  assert.deepEqual(js(Q.added(["p-1"], ["p-4", "p-1"])), ["p-1", "p-4"]);
  assert.deepEqual(js(Q.added(undefined, ["p-1"])), ["p-1"], "a sequence's first add");
  const src = fs.readFileSync(path.join(HERE, "screen-sequences.ts"), "utf8");
  assert.match(
    src,
    /const ids = added\(\s*Q\.D\.enrolled\[s\.id\]/,
    "the window's Start keeps the people already in the sequence"
  );
});

test("who is in the sequence once it starts is said in the singular for one", () => {
  assert.equal(joining.startedSaid(1, "Step 1 goes today"), "1 person in the sequence. Step 1 goes today");
  assert.equal(joining.startedSaid(3, "Step 1 goes today"), "3 people in the sequence. Step 1 goes today");
  const src = fs.readFileSync(path.join(HERE, "screen-sequences.ts"), "utf8");
  assert.match(src, /K\.toast\(startedSaid\(s\.people, firstStep\(s\)\)\)/, "the window's Start says it so");
});

test("the Replied count of a sequence that runs for real is the people its runs stopped as replied, not the sample's figure", () => {
  const Q = sequences(true, true);
  assert.equal(typeof Q.replied, "function");
  const runs = {
    s1: {
      "p-1": { steps: {}, stopped: "replied" },
      "p-2": { steps: {}, stopped: true },
      "p-3": { steps: { 0: { dry: false } } },
      "@campaign": { campaign: "cmp_1" }
    }
  };
  assert.equal(Q.replied({ id: "s1", real: true, replied: 0 }, runs), 1);
  assert.equal(Q.replied({ id: "s9", real: false, replied: 4 }, runs), 4, "a sample sequence keeps its sample figure");
  for (const file of ["list.tsx", "one.tsx", "people.tsx"])
    assert.doesNotMatch(
      fs.readFileSync(path.join(HERE, "sequences", file), "utf8"),
      /\bs\.replied\b/,
      "no list or panel draws the stored figure directly"
    );
});

test("words.ts hands the screen the hours of the boot answer; with no answer, the settings' own defaults", () => {
  const sendingOf = (app: object) => {
    const win = { APPBOOT: { app }, APPSENDING: BRUSSELS };
    vm.runInContext(scriptOf(path.join(HERE, "words.ts")), vm.createContext({ window: win }));
    return { ...win.APPSENDING };
  };
  const ny = { start: "08:30", end: "18:00", zone: "America/New_York", place: "New York" };
  assert.deepEqual(sendingOf({ sending: ny }), ny);
  const h = settingsSchema.shape.sending_hours.parse(undefined);
  assert.deepEqual(sendingOf({}), { start: h.start, end: h.end, zone: h.time_zone, place: "Brussels" });
});

test("\"step 1 goes today/tomorrow from HH:MM\" reads the clock of the sending hours' zone, whatever the browser's clock", () => {
  const FIXED = Date.parse("2026-12-21T15:30:00Z"); /* 16:30 in Brussels: step 1 can still go today, from 16:40 */
  class Fake extends Date {
    constructor(a = FIXED) {
      super(a);
    }
    static now() {
      return FIXED;
    }
  }
  const at = (sending: typeof BRUSSELS) => sequences(true, false, sending, { Date: Fake, Intl }).firstStep();
  assert.match(at(BRUSSELS), /today from 16:40\.$/);
  assert.match(at({ ...BRUSSELS, zone: "America/New_York" }), /today from 10:40\.$/);
  assert.match(
    at({ ...BRUSSELS, zone: "Asia/Tokyo" }),
    /today from 09:00\.$/,
    "00:30 there: the window opens later today"
  );
});

test("on a Friday after the sending hours step 1 goes on Monday; every day of the week when the rule Weekdays only is off", () => {
  const FIXED = Date.parse("2026-12-25T18:00:00Z"); /* Friday 19:00 in Brussels */
  class Fake extends Date {
    constructor(a = FIXED) {
      super(a);
    }
  }
  const say = sequences(true, false, BRUSSELS, { Date: Fake, Intl }).firstStep;
  assert.match(say({ rules: [true, true, true, false] }), /step 1, 28 Dec from 09:00\.$/);
  assert.match(say({ rules: [true, false, true, false] }), /step 1, tomorrow from 09:00\.$/);
});

test("a person who replies in a campaign ends as replied, and the sequence's Replied count goes up", async () => {
  const { applyMove } = await import("../../../server/app/schedule/sequence-campaigns.ts");
  const s = { id: "s1", real: true, steps: [{ ch: "inv" }, { ch: "msg" }] },
    r: PersonRun = { steps: {} };
  applyMove(s, r, "Europe/Brussels", { at: "2026-12-21T11:00:00.000Z", done: 2, state: "replied", reason: null });
  assert.equal(r.stopped, "replied", "replied, not taken out");
  assert.equal(sequences(true, true).replied(s, { s1: { "olga-invented": r } }), 1);
  assert.equal(sequences(true, true).runLine(r)?.st, "Stopped: they replied");
});

test("a hidden sample sequence takes no place in the list the other screens read: the first is one that shows", () => {
  const seq = (id: string) => ({ id, name: id, need: 0, state: "draft", steps: [], people: 0 }),
    doc = { list: [seq("hidden"), seq("own")], enrolled: {}, runs: {}, tests: [] },
    hideSequences = (list: object[]) => {
      /* the view of data.ts: a hole where a sequence is hidden, passed over when the list is spread */
      const view = [...list];
      delete view[0];
      return Object.assign(view, {
        *[Symbol.iterator]() {
          yield* list.slice(1);
        }
      });
    },
    Q = sequences(true, false, BRUSSELS, undefined, {
      APP: { P: [] },
      O01: () => ({}),
      O01X: { hideSequences },
      AppStore: { get: () => doc, save() {} }
    }),
    all = Q.others.all();
  assert.equal(all.length, 1);
  assert.equal(all[0]?.id, "own");
});

/** the sequences as the other pages reach them, with a document of their own */
function shared(live: boolean, list: object[], enrolled: { [id: string]: string[] } = {}) {
  const doc = { list, enrolled, runs: {}, tests: [] },
    needs = [
      { need: "Invented planner", i: 0 },
      { need: "Closed one", i: 1, shut: true }
    ],
    X = { needs, real: true, needClosed: (n: { shut?: boolean }) => (n.shut ? "Closed" : null) },
    Q = sequences(live, false, BRUSSELS, undefined, {
      APP: { P: [] },
      O01: () => X,
      AppStore: { get: () => doc, save() {} }
    });
  return { doc, api: Q.others };
}
/** the page itself over a document of its own: what its controls do, and what the address says then */
function pageOf(doc: object, needState = "running", more: object = {}) {
  const X = {
      needs: [{ need: "Invented planner", i: 0, state: needState }],
      real: true,
      needClosed: () => null,
      openNeeds: () => [],
      canContact: () => true
    },
    at = { state: "new", address: "o01-sequences&state=new" },
    K = {
      S: { arg: new URLSearchParams() },
      P: [],
      D: { people: [] },
      idx: () => 0,
      toast() {},
      redraw: () => Q.open(K, at.state),
      setState(state: string) {
        at.state = state;
        Q.open(K, state);
      },
      go(address: string) {
        at.address = address;
        Q.open(K, at.state);
      }
    },
    Q = sequences(true, false, BRUSSELS, undefined, {
      APP: K,
      O01: () => X,
      AppStore: { get: () => doc, save() {}, me: () => null },
      notReady: () => false,
      figuresOf,
      nextStep,
      sentByWeek,
      spread,
      weekdays,
      LIMITS,
      ...more
    });
  return Object.assign(Q, { K, at });
}
const seqOf = (id: string, state: string, need: number | null = null) => ({
  id,
  name: `The ${id}`,
  need,
  own: [0],
  state,
  steps: [{ ch: "inv", d: 0, b: "Hello" }],
  people: 0
});

test("the sequences a person can join: the running one before a newer draft; no archived one, none of a closed need, none that holds them", () => {
  const { api } = shared(
    true,
    [
      seqOf("draft", "draft"),
      seqOf("old", "archived"),
      seqOf("shut", "active", 1),
      seqOf("in", "active"),
      seqOf("run", "active")
    ],
    { in: ["7"] }
  );
  assert.deepEqual(
    Array.from(api.open(["7"]), s => s.id),
    ["run", "draft"]
  );
  assert.deepEqual(
    Array.from(api.open(["7", "8"]), s => s.id),
    ["in", "run", "draft"],
    "one of the two can still join"
  );
});

test("adding to a sequence puts the people in it and says what follows: never a dry run when messages are sent for real", () => {
  const { doc, api } = shared(true, [seqOf("run", "active"), seqOf("draft", "draft")]);
  const said = api.join("run", ["7", 8]);
  assert.deepEqual(Array.from(doc.enrolled.run), ["7", "8"]);
  assert.match(said, /^2 people added to The run\. Queued: the next run sends step 1/);
  assert.equal(api.join("run", ["7"]), "Already in The run");
  assert.match(api.join("draft", ["7"]), /Nothing goes until you start it: it is a draft$/);
  assert.match(shared(false, [seqOf("run", "active")]).api.join("run", ["7"]), /in dry run\. Nothing is sent\./);
});

test("Add people offers the need's own first, ticks only the selected ones, and never one marked Do not contact or skipped for the need", () => {
  const people = [
      { id: "far", score: 99 },
      { id: "found", score: 60, step: 0 },
      { id: "yes", score: 40, step: 1 },
      { id: "never", score: 90, step: 1, no: true },
      { id: "skipped", score: 95, step: -1 }
    ],
    of = (need: object | null) =>
      joining
        .offeredOf(
          people,
          need,
          (_, p) => p.step,
          p => !p.no
        )
        .map(({ p, step }) => [p.id, step === 1]);
  assert.deepEqual(of({}), [
    ["yes", true],
    ["found", false],
    ["far", false]
  ]);
  assert.deepEqual(
    of(null),
    [
      ["far", false],
      ["skipped", false],
      ["found", false],
      ["yes", false]
    ],
    "for no need, nobody is ticked, and a skip for one need says nothing"
  );
});

test("a sequence that waits has nobody due on a person's line", () => {
  const list = [{ ...seqOf("s1", "active", 0), steps: [{ ch: "msg", d: 0 }] }],
    Q = pageOf({ list, enrolled: { s1: ["1", "2"] }, runs: {}, tests: [] }, "paused"),
    s = { ...seqOf("s1", "active", 0), steps: [{ ch: "msg", d: 0 }] };
  Q.open(Q.K, "loaded");
  assert.equal(Q.stateOf(s).st, "Waiting");
  assert.equal(Q.where(Q.K, s, { id: "1" }).next, "");
});

test("a person whose step failed, or may have gone, stands at that step, not past it", () => {
  const s = { ...seqOf("s1", "active", 0), steps: ["msg", "msg"].map(ch => ({ ch, d: 0 })) },
    step = { ch: "msg", on: "2026-12-08", by: "timer" },
    at = run => {
      const Q = pageOf({ list: [s], enrolled: { s1: ["1"] }, runs: { s1: { 1: run } }, tests: [] }, "paused");
      Q.open(Q.K, "loaded");
      const w = Q.where(Q.K, s, { id: "1" });
      return [w.at, w.done];
    };
  assert.deepEqual(at({ steps: { 0: { ...step, failed: "the mailbox is full" } } }), [0, 0]);
  assert.deepEqual(at({ steps: { 0: step }, held: "step 1 may have gone" }), [0, 0]);
  assert.deepEqual(at({ steps: { 0: { ...step, dry: false } } }), [1, 1]);
});

test("once New sequence has closed, a reload opens the list, not the window again", () => {
  for (const act of ["use", "back"]) {
    const Q = pageOf({ list: [], enrolled: {}, runs: {}, tests: [] });
    Q.open(Q.K, "new");
    assert.equal(Q.Q.over, "new");
    Q[act](Q.K);
    assert.deepEqual([Q.Q.over, Q.at], ["", { state: "loaded", address: "o01-sequences" }], act);
  }
});

test("Add people leaves out those who are in the sequence already", () => {
  const screen = sequences(true, false, BRUSSELS, undefined, { O01: () => ({ canContact: () => true }) });
  Object.assign(screen.Q, { D: { list: [], enrolled: { run: ["7"] }, runs: {}, tests: [] } });
  const offered: Iterable<{ p: { id: number } }> = Object(screen.offered({ P: [{ id: 7 }, { id: 8 }] }, { id: "run" }));
  assert.deepEqual(
    Array.from(offered, x => x.p.id),
    [8]
  );
});

test("a ready sequence states nothing about the job, the client or a date that the member did not write", () => {
  const { texts, sampleTexts, variables } = readySequences(
    { emailHead: "E-mail", email: "e-mail", networkHead: "The network", network: "the network" },
    "09:00"
  );
  assert.deepEqual(Object.keys(texts), Object.keys(sampleTexts));
  const known = new Set(Object.keys(variables).filter(v => v !== "sector"));
  for (const text of Object.values(texts)) {
    assert.doesNotMatch(text, /Belgium|Brussels|January|February|December/, text);
    for (const [, v] of text.matchAll(/\{(\w+)\}/g)) assert.ok(known.has(v), `${v} in: ${text}`);
  }
});

test("the next send is said with its own day: with nothing left today, tomorrow's first hour", () => {
  const { nextAt } = sendingTimes(BRUSSELS, APPSERVICE, () => new Date("2026-12-28T13:59:00.000Z")),
    days = Array.from({ length: 14 }, (_, i) => dayAfter("2026-12-21", i)),
    due = (today: number, tomorrow: number) => days.map((_, i) => (i === 7 ? today : i === 8 ? tomorrow : 0));
  assert.equal(nextAt({ days, due: due(0, 5) }), "next at 09:00 tomorrow");
  assert.equal(nextAt({ days, due: due(2, 5) }), "next at 15:09");
  assert.equal(nextAt({ days, due: due(0, 0) }), "");
});

test("a step that left keeps its place: no insert before it, no drag of or across it, no removal", () => {
  const steps = () => ["first", "second", "third"].map(b => ({ ch: "msg", d: 3, b })),
    went = { ch: "msg", on: "2026-12-08", dry: false },
    at = () => {
      const list = [{ ...seqOf("s1", "active"), steps: steps() }],
        Q = pageOf({ list, enrolled: { s1: ["1"] }, runs: { s1: { 1: { steps: { 0: went, 1: went } } } }, tests: [] });
      Q.at.state = "loaded";
      Q.open(Q.K, "loaded");
      Q.openOne(Q.K, "s1");
      return { Q, words: () => list[0].steps.map(x => x.b) };
    };
  for (const [what, act] of [
    ["insert before", (Q: ReturnType<typeof at>["Q"]) => Q.insertStep(Q.K, 0)],
    ["insert between", Q => Q.insertStep(Q.K, 1)],
    ["drag a sent step", Q => Q.moveStep(Q.K, 1, 2)],
    ["drag across", Q => Q.moveStep(Q.K, 2, 0)],
    [
      "remove",
      Q => {
        Q.selectStep(Q.K, 1);
        Q.removeStep(Q.K);
      }
    ]
  ] as const) {
    const { Q, words } = at();
    act(Q);
    assert.deepEqual(words(), ["first", "second", "third"], what);
  }
  const { Q, words } = at();
  Q.insertStep(Q.K, 2);
  assert.equal(words().length, 4, "after the last one that left, all is free");
});

test("Undo of the list's switch gives the sequence back with its state and its owner, and says so to the server", () => {
  const list = [{ ...seqOf("s1", "active"), owner: "user-a", undo: false }],
    Q = pageOf({ list, enrolled: { s1: ["1"] }, runs: {}, tests: [] });
  Q.at.state = "loaded";
  Q.open(Q.K, "loaded");
  Q.turn(Q.K, "s1", "paused");
  Q.turn(Q.K, "s1", "active", { owner: "user-a" });
  assert.equal(list[0].state, "active");
  assert.equal(list[0].owner, "user-a");
  assert.equal(list[0].undo, true);
  Q.turn(Q.K, "s1", "paused");
  assert.equal(list[0].undo, false, "a later switch is no undo");
});

test("an archived sequence takes nobody and starts nothing until it is restored", async () => {
  const list = [seqOf("s1", "archived")],
    enrolled: { [id: string]: string[] } = { s1: ["1"] },
    Q = pageOf({ list, enrolled, runs: {}, tests: [] }, "running", {
      O01REASON: { askSequence: async () => true }
    });
  Q.at.state = "loaded";
  Q.open(Q.K, "loaded");
  Q.openOne(Q.K, "s1");
  Q.askPeople(Q.K);
  assert.equal(Q.Q.over, "");
  Q.Q.over = "add";
  await Q.addPeople(Q.K);
  assert.equal(list[0].state, "archived");
  assert.deepEqual(enrolled.s1, ["1"]);
});

test("a person the rules of contact keep out is neither ticked nor added, and adding to a sequence says how many were left out", async () => {
  const O01TEAM = {
      keptOut: (_: unknown, i: number) => (i === 1 ? "Brivane" : null),
      ofUser: () => undefined
    },
    list = [seqOf("s1", "active")],
    enrolled: { [id: string]: string[] } = { s1: [] },
    Q = pageOf({ list, enrolled, runs: {}, tests: [] }, "running", {
      O01TEAM,
      O01REASON: { askSequence: async () => true },
      O01NEEDPPL: { of: () => ({ people: [] }) }
    });
  Object.assign(Q.K, { P: [{ id: "7" }, { id: "8" }], idx: (p: { id: string }) => Number(p.id) - 7, stage: () => "" });
  Q.at.state = "loaded";
  Q.open(Q.K, "loaded");
  const said = Q.others.join("s1", ["7", "8"]);
  assert.deepEqual(enrolled.s1, ["7"]);
  assert.match(said, /1 left out: works at Brivane/);
  assert.match(Q.others.join("s1", ["8"]), /^Nobody was added\. 1 left out: works at Brivane/);
  Q.openOne(Q.K, "s1");
  Q.askPeople(Q.K);
  assert.equal(Q.Q.add.has(1), false);
  Q.Q.add = new Set([1]);
  await Q.addPeople(Q.K);
  assert.deepEqual(enrolled.s1, ["7"]);
});
