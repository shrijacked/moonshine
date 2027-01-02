-- 0013 People start page, owner sort, and unfiltered skill facet.
alter table crm_person add column if not exists owner_name_search text;

update crm_person p
   set owner_name_search = m.name_search
  from crm_person m
 where m.id = 'resource:' || p.main_manager_id
   and p.owner_name_search is distinct from m.name_search;

create index if not exists crm_person_live_updated
  on crm_person (crm_updated_at desc nulls last, id)
  where removed_at is null;

create index if not exists crm_person_live_owner
  on crm_person (owner_name_search asc nulls last, id)
  where removed_at is null;

create table if not exists crm_person_skill (
  person_id text not null,
  key       text not null,
  name      text not null,
  primary key (person_id, key)
);
create index if not exists crm_person_skill_key on crm_person_skill (key);

create table if not exists crm_skill_live (
  key  text primary key,
  name text not null,
  n    integer not null
);

insert into crm_person_skill (person_id, key, name)
select p.id, k.key, min(k.name)
  from crm_person p,
  lateral (
    select distinct on (e.key) e.key, e.name from (
      select btrim(x) as name, lower(unaccent(btrim(x))) as key
        from regexp_split_to_table(coalesce(p.skills, ''), '[,;\r\n]+') x
      union all
      select s, lower(unaccent(s)) from (
        select btrim(case jsonb_typeof(t) when 'string' then t #>> '{}' when 'object' then t ->> 'tool' end) as s
          from jsonb_array_elements(p.tools) t
      ) q
    ) e
    where e.name <> ''
    order by e.key, e.name
  ) k
 group by p.id, k.key;

insert into crm_skill_live (key, name, n)
select s.key, min(s.name), count(*)
  from crm_person_skill s
  join crm_person p on p.id = s.person_id
 where p.removed_at is null
   and not (p.id like 'candidate:file-%' and p.no_email is not true and not p.do_not_contact and exists (
     select 1 from crm_person c where c.id = p.raw_list ->> 'oneWith' and c.removed_at is null))
 group by s.key;
