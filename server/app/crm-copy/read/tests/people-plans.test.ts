/* Start page, owner sort, and the unfiltered skill facet. Invented people of the shared read world.
   Run: DATABASE_URL=... node --test server/app/crm-copy/read/tests/people-plans.test.ts */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { captureConsole } from "../../tests/scratch-db.ts";
import { plain } from "../../common.ts";
import { enterWorld } from "./_world.ts";
import { call, BASE } from "./_call.ts";
import { parsePeople } from "../requests.ts";
import { whereOf, orderOf } from "../people-sql.ts";

const cap = captureConsole();
let world: Awaited<ReturnType<typeof enterWorld>>;
let db: import("../../schema.ts").Database;
before(async () => {
  world = await enterWorld();
  db = world.db;
  process.env.CRM_MODE = "real";
});
after(async () => {
  cap.restore();
  delete process.env.CRM_MODE;
  if (world) await world.leave();
});
const people = (body: object) => call(db, "POST", `${BASE}/people`, { body });
const direct = async (where: string, params: unknown[] = []) => {
  const { rows }: import("../../../db/database.ts").Rows<{ n: number }> = await db.query(
    `select count(*) as n from crm_person where ${where}`,
    params
  );
  return rows[0].n;
};
const planOf = async (sql: string, params: unknown[] = []) => {
  await db.query("set enable_seqscan = off");
  const { rows }: import("../../../db/database.ts").Rows<{ "QUERY PLAN": string }> = await db.query(
    `explain ${sql}`,
    params
  );
  await db.query("set enable_seqscan = on");
  return rows.map(r => r["QUERY PLAN"]).join("\n");
};

test("find: the total is the direct count of the same words", async () => {
  for (const q of ["kelvorix", "kelvorix dramuth", "zel", "invent"]) {
    const words = plain(q).split(" ");
    const sql = words
      .map((_, i) => `(name_search like '%' || $${i + 1} || '%' or search @@ to_tsquery('simple', $${i + 1} || ':*'))`)
      .join(" and ");
    const a = await people({ q, removed: "without", limit: 1 });
    assert.equal(a.total, await direct(`removed_at is null and ${sql}`, words), `q "${q}"`);
    assert.ok(a.total > 0, `"${q}" finds nobody: the oracle is empty too`);
  }
});

test("owner sort matches a JavaScript sort of the manager name", async () => {
  const a = await people({ sort: "owner", dir: "asc", limit: 50, removed: "without" });
  const { rows }: import("../../../db/database.ts").Rows<{ id: string; owner: string | null }> = await db.query(
    `select p.id, m.name_search as owner
       from crm_person p
       left join crm_person m on m.id = 'resource:' || p.main_manager_id
      where p.removed_at is null`
  );
  const want = [...rows]
    .sort((x, y) => {
      if (x.owner == null && y.owner == null) return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
      if (x.owner == null) return 1;
      if (y.owner == null) return -1;
      if (x.owner !== y.owner) return x.owner < y.owner ? -1 : 1;
      return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
    })
    .slice(0, 50)
    .map(r => r.id);
  assert.deepEqual(
    a.people.map((p: { id: string }) => p.id),
    want
  );
});

test("unfiltered skill facet matches the current split", async () => {
  const a = await people({ facets: ["skill"], limit: 1 });
  const { rows }: import("../../../db/database.ts").Rows<{ v: string; n: number }> = await db.query(
    `select min(k.name) as v, count(*)::int as n from crm_person p, lateral (
      select distinct on (e.key) e.key, e.name from (
        select btrim(x) as name, lower(unaccent(btrim(x))) as key from regexp_split_to_table(coalesce(p.skills, ''), '[,;\\r\\n]+') x
        union all select s, lower(unaccent(s)) from (select btrim(case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then t ->> 'tool' end) as s from jsonb_array_elements(p.tools) t) q) e
      where e.name <> '' order by e.key, e.name) k
    where p.removed_at is null
      and not (p.id like 'candidate:file-%' and p.no_email is not true and not p.do_not_contact and exists (
        select 1 from crm_person c where c.id = p.raw_list ->> 'oneWith' and c.removed_at is null))
    group by k.key order by n desc, min(k.name) limit 30`
  );
  assert.deepEqual(a.facets.skill, rows);
});

test("the start page plan uses crm_person_live_updated", async () => {
  const req = parsePeople({});
  const w = whereOf(req);
  const sql = `select p.id from crm_person p where ${w.sql} order by ${orderOf(req, w.P)} limit 50`;
  const plan = await planOf(sql, w.P.list);
  assert.match(plan, /crm_person_live_updated/);
});

test("the owner sort plan uses crm_person_live_owner", async () => {
  const req = parsePeople({ sort: "owner", dir: "asc" });
  const w = whereOf(req);
  const sql = `select p.id from crm_person p where ${w.sql} order by ${orderOf(req, w.P)} limit 50`;
  const plan = await planOf(sql, w.P.list);
  assert.match(plan, /crm_person_live_owner/);
});
