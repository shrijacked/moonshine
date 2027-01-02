/* The outside caller's address POST /api/schedule/<job> through createRequestHandler, the same door the server uses,
   on the fixture settings' connectors and a scratch database. Every value is invented.
   Run: node --test server/app/routes/schedule/schedule.test.ts */

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { createRequestHandler } from "../../identity/gate.ts";
import { forgetConnectors, currentConnectors } from "../../../connectors/registry.ts";
import { loadSettings } from "../../../settings/load.ts";
import { scratchDatabase, putDoc, getDoc } from "../../schedule/tests/_scratch.ts";
import { createRunner, JOB_NAMES, JOB_MINUTES } from "../../schedule/index.ts";
import createCaller, { SECRET_VAR, SECRET_HEADER } from "../../../../connectors/scheduled-jobs/caller/index.ts";
import { setNow, now as hooksNow } from "../../test-hooks/hooks.ts";
import { portOf } from "../../../port-of.ts";

const SECRET = `invented-schedule-secret-${randomBytes(4).toString("hex")}`;
const SEQ_NOW = "2026-12-09T11:03:00.000Z"; /* 12:03 in Brussels: the send window of the sequences is Brussels time */
const DAYS = n => new Date(Date.parse(SEQ_NOW) - n * 864e5).toISOString();
const SEQUENCES = () => ({
  list: [
    {
      id: "s1",
      name: "Planners, first touch",
      need: null,
      owner: "user-1",
      state: "active",
      sent: 1,
      steps: [
        { ch: "out", d: 0, b: "Hello {first}.", subj: "" },
        { ch: "out", d: 4, b: "{first}, a short follow-up.", subj: "" }
      ]
    }
  ],
  enrolled: { s1: ["roster-1"] },
  runs: {
    s1: {
      "roster-1": {
        steps: {
          0: {
            ch: "out",
            at: "15:42",
            on: DAYS(5),
            dry: false,
            channel: "email",
            to: "ysolde.vantreck@example.test",
            account: "acc-invented-1"
          }
        }
      }
    }
  },
  tests: []
});

const MEMBER_SQL =
  "insert into member (id, identity, identity_kind, name, unit, sample) values ('member-1', 'user-1', 'local', 'Ines Vandaal', null, false)"; /* the sequences' owner, invented */
let scratch, server, base, saved, caller;

const call = (job, headers = {}, method = "POST") =>
  fetch(`${base}/api/schedule/${job}`, { method, headers }).then(async r => ({
    status: r.status,
    body: await r.json()
  }));

describe("POST /api/schedule/<job>", () => {
  before(async () => {
    saved = {
      settings: process.env.MOONSHINE_SETTINGS,
      hooks: process.env.MOONSHINE_TEST_HOOKS,
      secret: process.env[SECRET_VAR]
    };
    process.env.MOONSHINE_SETTINGS = "server/connectors/fixtures/settings.yaml";
    process.env.MOONSHINE_TEST_HOOKS = "1";
    process.env[SECRET_VAR] = SECRET;
    forgetConnectors();
    scratch = await scratchDatabase();
    await scratch.db.query(MEMBER_SQL);
    const settings = loadSettings();
    const connectors = await currentConnectors(settings, { db: scratch.db });
    caller = createCaller({ env: { [SECRET_VAR]: SECRET } });
    const runner = createRunner({ db: scratch.db, connectors, settings, now: hooksNow });
    await caller.start({
      jobs: JOB_NAMES.map(name => ({ name, everyMinutes: JOB_MINUTES[name] ?? 5 })),
      run: runner
    });
    const handleApi = createRequestHandler({
      app: {
        handle: (_req, res) => {
          res.writeHead(500, { "content-type": "application/json" });
          res.end("{}");
        }
      },
      signIn: {
        personOf: async () => null,
        sessionOf: async () => null
      },
      scheduledJobs: caller,
      roots: [],
      productName: "Invented Product",
      env: { PORT: "1" }
    });
    server = http.createServer((req, res) => handleApi(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(r => server.listen(0, "127.0.0.1", () => r(undefined)));
    base = `http://127.0.0.1:${portOf(server)}`;
  });
  after(async () => {
    if (caller) await caller.stop();
    if (server) await new Promise(r => server.close(() => r(undefined)));
    if (scratch) await scratch.drop();
    setNow(null);
    forgetConnectors();
    for (const [k, v] of [
      ["MOONSHINE_SETTINGS", saved.settings],
      ["MOONSHINE_TEST_HOOKS", saved.hooks],
      [SECRET_VAR, saved.secret]
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  beforeEach(async () => {
    process.env[SECRET_VAR] = SECRET;
    await putDoc(scratch.db, "x.sequences", SEQUENCES());
    await putDoc(scratch.db, "data", {
      v: 1,
      d: {
        people: [
          {
            id: "roster-1",
            firstName: "Ysolde",
            email: "ysolde.vantreck@example.test",
            linkedin: "https://www.linkedin.com/in/inv-ysolde-vantreck"
          }
        ]
      }
    });
  });

  it("the right secret answers 200", async () => {
    const r = await call("crm-copy", { [SECRET_HEADER]: SECRET });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.job, "crm-copy");
    assert.equal(r.body.ok, true);
  });

  it("a wrong secret answers 401 and runs nothing", async () => {
    const r = await call("sequences", { [SECRET_HEADER]: "invented-wrong-secret-0000" });
    assert.equal(r.status, 401);
    assert.equal(r.body.error, "unauthenticated");
    assert.deepEqual((await getDoc(scratch.db, "x.sequences")).value, SEQUENCES());
  });

  it("a missing secret answers 401 and runs nothing", async () => {
    const r = await call("sequences");
    assert.equal(r.status, 401);
    assert.equal(r.body.error, "unauthenticated");
    assert.deepEqual((await getDoc(scratch.db, "x.sequences")).value, SEQUENCES());
  });

  it("an Origin header answers 403: a page never starts a job", async () => {
    const r = await call("sequences", { [SECRET_HEADER]: SECRET, origin: "http://127.0.0.1:1" });
    assert.equal(r.status, 403);
    assert.equal(r.body.error, "forbidden");
  });

  it("a GET answers 405", async () => {
    const g = await call("sequences", { [SECRET_HEADER]: SECRET }, "GET");
    assert.equal(g.status, 405);
  });

  it("an unknown job answers 404", async () => {
    const r = await call("no-such-job", { [SECRET_HEADER]: SECRET });
    assert.equal(r.status, 404);
    assert.equal(r.body.error, "not-found");
  });

  it("with the secret, sequences writes one dry-run send and moves the enrolment, as the timer does", async () => {
    setNow(SEQ_NOW);
    try {
      const r = await call("sequences", { [SECRET_HEADER]: SECRET });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.job, "sequences");
      assert.equal(r.body.ok, true);
      assert.match(r.body.note, /1 step due: 1 dry run, 0 sent/);
      const D = (await getDoc(scratch.db, "x.sequences")).value,
        rec = D.runs.s1["roster-1"].steps[1];
      assert.equal(rec.dry, true);
      assert.match(rec.on, /^2026-12-09T11:03:00\./);
      assert.equal(D.list[0].sent, 1, "a dry run is not counted as sent");
      const again = await call("sequences", { [SECRET_HEADER]: SECRET });
      assert.match(again.body.note, /0 steps due/);
    } finally {
      setNow(null);
    }
  });
});
