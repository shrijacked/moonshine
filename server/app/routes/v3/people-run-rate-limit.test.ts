/* A people-search run waits when the connector says rate-limited. Invented people only.
   Run: DATABASE_URL=... node --test server/app/routes/v3/people-run-rate-limit.test.ts */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { scratch } from "../../found/_harness.ts";
import { MARK } from "../../usecases/setup/start.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { ApiError } = await import(pathToFileURL(path.join(HERE, "../../router.ts")).href);
const { forgetSettings } = await import(pathToFileURL(path.join(HERE, "../../../settings/load.ts")).href);
const { ConnectorError } = await import(pathToFileURL(path.join(HERE, "../../../connectors/errors.ts")).href);
const DOOR = await import(pathToFileURL(path.join(HERE, "../../found/people-connector.ts")).href);
const RUN = await import(pathToFileURL(path.join(HERE, "people-run.ts")).href);
const PS = await import(pathToFileURL(path.join(HERE, "people-search.ts")).href);
const ROUTES = [...PS.routes, ...RUN.routes];
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");

let S: Awaited<ReturnType<typeof scratch>>;
before(async () => {
  S = await scratch("rate-limit", { found: false });
  const m = spawnSync(process.execPath, [MIGRATE, "up"], {
    env: { ...process.env, DATABASE_URL: S.url },
    encoding: "utf8"
  });
  assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
  await S.db.query("insert into app_state (key, value, updated_by) values ($1, '{}'::jsonb, 'rate-limit')", [MARK]);
  process.env.MOONSHINE_SETTINGS = path.join(HERE, "../../found/settings-sample.test.yaml");
  forgetSettings();
});
after(async () => {
  if (S) await S.drop();
  delete process.env.MOONSHINE_SETTINGS;
  forgetSettings();
});

async function call(method: string, p: string, body?: unknown, params: { [key: string]: string } = {}) {
  const r = ROUTES.find(x => x.method === method && x.path === p);
  if (!r) throw new Error(`no route ${method} ${p}`);
  return r.handler({
    req: { headers: { "x-vibe-auth-via": "session", "x-vibe-user-id": "u-guard" } },
    res: {},
    requestId: "guard",
    twin: false,
    params,
    query: new URLSearchParams(),
    db: S.db,
    readJson: async () => body,
    json: () => {},
    fail: (c: string, m: string, f: string | null = null) => {
      throw new ApiError(c, m, f);
    }
  });
}

test("a rate-limited page keeps the run running until retryAt", { timeout: 40_000 }, async () => {
  DOOR.plantForTests();
  DOOR.plantForTests("sample", "search", async ({ page }: { page: number }) => {
    if (page === 1) throw Object.assign(new ConnectorError("rate-limited", "invented: wait"), { retryAfter: 60 });
    return { people: [], total: null, next: null };
  });
  const a = await call("POST", "/api/v3/people-search/run", {
    criteria: { fields: { loc: { inc: ["Belgium"] } } },
    max: 10
  });
  assert.equal(a.status, "running");
  assert.ok(a.retryAt, "retryAt is set");
  assert.ok(Date.parse(a.retryAt) - Date.now() > 50000, "retryAt follows retryAfter");
});

const LIMIT = 20 * 3600;
const person = (n: number) => ({
  id: `inv-wait-${n}`,
  name: `Invented wait ${n}`,
  headline: null,
  location: null,
  url: null,
  positions: [],
  education: [],
  skills: [],
  languages: []
});

test("a wait just under 20 hours keeps the run running", { timeout: 40_000 }, async () => {
  DOOR.plantForTests();
  DOOR.plantForTests("sample", "search", async ({ page }: { page: number }) => {
    if (page === 2)
      throw Object.assign(new ConnectorError("rate-limited", "invented: wait"), { retryAfter: LIMIT - 1 });
    return { people: [person(1)], total: null, next: 2 };
  });
  const started = await call("POST", "/api/v3/people-search/run", {
    criteria: { fields: { loc: { inc: ["Belgium"] } } },
    max: 10
  });
  const a = await call("POST", "/api/v3/people-search/run", { runId: started.runId, max: 10 });
  assert.equal(a.status, "running");
  assert.equal(a.waiting, true);
  const kept = await call("GET", "/api/v3/people-search/run/:id", undefined, { id: a.runId });
  assert.deepEqual(
    kept.people.map((p: { id: string }) => p.id),
    ["inv-wait-1"]
  );
});

test(
  "a wait over 20 hours ends the run, keeps the people found, and says when to try again",
  { timeout: 40_000 },
  async () => {
    let asked = 0;
    DOOR.plantForTests();
    DOOR.plantForTests("sample", "search", async ({ page }: { page: number }) => {
      asked++;
      if (page === 2)
        throw Object.assign(new ConnectorError("rate-limited", "invented: wait"), { retryAfter: LIMIT + 1 });
      return { people: [person(1)], total: null, next: 2 };
    });
    const before = Date.now();
    const started = await call("POST", "/api/v3/people-search/run", {
      criteria: { fields: { loc: { inc: ["Belgium"] } } },
      max: 10
    });
    const a = await call("POST", "/api/v3/people-search/run", { runId: started.runId, max: 10 });
    assert.equal(a.status, "failed");
    assert.equal(a.waiting, undefined);
    const kept = await call("GET", "/api/v3/people-search/run/:id", undefined, { id: a.runId });
    assert.deepEqual(
      kept.people.map((p: { id: string }) => p.id),
      ["inv-wait-1"]
    );
    assert.match(String(a.error), /try again/i);
    const when = String(a.error).match(/\w{3}, \d{2} \w{3} \d{4} \d{2}:\d{2}:\d{2} GMT/);
    assert.ok(when, String(a.error));
    const at = Date.parse(when[0]);
    assert.ok(
      at >= before + (LIMIT + 1) * 1000 - 5000 && at <= Date.now() + (LIMIT + 1) * 1000 + 5000,
      String(a.error)
    );
    const again = await call("POST", "/api/v3/people-search/run", { runId: a.runId, max: 10 });
    assert.equal(again.status, "failed");
    assert.equal(asked, 2, "no further paid call");
  }
);
