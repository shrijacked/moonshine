/* Skill rows follow the people who changed. Invented people only. A scratch database of the server DATABASE_URL names.
   Run: DATABASE_URL=... node --test server/app/crm-copy/read/tests/people-skills-refresh.test.ts */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { createFixtureCrm } from "../../../../connectors/fixtures/crm/index.mjs";
import { createDatabase } from "../../../db/index.ts";
import { testDatabaseUrl } from "../../../db/test-server.ts";
import { scratchDatabase } from "../../../schedule/tests/_scratch.ts";
import { createContractCopy } from "../../contract-copy.ts";
import { ensureCrmCopy } from "../../schema.ts";
import { rebuildPeopleReads, refreshPersonSkills } from "../people-reads.ts";

const SCRATCH = `ms_scratch_skills_${process.pid}`;
const skip = process.env.DATABASE_URL ? false : "DATABASE_URL is not set";
const admin = skip ? null : new pg.Client({ connectionString: testDatabaseUrl("postgres") });
const db = createDatabase({ connectionString: skip ? undefined : testDatabaseUrl(SCRATCH) });

before(async () => {
  if (!admin) return;
  await admin.connect();
  await admin.query(`create database ${SCRATCH}`);
  await ensureCrmCopy(db);
  await db.query(
    `insert into crm_person (id, kind, crm_id, first_name, last_name, skills, name_search)
     values ('candidate:1', 'candidate', '1', 'Invented', 'One', 'alpha, beta', 'invented one'),
            ('candidate:2', 'candidate', '2', 'Invented', 'Two', 'gamma', 'invented two')`
  );
  await rebuildPeopleReads(db);
});
after(async () => {
  if (!admin) return;
  await db.close();
  await admin.query(`drop database if exists ${SCRATCH}`);
  await admin.end();
});

const live = async () => {
  const { rows } = await db.query<{ n: number }>("select count(*)::int as n from crm_skill_live");
  return rows[0].n;
};

test("two skill refreshes at once both succeed", { skip }, async () => {
  await db.query("update crm_person set skills = 'alpha, delta' where id = 'candidate:1'");
  await db.query("update crm_person set skills = 'gamma, epsilon' where id = 'candidate:2'");
  await Promise.all([refreshPersonSkills(db, ["candidate:1"]), refreshPersonSkills(db, ["candidate:2"])]);
  const { rows } = await db.query<{ id: string; key: string }>(
    "select person_id as id, key from crm_person_skill order by person_id, key"
  );
  assert.deepEqual(
    rows.map(r => [r.id, r.key]),
    [
      ["candidate:1", "alpha"],
      ["candidate:1", "delta"],
      ["candidate:2", "epsilon"],
      ["candidate:2", "gamma"]
    ]
  );
});

test("the skill list is never empty while a full refill runs", { skip }, async () => {
  const before = await live();
  assert.ok(before > 0);
  let empty = false;
  const watch = (async () => {
    const end = Date.now() + 2000;
    while (Date.now() < end) {
      if ((await live()) === 0) empty = true;
      await new Promise(r => setTimeout(r, 5));
    }
  })();
  await rebuildPeopleReads(db);
  await watch;
  assert.equal(empty, false);
  assert.ok((await live()) > 0);
});

test("each copy of a CRM leaves the skill counts of the people it holds", { skip }, async () => {
  const { db, drop } = await scratchDatabase();
  try {
    const person = (id: string, skills: string[]) => ({
      ...{ id, name: `Invented ${id}`, headline: null, email: null, location: null },
      ...{ linkedin: null, positions: [], history: [], skills }
    });
    const countsAfter = async (...people: ReturnType<typeof person>[]) => {
      const { connector } = createFixtureCrm({ people }),
        copy = createContractCopy({ db, name: "skills", connector, log: () => {} });
      await copy.start({ kind: "manual" });
      await copy.idle();
      const { rows } = await db.query<{ key: string; n: number }>("select key, n from crm_skill_live order by key");
      return Object.fromEntries(rows.map(r => [r.key, r.n]));
    };
    const stay = ["c", "d", "e", "f"].map(id => person(id, ["Gamma"]));
    assert.deepEqual(await countsAfter(person("a", ["Alpha"]), person("b", ["Alpha", "Beta"]), ...stay), {
      alpha: 2,
      beta: 1,
      gamma: 4
    });
    assert.deepEqual(
      await countsAfter(person("b", ["Beta", "Delta"]), ...stay),
      { beta: 1, delta: 1, gamma: 4 },
      "one person left the CRM and another changed"
    );
  } finally {
    await drop();
  }
});

test(
  "many people who come in at once are counted in time, also when the database last counted an empty table",
  {
    skip
  },
  async () => {
    const { db, drop } = await scratchDatabase();
    try {
      for (const t of ["crm_person", "crm_person_skill"]) {
        await db.query(`alter table ${t} set (autovacuum_enabled = false)`);
      }
      await db.query("insert into crm_person (id, kind, crm_id) values ('candidate:1', 'candidate', '1')");
      await db.query("insert into crm_person_skill values ('candidate:1', 'alpha', 'alpha')");
      for (const t of ["crm_person", "crm_person_skill"]) {
        await db.query(`delete from ${t}`);
        await db.query(`analyze ${t}`);
      }
      await db.query(
        `insert into crm_person (id, kind, crm_id, skills)
       select 'candidate:' || i, 'candidate', i::text, 'alpha, beta, s' || i % 300 from generate_series(1, 20000) i`
      );
      const ids = Array.from({ length: 20_000 }, (_, i) => `candidate:${i + 1}`),
        alpha = async () =>
          (await db.query<{ n: number }>("select n from crm_skill_live where key = 'alpha'")).rows[0]?.n;
      /* each statement has 10 seconds: matched one by one, 20,000 people take longer */
      await refreshPersonSkills(db, ids);
      assert.equal(await alpha(), 20_000);
      await rebuildPeopleReads(db);
      assert.equal(await alpha(), 20_000);
    } finally {
      await drop();
    }
  }
);
