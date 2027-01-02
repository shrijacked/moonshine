/* One person the app holds twice, found on the web and copied from the CRM: their address tells (schedule/contact.ts). They get one e-mail,
   and a "no" said to one of the two holds the other. A scratch database, a stand-in messaging connector, invented data.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54397/app_test" node --test server/app/schedule/tests/same-person.test.ts */
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { keepRefusal } from "../../usecases/outreach/do-not-write.ts";
import { runSequences } from "../sequences.ts";
import type { JobPerson, PersonRun, Sequence, SequencesDoc } from "../stored-docs.ts";
import { getDoc, putDoc, scratchDatabase } from "./_scratch.ts";

const HOURS = { start: "09:00", end: "17:00", time_zone: "Europe/Brussels" };
const WEDNESDAY = new Date("2026-12-09T11:03:00Z");
const DAY = 864e5;
const FOUND: JobPerson = {
    id: "pdl-1",
    firstName: "Ada",
    email: "Ada@example.com",
    linkedin: "https://www.linkedin.com/in/ada-invented"
  },
  COPIED: JobPerson = { id: "candidate:9", firstName: "Ada", bo: { id: "candidate:9" } };

let s: Awaited<ReturnType<typeof scratchDatabase>>;
before(async () => {
  s = await scratchDatabase();
  await s.db.query(
    "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-1', 'user-1', 'local', 'Ines Vandaal', null, false)"
  );
  await s.db.query(
    `insert into connection (id, member_id, provider, product, provider_account_id, state, sample)
     values ('c-mail', 'member-1', 'microsoft', 'Outlook', 'acc-mail', 'connected', false)`
  );
});
after(() => s?.drop());
beforeEach(async () => {
  await s.db.query("truncate app_state, crm_person, file_opt_out");
  await s.db.query(
    `insert into crm_person (id, kind, crm_id, first_name, emails, raw_list)
     values ('candidate:9', 'candidate', '9', 'Ada', '["ada@example.com"]', '{"connector":"invented"}')`
  );
});

const mail = (d: number, b: string) => ({ ch: "out", d, b, subj: "A planner role" });
const STEPS = [mail(0, "Hello {first}, a planner role."), mail(2, "{first}, a follow-up.")];
/** the sequences as the pages keep them: who is in each, and what each sent */
const enrol = async (
  enrolled: SequencesDoc["enrolled"],
  { seq = {}, runs = {} }: { seq?: Partial<Sequence>; runs?: { [id: string]: { [person: string]: PersonRun } } } = {}
) => {
  await putDoc(s.db, "data", { v: 1, d: { people: [FOUND, COPIED] } });
  await putDoc(s.db, "x.sequences", {
    v: 1,
    d: {
      list: Object.keys(enrolled ?? {}).map(id => ({
        id,
        name: id,
        need: null,
        owner: "user-1",
        state: "active",
        sent: 0,
        steps: STEPS,
        ...seq
      })),
      enrolled,
      runs
    }
  });
};
const sent: string[] = [];
beforeEach(() => void sent.splice(0));
/* asked: what happens elsewhere between what the job read and its claims */
const run = (now = WEDNESDAY, asked = async () => {}) =>
  runSequences({
    db: s.db,
    now,
    hours: HOURS,
    messaging: {
      live: async () => ({ live: true }),
      channels: async () => {
        await asked();
        return [{ id: "email", label: "email" }];
      },
      send: async ({ to }) => {
        sent.push(to);
        return { id: `m-${sent.length}`, state: "sent" };
      },
      repliedSince: async () => ({ replied: false }),
      connectedWith: async () => ({ connected: false, invited: false })
    }
  });
const runsOf = async (): Promise<SequencesDoc["runs"]> => (await getDoc(s.db, "x.sequences"))?.value.d.runs;

test("both in one sequence: each step goes to the address once, and the second of the two says why it waits", async () => {
  await enrol({ s1: ["pdl-1", "candidate:9"] });
  await run();
  await run();
  assert.deepEqual(sent, ["Ada@example.com"]);
  assert.equal((await runsOf()).s1["candidate:9"].held, "someone else in this sequence has the same address");
  await run(new Date(+WEDNESDAY + 2 * DAY));
  assert.deepEqual(sent, ["Ada@example.com", "Ada@example.com"], "the first of the two gets the follow-up");
});

test("two servers run the job at the same moment: the address gets each step once", async () => {
  await enrol({ s1: ["pdl-1", "candidate:9"] });
  await run(WEDNESDAY, async () => void (await run(new Date(+WEDNESDAY + 1000))));
  assert.deepEqual(sent, ["Ada@example.com"]);
  await run();
  assert.equal((await runsOf()).s1["candidate:9"].held, "someone else in this sequence has the same address");
});

test("both written to by an earlier version: only the first goes on", async () => {
  const step = (to: string) => ({
    steps: {
      0: {
        ch: "out",
        on: "2026-12-07T10:00:00.000Z",
        by: "timer",
        dry: false,
        channel: "email",
        to,
        account: "acc-mail"
      }
    }
  });
  await enrol(
    { s1: ["pdl-1", "candidate:9"] },
    { runs: { s1: { "pdl-1": step("Ada@example.com"), "candidate:9": step("ada@example.com") } } }
  );
  await run();
  await run();
  assert.equal(sent.length, 1);
});

test("one in each of two sequences: one e-mail goes, and the other sequence says why it waits", async () => {
  await enrol({ s1: ["pdl-1"], s2: ["candidate:9"] });
  await run();
  await run();
  assert.equal(sent.length, 1);
  assert.equal((await runsOf()).s2["candidate:9"].held, "contacted within the team's wait between contacts");
});

test("a no said on LinkedIn holds the e-mail to the other of the two", async () => {
  await keepRefusal(s.db, "ada-invented", { name: "Ada", at: "2024-03-01T09:00:00Z", words: "Invented: stop." });
  await enrol({ s1: ["candidate:9"] });
  await run();
  assert.deepEqual(sent, []);
  assert.equal((await runsOf()).s1["candidate:9"].held, "asked not to be written to again");
});

test("Do not contact on another line of the CRM at the LinkedIn address of their own line holds them", async () => {
  await s.db.query("update crm_person set linkedin_url = 'https://www.linkedin.com/in/ada-crm-invented'");
  await s.db.query(
    `insert into crm_person (id, kind, crm_id, first_name, emails, linkedin_url, do_not_contact, raw_list)
     values ('candidate:10', 'candidate', '10', 'Ada', '[]', 'https://be.linkedin.com/in/Ada-CRM-invented/', true, '{"connector":"invented"}')`
  );
  await enrol({ s1: ["candidate:9"] });
  await run();
  assert.deepEqual(sent, []);
  assert.equal((await runsOf()).s1["candidate:9"].held, "marked do not contact");
});

test("an opt-out skips no step while the need rests: a skip is for good, and the need may open again", async () => {
  await s.db.query("update crm_person set no_email = true");
  const needs = (state: string) => putDoc(s.db, "x.needs", { v: 1, d: [{ uid: "n1", need: "Planner", state }] });
  await enrol({ s1: ["candidate:9"] }, { seq: { needId: "n1" } });
  await needs("paused");
  await run();
  assert.deepEqual((await runsOf()).s1["candidate:9"].steps, {});
  await needs("open");
  await run();
  assert.equal((await runsOf()).s1["candidate:9"].steps[0].skipped, "opted out of e-mail in the CRM");
});

test("a follow-up goes to the address the first e-mail went to, though another one is known since", async () => {
  await enrol({ s1: ["candidate:9"] });
  await run();
  await putDoc(s.db, "data", {
    v: 1,
    d: { people: [{ ...COPIED, contact: { workEmail: "ada.work@example.com" } }] }
  });
  await run(new Date(+WEDNESDAY + 2 * DAY));
  assert.deepEqual(sent, ["ada@example.com", "ada@example.com"]);
});
