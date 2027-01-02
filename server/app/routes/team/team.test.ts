/* Contract tests of the team part, against the real router over real HTTP on a scratch database
   `zz_api_team_<pid>_<hex>` this file creates, migrates, seeds with state J12 and drops.
   Run: DATABASE_URL="postgres://app@127.0.0.1:54329/app_test" node --test 'server/app/routes/team/*.test.ts'
   DATABASE_URL only names the server: nothing is written to that database itself. Every value typed here is invented. */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createRequire } from "node:module";
import { createDatabase } from "../../db/index.ts";
import { createAppRouter } from "../../router.ts";
import { loadState } from "../../seed/index.ts";
import { teamReadSchema } from "../../../../src/contracts/screens/api-team.ts";
import { readTeam } from "../../usecases/team/read-team.ts";
import { useSignIn } from "../../identity/signin.ts";
import { createRequestHandler } from "../../identity/gate.ts";
import { invitationCheck } from "../../identity/invitations.ts";
import createLocal from "../../../../connectors/sign-in/local/index.ts";
import { portOf } from "../../../port-of.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATE = path.resolve(HERE, "../../migrations/run.ts");
const PARTNER = "partner-helene";
const member = "member-ruben";
const OTHER_TEAM_MEMBER = "member-joris";
const HOME_TEAM = "team-harbour";
const OTHER_TEAM = "team-delta";

let adminUrl, scratchName, db, server, base;

const as = (who: string) => ({ "x-app-test-person": who });
async function call(method: string, pathname: string, who: string | null | undefined, body?: unknown) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: { ...(who ? as(who) : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, sql: res.headers.get("x-app-sql") };
}
const act = (name, who, body) => call("POST", `/api/actions/${name}`, who, body);
const screen = (id, who, qs = "") => call("GET", `/api/screens/${id}${qs}`, who);
const count = async (table, where = "true", params: unknown[] = []) =>
  Number((await db.query(`select count(*)::int as n from ${table} where ${where}`, params)).rows[0].n);

/** A db port that counts the statements one read runs. */
const counting = () => {
  let n = 0;
  return {
    port: {
      query: (t, p) => {
        n += 1;
        return db.query(t, p);
      }
    },
    n: () => n
  };
};

describe("api-team", () => {
  before(async () => {
    adminUrl = process.env.DATABASE_URL;
    assert.ok(adminUrl, "DATABASE_URL is not set: these tests need the local Postgres");
    assert.ok(["127.0.0.1", "localhost"].includes(new URL(adminUrl).hostname), "tests run on the local Postgres only");
    scratchName = `zz_api_team_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(adminUrl);
    u.pathname = `/${scratchName}`;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`create database "${scratchName}"`);
    await admin.end();
    const m = spawnSync(process.execPath, [MIGRATE, "up"], {
      env: { ...process.env, DATABASE_URL: u.toString() },
      encoding: "utf8"
    });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    db = createDatabase({ connectionString: u.toString(), applicationName: "app-api-team-test" });
    await loadState("J12", { db, now: new Date(), env: { APP_TWIN: "1" } });
    const router = await createAppRouter({ db, twin: true, roots: [HERE] });
    assert.deepEqual(router.report().failed, [], "every team route file loads");
    server = http.createServer((req, res) => router.handle(req, res, new URL(req.url ?? "/", "http://127.0.0.1")));
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  });

  after(async () => {
    if (server)
      await new Promise(resolve => {
        server.closeAllConnections();
        server.close(resolve);
      });
    if (db) await db.close();
    if (!scratchName) return;
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`drop database if exists "${scratchName}" with (force)`);
    const left = await admin.query("select count(*)::int as n from pg_database where datname = $1", [scratchName]);
    await admin.end();
    assert.equal(left.rows[0].n, 0, "no scratch database of this part is left");
  });

  it("no identity: the read and an action answer 401", async () => {
    assert.equal((await screen("team", null)).status, 401);
    assert.equal((await act("add-member", null, {})).status, 401);
  });

  it("the team screen answers its schema, with the identity statement, the team SQL and the document reads", async () => {
    const r = await screen("team", PARTNER);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(teamReadSchema.safeParse(r.body).success, "team matches its schema");
    assert.equal(r.sql, "3", "identity, team SQL, then the documents in one statement");
    const c = counting();
    await readTeam(c.port, HOME_TEAM);
    assert.equal(c.n(), 2, "team SQL plus the documents in one statement");
  });

  it("twin seed with empty documents: open needs and interviews are 0, not the leftover tables", async () => {
    const team = (await screen("team", PARTNER)).body.data;
    assert.equal(team.totals.openNeeds, 0);
    assert.equal(team.totals.interviews, 0);
    for (const m of team.members) {
      assert.equal(m.week.openNeeds, 0);
      assert.equal(m.week.interviews, 0);
    }
  });

  it("one open need owned by two members counts once in totals.openNeeds", async () => {
    const team = (await screen("team", PARTNER)).body.data;
    const names = team.members.filter(m => m.role !== "partner").map(m => m.name);
    const leadName = team.members.find(m => m.role === "partner").name;
    await db.query(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value`,
      [
        "x.needs",
        JSON.stringify({
          d: [
            {
              id: "need-shared",
              need: "Invented shared need",
              state: "open",
              own: [{ n: leadName }, { n: names[0] }]
            }
          ]
        })
      ]
    );
    const after = (await screen("team", PARTNER)).body.data;
    assert.equal(after.totals.openNeeds, 1);
    await db.query("delete from app_state where key = $1", ["x.needs"]);
  });

  it("the team screen carries the team, its members, and who may edit", async () => {
    const team = (await screen("team", PARTNER)).body.data;
    assert.equal(team.team.name, "Team Harbour");
    assert.equal(team.team.partner.name, "Hélène Ter Borcht");
    assert.equal(team.viewer.canEdit, true);
    const ruben = team.members.find(m => m.memberId === member);
    assert.equal(ruben.name, "Ruben Oostkamp");
    assert.deepEqual(
      ruben.industries.map(i => i.industry),
      ["Rail"]
    );
    assert.equal(ruben.accounts.total, 3);
    assert.equal(ruben.week.interviewTarget, 5);
    assert.ok(!team.members.some(m => m.memberId === OTHER_TEAM_MEMBER), "a member of another team is not in My team");
    const memberView = (await screen("team", member)).body.data;
    assert.equal(memberView.viewer.canEdit, false, "a member reads the team, never edits");
    const other = (await screen("team", PARTNER, `?t=${OTHER_TEAM}`)).body.data;
    assert.equal(other.viewer.canEdit, false, "another team opens read only");
    assert.ok(other.members.some(m => m.memberId === OTHER_TEAM_MEMBER));
    assert.equal((await screen("team", PARTNER, "?t=team-none")).status, 404);
  });

  it("a member is refused on each partner action, with the reason, and nothing is written", async () => {
    const tables = ["member", "membership", "member_industry"];
    const before = await Promise.all(tables.map(t => count(t)));
    const reason = "Only a partner changes the team.";
    const cases: [string, unknown][] = [
      [
        "add-member",
        { name: "Ada Brouwersveld", nexusIdentity: "ada.zz@invented.invalid", teamId: HOME_TEAM, industries: [] }
      ],
      ["withdraw-invitation", { memberId: member }],
      ["remove-member", { memberId: member }],
      ["change-role", { memberId: member, role: "partner" }]
    ];
    for (const [name, body] of cases) {
      const r = await act(name, member, body);
      assert.equal(r.status, 403, name);
      assert.deepEqual(r.body, { error: { code: "forbidden", message: reason, field: null } }, name);
    }
    assert.deepEqual(await Promise.all(tables.map(t => count(t))), before, "no row written by a refused action");
  });

  it("a partner adds a pending member to their team; a taken identity and another team are refused", async () => {
    const before = await count("member");
    const r = await act("add-member", PARTNER, {
      name: "Ada Brouwersveld",
      nexusIdentity: "ada.brouwersveld@invented.invalid",
      teamId: HOME_TEAM,
      industries: ["Energy", "energy", "Rail"]
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const pendingId = r.body.changes.find(c => c.record === "member").id;
    assert.equal(await count("member"), before + 1);
    const team = (await screen("team", PARTNER)).body.data;
    const ada = team.members.find(m => m.memberId === pendingId);
    assert.equal(ada.pending, true);
    assert.equal(team.totals.pending, 1);
    assert.deepEqual(ada.industries.map(i => i.industry).sort(), ["Energy", "Rail"]);
    const dup = await act("add-member", PARTNER, {
      name: "Ada Twee",
      nexusIdentity: "ada.brouwersveld@invented.invalid",
      teamId: HOME_TEAM,
      industries: []
    });
    assert.equal(dup.status, 409);
    const foreign = await act("add-member", PARTNER, {
      name: "Ada Drie",
      nexusIdentity: "ada.drie@invented.invalid",
      teamId: OTHER_TEAM,
      industries: []
    });
    assert.equal(foreign.status, 403);
    assert.equal(await count("member"), before + 1);
  });
});

/* Document-only install: migrations, local sign-in, no APP_TWIN, leftover `need` table empty. */
describe("api-team documents", () => {
  const pgDocs = createRequire(import.meta.url)("pg");
  const PASSWORD = "Invented-pass-0130!";
  let docsAdmin, docsName, docsDb, docsRaw, docsServer, docsBase, docsLocal, docsCookie;

  const docsCall = async (
    method: string,
    pathname: string,
    { cookie, body }: { cookie?: string | null; body?: unknown } = {}
  ) => {
    const headers: { [name: string]: string } = { origin: docsBase };
    if (cookie) headers.cookie = cookie;
    if (body) headers["content-type"] = "application/json";
    const res = await fetch(`${docsBase}${pathname}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.getSetCookie() };
  };
  const sessionPair = (setCookie: string[]) =>
    setCookie.map(s => s.split(";")[0]).find(p => /session_token=/.test(p)) ?? null;

  before(async () => {
    docsAdmin = process.env.DATABASE_URL;
    assert.ok(docsAdmin, "DATABASE_URL is not set: these tests need the local Postgres");
    docsName = `zz_api_team_docs_${process.pid}_${randomBytes(3).toString("hex")}`;
    const u = new URL(docsAdmin);
    u.pathname = `/${docsName}`;
    const admin = new pgDocs.Client({ connectionString: docsAdmin });
    await admin.connect();
    await admin.query(`create database "${docsName}"`);
    await admin.end();
    const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: u.toString() };
    delete env.APP_TWIN;
    delete env.APP_MIGRATE_ALLOW_REMOTE;
    const m = spawnSync(process.execPath, [MIGRATE, "up"], { env, encoding: "utf8" });
    assert.equal(m.status, 0, `migrations failed: ${m.stderr}`);
    docsDb = createDatabase({ connectionString: u.toString(), applicationName: "app-api-team-docs-test" });
    docsRaw = new pgDocs.Client({ connectionString: u.toString() });
    await docsRaw.connect();
    let handleApi: ReturnType<typeof createRequestHandler> | undefined;
    docsServer = http.createServer((req, res) => handleApi?.(req, res, new URL(req.url ?? "/", "http://x")));
    await new Promise(resolve => docsServer.listen(0, "127.0.0.1", resolve));
    docsBase = `http://127.0.0.1:${portOf(docsServer)}`;
    docsLocal = createLocal({
      settings: null,
      env: { DATABASE_URL: u.toString(), PORT: String(portOf(docsServer)) },
      mayJoin: invitationCheck(docsDb, { env: {} }),
      limits: false
    });
    useSignIn(docsLocal, "local");
    const app = await createAppRouter({ db: docsDb, twin: false });
    handleApi = createRequestHandler({
      app,
      signIn: docsLocal,
      productName: "Invented Product",
      env: { PORT: String(portOf(docsServer)) }
    });
    const up = await docsCall("POST", "/api/auth/sign-up/email", {
      body: { email: "lena.lead@example.com", password: PASSWORD, name: "Lena Lead" }
    });
    assert.equal(up.status, 200, JSON.stringify(up.body));
    docsCookie = sessionPair(up.setCookie);
    const team = await docsCall("POST", "/api/welcome/first-team", {
      cookie: docsCookie,
      body: { teamName: "Invented Team" }
    });
    assert.equal(team.status, 200, JSON.stringify(team.body));
    const leftover = await docsRaw.query("select count(*)::int as n from need");
    assert.equal(leftover.rows[0].n, 0, "leftover need table stays empty");
    await docsRaw.query("insert into app_state (key, value) values ($1, $2::jsonb)", [
      "x.needs",
      JSON.stringify({
        d: [
          { id: "need-docs-1", need: "Invented open need one", state: "open", own: [{ n: "Lena Lead" }] },
          { id: "need-docs-2", need: "Invented open need two", state: "open", own: [{ n: "Lena Lead" }] }
        ]
      })
    ]);
  });

  after(async () => {
    useSignIn(null);
    if (docsServer)
      await new Promise(resolve => {
        docsServer.closeAllConnections();
        docsServer.close(resolve);
      });
    await docsLocal?.close?.();
    if (docsRaw) await docsRaw.end();
    if (docsDb) await docsDb.close();
    if (!docsName) return;
    const admin = new pgDocs.Client({ connectionString: docsAdmin });
    await admin.connect();
    await admin.query(`drop database if exists "${docsName}" with (force)`);
    await admin.end();
  });

  it("document-only install: two open needs make week.openNeeds 2", async () => {
    const r = await docsCall("GET", "/api/screens/team", { cookie: docsCookie });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const lead = r.body.data.members.find((m: { name: string }) => m.name === "Lena Lead");
    assert.equal(lead.week.openNeeds, 2, "week.openNeeds was 0, leftover need table is empty");
  });

  it("an unreadable needs document leaves the need figures null and still answers the team", async () => {
    await docsDb.query(
      `insert into app_state (key, value) values ('x.needs', '"nope"'::jsonb)
       on conflict (key) do update set value = excluded.value`
    );
    const r = await docsCall("GET", "/api/screens/team", { cookie: docsCookie });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(teamReadSchema.safeParse(r.body).success, JSON.stringify(r.body));
    assert.ok(r.body.data.members.length > 0);
    assert.equal(r.body.data.totals.openNeeds, null);
    assert.equal(r.body.data.totals.interviews, null);
    for (const m of r.body.data.members) {
      assert.equal(m.week.openNeeds, null);
      assert.equal(m.week.interviews, null);
      assert.equal(m.week.underPace, null);
    }
  });
});
