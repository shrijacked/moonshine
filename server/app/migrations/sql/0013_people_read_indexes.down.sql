drop table crm_skill_live;
drop table crm_person_skill;
drop index if exists crm_person_live_owner;
drop index if exists crm_person_live_updated;
alter table crm_person drop column if exists owner_name_search;
