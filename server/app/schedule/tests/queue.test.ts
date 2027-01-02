/* The queue of messages (../queue.ts): what is due, moved, checked and stopped, and the counts per step. The job and the
   screen ask the same function. Invented people; a stand-in messaging connector that writes down each send.
   Run: node --test server/app/schedule/tests/queue.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { runSequences, type SequenceMessaging } from "../sequences.ts";
import { checkStep, moveStep, readQueue, stepFigures, stopPerson } from "../queue.ts";
import type { JobPerson, PersonRun, Sequence, SequencesDoc } from "../stored-docs.ts";
import { memoryDb } from "./_memory-db.ts";
import type { Hours } from "../when.ts";

const HOURS: Hours = { start: "09:00", end: "18:00", time_zone: "Europe/Brussels" };
const WEDNESDAY = new Date("2026-12-09T11:03:00Z"); /* 12:03 in Brussels */
const PERSON = (id: string, more: Partial<JobPerson> = {}): JobPerson => ({
  id,
  firstName: "Ysolde",
  name: "Ysolde Vantreck",
  email: `${id}@example.test`,
  positions: [{ company: "Talmerei", title: "Planner" }],
  ...more
});
const MEMBERS = { "user-1": { id: "member-1", name: "Ines Vandaal", accounts: [] } };
const STEPS = [
  { ch: "out", d: 0, b: "Hello {first}, a role.", subj: "A role" },
  { ch: "out", d: 4, b: "{first}, a follow-up." }
];
const world = ({
  seq = {},
  people = [PERSON("p1")],
  runs = {},
  more = {}
}: {
  seq?: Partial<Sequence>;
  people?: JobPerson[];
  runs?: { [person: string]: PersonRun };
  more?: { [key: string]: unknown };
} = {}) =>
  memoryDb({
    "@members": MEMBERS,
    "x.sequences": {
      v: 1,
      d: {
        list: [{ id: "s1", name: "Planners", need: null, owner: "user-1", state: "active", steps: STEPS, ...seq }],
        enrolled: { s1: people.map(p => p.id) },
        runs: { s1: runs },
        tests: []
      }
    },
    data: { v: 1, d: { people } },
    ...more
  });
const sends: unknown[] = [];
const messaging = {
  live: async () => ({ live: false }),
  channels: async () => ["email", "network"].map(id => ({ id, label: id })),
  send: async (input: unknown) => {
    sends.push(input);
    return { id: "m-1", state: "dry-run" as const };
  }
} satisfies SequenceMessaging;
const queue = (db: ReturnType<typeof world>, now = WEDNESDAY, days = 14) =>
  readQueue({ db, messaging, now, hours: HOURS, days, refused: false });
const sent = (step: number, on: string, more: object = {}) => ({
  steps: { [step]: { ch: "out", at: "10:00", on, by: "timer", dry: true, channel: "email", ...more } }
});
const run = (db: ReturnType<typeof world>, person = "p1") => db.doc("x.sequences").d.runs.s1[person];
const act = { db: null, messaging, refused: false, now: WEDNESDAY, hours: HOURS, by: "user-9" };
const on = (db: ReturnType<typeof world>, step = 0, person = "p1") => ({ ...act, db, seq: "s1", person, step });

test("the queue: who, which step, which day, on which channel, with the text as it will leave; no address", async () => {
  const q = await queue(
    world({
      people: [PERSON("p1"), PERSON("p2", { email: undefined }), PERSON("p3")],
      runs: { p3: sent(0, "2026-12-08T09:00:00.000Z") }
    })
  );
  const by = Object.fromEntries(q.items.map(i => [i.person, i]));
  assert.deepEqual(
    [by.p1.step, by.p1.day, by.p1.ch, by.p1.subject, by.p1.text, by.p1.why],
    [0, "2026-12-09", "out", "A role", "Hello Ysolde, a role.", null]
  );
  assert.equal(by.p2.why, "no e-mail address");
  assert.deepEqual(
    [by.p3.step, by.p3.day, by.p3.text],
    [1, "2026-12-14", "Ysolde, a follow-up."],
    "a Saturday moves to Monday"
  );
  assert.ok(!JSON.stringify(q).includes("@"), "no e-mail address reaches the page");
});

test("over the team's limit a day, the queue says so", async () => {
  const q = await queue(
    world({
      people: [PERSON("p1"), PERSON("p2")],
      more: { "x.team": { v: 1, d: { rules: { lim: { mail: 1 } } } } }
    })
  );
  assert.deepEqual(
    q.items.map(i => i.why),
    [null, "the team's limit of 1 a day is reached"]
  );
});

test("a moved message leaves on its new day: the job holds to it, and the queue shows it", async () => {
  const db = world();
  assert.deepEqual(await moveStep({ ...on(db), day: "2026-12-10" }), { ok: true });
  assert.deepEqual(run(db).at, { step: 0, day: "2026-12-10", by: "user-9", on: WEDNESDAY.toISOString() });
  sends.length = 0;
  await runSequences({ db, messaging, now: WEDNESDAY, hours: HOURS });
  assert.equal(sends.length, 0, "not before its day");
  const [item] = (await queue(db)).items;
  assert.deepEqual([item.day, item.moved?.by], ["2026-12-10", "user-9"]);
  await runSequences({ db, messaging, now: new Date("2026-12-10T11:00:00Z"), hours: HOURS });
  assert.equal(sends.length, 1);
});

test("a sequence on the clock of Los Angeles leaves in its hours, not the team's, on the day the queue says", async () => {
  /* its first message left on Tuesday 16:30 there, Wednesday 01:30 in Brussels: three days on is Friday there, a Saturday here */
  const db = world({
      seq: { steps: [STEPS[0], { ...STEPS[1], d: 3 }], schedule: { timeZone: "America/Los_Angeles" } },
      runs: { p1: sent(0, "2026-12-09T00:30:00.000Z") }
    }),
    job = (now: string) => runSequences({ db, messaging, now: new Date(now), hours: HOURS });
  assert.equal((await queue(db)).items[0].day, "2026-12-11");
  sends.length = 0;
  await job("2026-12-11T11:00:00Z"); /* noon in Brussels, 03:00 there */
  assert.equal(sends.length, 0);
  await job("2026-12-11T19:00:00Z"); /* 20:00 in Brussels, 11:00 there */
  assert.equal(sends.length, 1);
});

test("due now on a clock that is a day behind the team's: the queue says today", async () => {
  const db = world({ seq: { schedule: { timeZone: "America/Los_Angeles" } } }),
    now = new Date("2026-12-09T23:30:00Z"); /* Thursday 00:30 in Brussels, Wednesday 15:30 there */
  const q = await queue(db, now);
  assert.deepEqual([q.items[0].day, q.today], ["2026-12-10", "2026-12-10"]);
});

test("a follow-up moved forward leaves before its wait is over, and the move is undone with no day", async () => {
  const db = world({ runs: { p1: sent(0, "2026-12-08T09:00:00.000Z") } });
  await moveStep({ ...on(db, 1), day: "2026-12-09" });
  sends.length = 0;
  await runSequences({ db, messaging, now: WEDNESDAY, hours: HOURS });
  assert.equal(sends.length, 1);
  const other = world();
  await moveStep({ ...on(other), day: "2026-12-10" });
  await moveStep({ ...on(other), day: null });
  assert.equal(run(other).at, undefined);
});

test("a move is refused for a past day, a weekend, a step that left or is not next, and a sequence the service runs", async () => {
  const db = world({ runs: { p1: sent(0, "2026-12-08T09:00:00.000Z", { dry: false }) } });
  const no = async (p: ReturnType<typeof moveStep>, words: RegExp) => assert.match((await p).why ?? "", words);
  await no(moveStep({ ...on(db, 1), day: "2026-12-01" }), /past/);
  await no(moveStep({ ...on(db, 1), day: "2026-12-12" }), /weekdays/);
  await no(moveStep({ ...on(db, 0), day: "2026-12-10" }), /already left/);
  await no(moveStep({ ...on(world(), 1), day: "2026-12-10" }), /only the next/);
  await no(moveStep({ ...on(db, 1, "nobody"), day: "2026-12-10" }), /not in this sequence/);
  const service = { ...messaging, startCampaign: async () => ({ campaignId: "c" }) };
  await no(moveStep({ ...on(db, 1), day: "2026-12-10", messaging: service }), /service/);
  assert.equal(run(db).at, undefined);
});

test("a checked mark says who and when, and goes; a stop stops one person; nothing is sent by any of them", async () => {
  const db = world({ people: [PERSON("p1"), PERSON("p2")] });
  sends.length = 0;
  assert.deepEqual(await checkStep({ ...on(db), checked: true }), { ok: true });
  assert.deepEqual(run(db).ok, { step: 0, by: "user-9", at: WEDNESDAY.toISOString() });
  assert.equal((await queue(db)).items[0].checked?.by, "user-9");
  await checkStep({ ...on(db), checked: false });
  assert.equal(run(db).ok, undefined);
  assert.deepEqual(await stopPerson(on(db, 0, "p2")), { ok: true });
  assert.equal(run(db, "p2").stopped, true);
  assert.deepEqual(
    (await queue(db)).items.map(i => i.person),
    ["p1"]
  );
  assert.equal(sends.length, 0);
});

test("counts per step inside a period: what the app records, and nothing it does not", () => {
  const rec = (day: string, more: object = {}) => ({ ch: "out", on: `${day}T10:00:00.000Z`, dry: false, ...more });
  const doc: SequencesDoc = {
    list: [{ id: "s1", name: "Planners", state: "active", steps: [{ ch: "inv" }, { ch: "msg" }] }],
    enrolled: { s1: ["a", "b", "c", "d", "e"] },
    runs: {
      s1: {
        a: {
          accepted: true,
          stopped: "replied",
          steps: { 0: rec("2026-12-01"), 1: rec("2026-12-03", { to: "https://www.linkedin.com/in/inv-a" }) }
        },
        b: { accepted: true, steps: { 0: rec("2026-12-02") } },
        c: { steps: { 0: rec("2026-12-02", { failed: "no" }) } },
        d: { steps: { 0: rec("2026-11-02") } }
      }
    }
  };
  const [s] = stepFigures(
    doc,
    { from: "2026-12-01", to: "2026-12-31", zone: "Europe/Brussels", live: false },
    new Set(["inv-a"])
  );
  assert.deepEqual(
    s.steps.map(x => [x.sent, x.accepted, x.replied, x.interested, x.booked, x.failed, x.waiting]),
    [
      [2, 2, 0, 0, null, 1, 2],
      [1, 0, 1, 1, null, 0, 2]
    ]
  );
});
