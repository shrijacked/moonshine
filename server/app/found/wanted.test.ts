/* What a people search that scores its people is told of the need: the lines of its criteria under their marks, read from the need itself,
   and the service's own role of the need. A run and the scheduled searches, on a made-up service planted in the core's one door. On a real
   Postgres: a scratch database of this file (_harness.ts), dropped at the end. No outside call: any fetch throws. Invented people only.
   Run: node --test server/app/found/wanted.test.ts */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { fileURLToPath } from "node:url";
import { scratch } from "./_harness.ts";
import type { CriteriaInput } from "../../connectors/contracts/people-search.ts";
import { ConnectorError } from "../../connectors/errors.ts";
import { createDatabase, type Database } from "../db/database.ts";
import { ApiError } from "../router.ts";
import { forgetSettings } from "../../settings/load.ts";
import * as DOOR from "./people-connector.ts";
import * as RUN from "../routes/v3/people-run.ts";
import * as SERVICE from "../routes/v3/people-service.ts";
import { runSearches } from "../schedule/searches.ts";

globalThis.fetch = async () => {
  throw new Error("a test asked an outside address");
};
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
let S: Awaited<ReturnType<typeof scratch>>, db: Database;
before(async () => {
  S = await scratch("wanted", { found: false });
  const m = spawnSync(process.execPath, [at("../migrations/run.ts"), "up"], {
    env: { ...process.env, DATABASE_URL: S.url },
    encoding: "utf8"
  });
  assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
  db = createDatabase({ connectionString: S.url });
  process.env.MOONSHINE_SETTINGS = at("../../connectors/fixtures/settings.yaml");
  forgetSettings();
});
after(async () => {
  DOOR.plantForTests();
  await db?.close();
  if (S) await S.drop();
  delete process.env.MOONSHINE_SETTINGS;
  forgetSettings();
});
const store = (key: string, value: unknown) =>
  db.query(
    `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'test')
     on conflict (key) do update set value = excluded.value`,
    [key, JSON.stringify({ v: 1, d: value })]
  );

/* the service: the pages asked, the verdicts told, and the roles made */
const asked: CriteriaInput[] = [];
const roles: object[] = [];
let made = 0;
const page = async (input: CriteriaInput) => {
  asked.push(input);
  const id = `p${++made}`;
  return {
    people: [
      {
        id,
        name: `Invented ${id}`,
        headline: null,
        location: null,
        url: null,
        positions: [],
        education: [],
        skills: [],
        languages: []
      }
    ],
    total: null,
    next: `after-${id}`,
    search: `search-of-${id}`
  };
};
const verdicts: object[] = [];
/** the person whose verdict the service does not take */
let deaf = "";
const ensureRole = async (input: { client: string; title: string; key: string }) => {
  roles.push(input);
  return { id: "role-1" };
};
const plant = (scores: true | null = true, role: typeof ensureRole | null = ensureRole) => {
  DOOR.plantForTests("fixture", "searchCriteria", page);
  DOOR.plantForTests("fixture", "scores", scores);
  DOOR.plantForTests("fixture", "ensureRole", role);
  DOOR.plantForTests("fixture", "feedback", async (x: { id: string }) => {
    if (x.id === deaf) throw new Error("invented: no answer");
    verdicts.push(x);
    return { ok: true };
  });
};
const LINES = [
  { id: "a1", name: "Payroll", what: "Payroll is named in a job.", must: true },
  { id: "a2", name: "Insurance sector", importance: "important" },
  { id: "a3", name: "Spanish", importance: "nice" }
];
const WANTED = { must: ["Payroll: Payroll is named in a job."], important: ["Insurance sector"], nice: ["Spanish"] };
const criteria = { fields: { loc: { inc: ["Antwerp"], exc: [] } } };
beforeEach(async () => {
  DOOR.plantForTests();
  DOOR.forgetConnectorCalls();
  asked.length = roles.length = 0;
  plant();
  await db.query("delete from app_state where key like '@server/%'");
  await store("x.needs", [
    { uid: "n1", need: "Payroll officer", client: "Brivane", state: "running", cr: { ids: ["a1", "a2", "a3"] } },
    { uid: "n2", need: "Buyer", client: "", state: "running", cr: { ids: [] } }
  ]);
  await store("x.spec", { _add: [...LINES, { id: "b1", name: "A criterion of another need", must: true }] });
});

async function run(body: object, path = "/api/v3/people-search/run") {
  const r = [...RUN.routes, ...SERVICE.routes].find(x => x.method === "POST" && x.path === path);
  assert.ok(r);
  const req = new IncomingMessage(new Socket());
  req.headers = { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-1" };
  const answer = await r.handler({
    req,
    res: new ServerResponse(req),
    url: new URL("http://127.0.0.1/api/v3/people-search/run"),
    requestId: "wanted",
    twin: false,
    params: {},
    query: new URLSearchParams(),
    db,
    readJson: async () => body,
    json: () => {},
    fail: (c, m, f = null) => {
      throw new ApiError(c, m, f);
    }
  });
  return JSON.parse(JSON.stringify(answer));
}
const told = () => asked.map(x => [x.wanted, x.role]);

test("a run for a need tells the search its lines under their marks, and every search of the need shares one role", async () => {
  await run({ criteria, needId: "n1", max: 1 });
  await run({ criteria, needId: "n1", max: 1 });
  assert.deepEqual(told(), [
    [WANTED, "role-1"],
    [WANTED, "role-1"]
  ]);
  assert.deepEqual(
    roles.map(r => Object.entries(r).filter(([k]) => k !== "key")),
    [Object.entries({ client: "Brivane", title: "Payroll officer" })],
    "made once"
  );
});

test("the pages of a run go on with what it told at its start, whatever changed in the need meanwhile", async () => {
  const a = await run({ criteria, needId: "n1", max: 2 });
  assert.equal(a.status, "running");
  await store("x.spec", { _add: LINES.slice(0, 1) });
  await run({ runId: a.runId });
  assert.deepEqual(told()[1], [WANTED, "role-1"]);
});

test("more people asked for after a mark changed: another search with the marks as they are, which leaves out everyone the run holds", async () => {
  const a = await run({ criteria, needId: "n1", max: 1 });
  await run({ runId: a.runId, max: 2 });
  await store("x.spec", { _add: LINES.slice(0, 2) });
  await run({ runId: a.runId, max: 3 });
  assert.deepEqual(
    asked.map(x => [x.page, x.wanted?.nice, x.exclude?.length]),
    [
      [1, ["Spanish"], 0],
      [`after-${a.people[0].id}`, ["Spanish"], 1],
      [1, [], 2]
    ]
  );
});

test("a search of no need, a need with nothing to say and a service that does not score are told nothing", async () => {
  await run({ criteria, max: 1 });
  await run({ criteria, needId: "n2", max: 1 });
  plant(null, null);
  await run({ criteria, needId: "n1", max: 1 });
  assert.deepEqual(told(), Array(3).fill([undefined, undefined]));
  assert.ok(asked.every(x => !("wanted" in x) && !("role" in x)));
});

test("a role the service does not make never stops the search", async () => {
  plant(true, async () => {
    throw new ConnectorError("unavailable", "the service is away");
  });
  const a = await run({ criteria, needId: "n1", max: 1 });
  assert.equal(a.people.length, 1);
  assert.deepEqual(told(), [[WANTED, undefined]]);
});

test("each verdict goes to the search that found the person, with the names of the criteria that mattered and nothing else", async () => {
  const tell = (people: object[]) => run({ people }, "/api/v3/people-search/feedback"),
    found = async (): Promise<string> => (await run({ criteria, needId: "n1", max: 1 })).people[0].id,
    a = await found(),
    b = await found();
  assert.deepEqual(
    await tell([
      { id: a, fits: false, about: ["Payroll"] },
      { id: b, fits: true },
      { id: "nobody-found", fits: true }
    ]),
    { ok: true }
  );
  assert.deepEqual(verdicts.splice(0), [
    { search: `search-of-${a}`, id: a, fits: false, about: ["Payroll"] },
    { search: `search-of-${b}`, id: b, fits: true }
  ]);
  deaf = a;
  assert.deepEqual(
    await tell([
      { id: a, fits: true },
      { id: b, fits: false }
    ]),
    { ok: false },
    "one that did not arrive is said: a paid search waits for them"
  );
  assert.equal(verdicts.length, 1, "the others are told all the same");
  assert.deepEqual(await tell([{ id: "nobody-found", fits: true }]), { ok: false }, "nobody at all could be told of");
});

test("a scheduled search tells what its need asks for now: it goes on while the marks are the same, and a changed one starts another search", async () => {
  await store("x.searches", [
    {
      ...{
        name: "Every day at noon",
        src: "People search",
        state: "Scheduled",
        need: 0,
        at: "2026-12-08T08:00:00.000Z"
      },
      ...{ f: { rep: "day", n: 1, at: "12:00" }, found: 0, fresh: 0, ask: criteria }
    }
  ]);
  const day = async (d: number) => {
    const r = await runSearches({
      db,
      peopleSearch: {
        ...(await DOOR.peopleConnector()).connector,
        label: "Invented",
        scores: true,
        searchCriteria: page,
        ensureRole
      },
      now: new Date(Date.UTC(2026, 11, 9 + d, 11, 3)),
      periodMinutes: 5
    });
    assert.equal(r.ok, true, r.note);
  };
  await day(0);
  await day(1);
  await store("x.spec", { _add: LINES.map(c => (c.id === "a3" ? { ...c, importance: "important" } : c)) });
  await day(2);
  assert.deepEqual(
    asked.map(x => [typeof x.page === "string" && x.page.startsWith("after-"), x.wanted?.nice, x.role]),
    [
      [false, ["Spanish"], "role-1"],
      [true, ["Spanish"], undefined],
      [false, [], "role-1"]
    ]
  );
  assert.equal(roles.length, 1);
});
