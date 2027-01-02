/* The stored owner name and the skill counts the People start page reads. Filled again when the copy changes. */

import type { Database, Queryable } from "../../db/database.ts";

const READS_LOCK = "crm_people_reads";

const opens = (db: Queryable | Database): db is Database => "transaction" in db && typeof db.transaction === "function";

/** One writer at a time. A database opens a transaction so a reader never sees the tables half empty. */
async function underReads<T>(db: Queryable | Database, fn: (tx: Queryable) => Promise<T>) {
  if (opens(db))
    return db.transaction(async tx => {
      await tx.query("select pg_advisory_xact_lock(hashtext($1))", [READS_LOCK]);
      return fn(tx);
    });
  await db.query("select pg_advisory_xact_lock(hashtext($1))", [READS_LOCK]);
  return fn(db);
}

const SKILL_ROWS = `
insert into crm_person_skill (person_id, key, name)
select p.id, k.key, min(k.name)
  from crm_person p,
  lateral (
    select distinct on (e.key) e.key, e.name from (
      select btrim(x) as name, lower(unaccent(btrim(x))) as key
        from regexp_split_to_table(coalesce(p.skills, ''), '[,;\\r\\n]+') x
      union all
      select s, lower(unaccent(s)) from (
        select btrim(case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then t ->> 'tool' end) as s
          from jsonb_array_elements(p.tools) t
      ) q
    ) e
    where e.name <> ''
    order by e.key, e.name
  ) k
 group by p.id, k.key`;

const SKILL_ROWS_OF = `${SKILL_ROWS.replace(" group by p.id, k.key", "")}
 where p.id = any($1::text[])
 group by p.id, k.key`;

const LIVE_COUNTS = `
insert into crm_skill_live (key, name, n)
select s.key, min(s.name), count(*)
  from crm_person_skill s
  join crm_person p on p.id = s.person_id
 where p.removed_at is null
   and not (p.id like 'candidate:file-%' and p.no_email is not true and not p.do_not_contact and exists (
     select 1 from crm_person c where c.id = p.raw_list ->> 'oneWith' and c.removed_at is null))
 group by s.key`;

/** Set owner_name_search from the manager, for these people and for people whose manager is one of them. Only a name that
    changed is written: each page of a copy names managers of thousands of people. */
export async function refreshOwnerNames(db: Queryable, ids: string[]) {
  if (!ids.length) return;
  await db.query(
    `update crm_person p
        set owner_name_search = m.name_search
       from crm_person m
      where m.id = 'resource:' || p.main_manager_id
        and (p.id = any($1::text[]) or p.main_manager_id in (
          select crm_id from crm_person where id = any($1::text[]) and kind = 'resource'))
        and p.owner_name_search is distinct from m.name_search`,
    [ids]
  );
  await db.query(
    `update crm_person set owner_name_search = null
      where id = any($1::text[]) and owner_name_search is not null
        and (main_manager_id is null or not exists (
          select 1 from crm_person m where m.id = 'resource:' || crm_person.main_manager_id))`,
    [ids]
  );
}

const refillLive = async (db: Queryable) => {
  await db.query("delete from crm_skill_live");
  /* every line counts, so never look people up one by one: in a table that just grew, that takes minutes */
  await db.query("set local enable_nestloop = off");
  await db.query(LIVE_COUNTS);
  await db.query("set local enable_nestloop = on");
};

/** Refresh the skill rows of these people, and the live counts. */
export async function refreshPersonSkills(db: Queryable | Database, ids: string[]) {
  if (!ids.length) return;
  await underReads(db, async tx => {
    const { rows } = await tx.query<{ t: string | null }>("select to_regclass('crm_person_skill') as t");
    if (!rows[0]?.t) return;
    await tx.query("delete from crm_person_skill where person_id = any($1::text[])", [ids]);
    await tx.query(SKILL_ROWS_OF, [ids]);
    await refillLive(tx);
  });
}

/** Refresh the owner name of every person, and the skill rows and live counts. */
export async function rebuildPeopleReads(db: Queryable | Database) {
  await underReads(db, async tx => {
    const { rows } = await tx.query<{ t: string | null }>("select to_regclass('crm_person') as t");
    if (!rows[0]?.t) return;
    /* right after many people came in, the database still plans for the table as it last counted it: maybe empty */
    await tx.query("analyze crm_person");
    await tx.query(
      `update crm_person p
          set owner_name_search = m.name_search
         from crm_person m
        where m.id = 'resource:' || p.main_manager_id
          and p.owner_name_search is distinct from m.name_search`
    );
    await tx.query(
      `update crm_person set owner_name_search = null
        where owner_name_search is not null
          and (main_manager_id is null or not exists (
            select 1 from crm_person m where m.id = 'resource:' || crm_person.main_manager_id))`
    );
    await tx.query("delete from crm_person_skill");
    await tx.query(SKILL_ROWS);
    await refillLive(tx);
  });
}
