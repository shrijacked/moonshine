/* The PDL vendor query. Copied from the people-search route; the logic is unchanged. */

import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROLE_CONCEPTS } from "../../../../server/app/routes/v3/_ai-read-search.ts";
import type { Criteria, CriteriaField as Field } from "../../../../server/connectors/contracts/people-search.ts";
import { FIELD_MAP, FILTERS, LISTED, NOT_SEARCHED, split, vendorOf } from "./query-fields.ts";

export type Clause = import("../../../../server/connectors/contracts/_shapes.ts").JsonObject;
export type Query = { bool: { must: Clause[]; should?: Clause[]; must_not?: Clause[] } };
export type Fields = { [id: string]: Field };
export type Widen = {
  kind: string;
  value: string;
  industry?: string;
  profile?: { title: string; country: string | null; industry: string | null; skills: string[] };
};

const isRec = (v: unknown): v is { [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown) =>
  Array.isArray(v) ? v.flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : [])).slice(0, 50) : [];
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const anyOf = (field: string, values: string[], kind = "match") => ({
  bool: { should: values.map(v => ({ [kind]: { [field]: kind === "term" ? v.toLowerCase() : v } })) }
});
const singular = (t: string) => t.replace(/([^s])s$/, "$1");
export function titleForms(titles: string[]) {
  const out: string[] = [];
  for (const t of titles) {
    const l = t.toLowerCase().replace(/\s+/g, " ").trim();
    for (const f of [l, singular(l)]) if (f && !out.includes(f)) out.push(f);
  }
  return out;
}
/* The vendor matches job_title as a whole title (live: "Software Engineer"
   4,070 does not hold "Senior Software Engineer" 1,222). */
export const WILD_MAX = 20;
/** A value for a wildcard: lower case, no star or question mark typed by the user, single spaces. */
export const wildValue = (v: unknown) => String(v).toLowerCase().replace(/[*?]/g, "").replace(/\s+/g, " ").trim();
/** Drops a value that contains another value of the same list ("senior software engineer" beside "software engineer"). */
const dropContaining = (xs: string[]) => {
  const u = [...new Set(xs.filter(Boolean))];
  return u.filter(x => !u.some(y => y !== x && x.includes(y)));
};
/** The plan of a request with fields: which titles and fields of study go out as wildcards, which exact. */
export function wildPlan(c: { fields?: unknown }) {
  const F = cleanFields(c.fields),
    inc = (id: string) => (F[id] ? F[id].inc : []);
  const typed = inc("field").filter(v => !studyCategory(v));
  const studies = dropContaining(typed.map(wildValue));
  const rawOf = (list: string[], w: string) => list.find(x => wildValue(x) === w) || w;
  const f = { wild: studies.slice(0, WILD_MAX), exact: studies.slice(WILD_MAX) };
  return { studies: f, exactOnly: f.exact.map(v => ({ field: "field", value: rawOf(typed, v) })) };
}
const HERE = path.dirname(fileURLToPath(import.meta.url));
/*
   The 4 degree levels (Z4), each a list of the vendor's degree values (education.degrees): degree-levels.json beside this file, read at run time. */
export const STUDY_CATEGORIES: { [name: string]: string[] } = (() => {
  try {
    const c = JSON.parse(readFileSync(path.join(HERE, "study-categories.json"), "utf8")).categories;
    return c && typeof c === "object" ? c : {};
  } catch {
    return {};
  }
})();
/** The category of a typed field of study (its name, any case, with at least one value), or null. */
export const studyCategory = (v: unknown) => {
  const l = String(v).trim().toLowerCase();
  const k = Object.keys(STUDY_CATEGORIES).find(n => n.toLowerCase() === l);
  return k && Array.isArray(STUDY_CATEGORIES[k]) && STUDY_CATEGORIES[k].length ? k : null;
};
const DEGREE_FILE = path.join(HERE, "degree-levels.json");
let degreeCache: { mtime: number; levels: { [name: string]: string[] } } = { mtime: -1, levels: {} };
/** The degree levels of degree-levels.json, read at run time: the file is read again when it changes (no value is copied into the code). */
export function degreeLevels(): { [name: string]: string[] } {
  let m = -1;
  try {
    m = statSync(DEGREE_FILE).mtimeMs;
  } catch {
    return {};
  }
  if (m !== degreeCache.mtime) {
    try {
      degreeCache = { mtime: m, levels: JSON.parse(readFileSync(DEGREE_FILE, "utf8")).levels || {} };
    } catch {
      degreeCache = { mtime: m, levels: {} };
    }
  }
  return degreeCache.levels;
}
const DEGREE_ALIAS: Record<string, string> = {
  "bachelor's degree": "Bachelor",
  "master's degree": "Master",
  phd: "Doctorate"
};
/** The degree level of a typed degree (its name, any case, or an alias), or null. */
export const degreeLevel = (v: unknown) => {
  const l = String(v).trim().toLowerCase(),
    L = degreeLevels();
  const k = Object.keys(L).find(n => n.toLowerCase() === l) || DEGREE_ALIAS[l] || null;
  return k && Array.isArray(L[k]) && L[k].length ? k : null;
};

export const exactOnlyOf = (c: { fields?: unknown }) => wildPlan(c).exactOnly;
const nameClauses = (field: string, name: unknown): Clause[] => {
  const l = String(name).trim().toLowerCase();
  return [{ term: { [field]: l } }, { prefix: { [field]: `${l} ` } }];
};
const lower = (xs: string[]) => xs.map(x => x.toLowerCase());

const PLACE_FIELDS = ["location_name", "location_locality", "location_region", "location_country"];
const postCode = (v: string) => {
  const m = /^[A-Za-z0-9]+(?:[ -][A-Za-z0-9]+)?/.exec(v.trim());
  const t = m ? m[0] : v.trim();
  return /\d/.test(t.split(" ")[0]) ? t.split(" ")[0] : t;
};
const rangeOf = (r: unknown): [number | null, number | null] | null =>
  Array.isArray(r) && r.length === 2 ? [num(r[0]), num(r[1])] : null;
export const WHEN_FIELDS = ["titles", "comp"];
export const whenOf = (v: unknown) => (v === "past" || v === "any" ? v : "current");
/* fields.key may carry `groups`: a list of groups, each a list of words or phrases. Each group is ONE must
   condition ("at least one word of this group"), so a person matches every group. Without groups, inc keeps its meaning (one group).
   Limits: at most KEY_GROUPS_MAX groups, KEY_GROUP_WORDS_MAX words a group, KEY_WORD_CHARS_MAX characters a
   word; a word over a limit is dropped and counted (the answer's keywordsCut, as excludeCut); an empty word or group is dropped silently,
   as list() drops an empty value. Words are compared in lower case; doubles are removed inside a group. */
export const KEY_GROUPS_MAX = 8;
export const KEY_GROUP_WORDS_MAX = 40;
export const KEY_WORD_CHARS_MAX = 60;
/* A phrase clause on each: one word or a phrase of words in that order. */
export const KEY_FIELDS = ["job_title.text", "summary", "skills", "experience.title.name.text", "experience.summary"];
/** The clauses of one keyword: a phrase on each field of KEY_FIELDS, lower case. */
export const keyClauses = (w: unknown) => KEY_FIELDS.map(f => ({ match_phrase: { [f]: String(w).toLowerCase() } }));
/** One keyword condition: at least one word of the list, in any field of KEY_FIELDS. */
export const keyCondition = (words: string[]) => ({ bool: { should: words.flatMap(keyClauses) } });
const keyWord = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
/** One group's words cleaned and limited; what a limit leaves out is added to `cut`. */
function keyGroup(raw: unknown, cut: { groups: number; words: number; long: number }) {
  const out: string[] = [];
  const seen = new Set();
  for (const v of Array.isArray(raw) ? raw : []) {
    const w = keyWord(v);
    if (!w) continue;
    if (w.length > KEY_WORD_CHARS_MAX) {
      cut.long += 1;
      continue;
    }
    const l = w.toLowerCase();
    if (seen.has(l)) continue;
    seen.add(l);
    if (out.length >= KEY_GROUP_WORDS_MAX) {
      cut.words += 1;
      continue;
    }
    out.push(w);
  }
  return out;
}
/** The keyword groups of a search: { groups: [[word]] | null, cut: { groups, words, long } }. `loose`: keywords given outside the groups
    (inc, the old key); those that are in no group make one more group, last (today's meaning of inc). No group left: groups null. */
export function keyGroupsOf(groups: unknown, loose: unknown[] = []) {
  const cut = { groups: 0, words: 0, long: 0 };
  if (!Array.isArray(groups)) return { groups: null, cut };
  const out: string[][] = [];
  for (const g of groups) {
    const w = keyGroup(g, cut);
    if (w.length) out.push(w);
  }
  if (!out.length) return { groups: null, cut };
  const inGroups = new Set(out.flat().map(w => w.toLowerCase()));
  const rest = keyGroup(
    loose.filter(k => typeof k === "string" && !inGroups.has(keyWord(k).toLowerCase())),
    cut
  );
  if (rest.length) out.push(rest);
  if (out.length > KEY_GROUPS_MAX) {
    cut.groups += out.length - KEY_GROUPS_MAX;
    out.length = KEY_GROUPS_MAX;
  }
  return { groups: out, cut };
}
/** What the limits of the keyword groups left out of a request body's criteria: { groups, words, long }, or null when nothing. */
export function keywordsCutOf(rawCriteria: unknown) {
  const raw: Record<string, unknown> = isRec(rawCriteria) ? rawCriteria : {};
  const f = isRec(raw.fields) && !Array.isArray(raw.fields) ? raw.fields : null;
  const k = f && isRec(f.key) ? f.key : null;
  if (!k || !Array.isArray(k.groups)) return null;
  const { cut } = keyGroupsOf(k.groups, [...list(raw.keywords), ...list(k.inc)]);
  return cut.groups || cut.words || cut.long ? cut : null;
}
/** The fields of body.criteria.fields, cleaned: { <id>: { inc, exc, range, when?, groups? } }; when only on titles and comp, only when past
    or any, and on lang, only when all (a person speaks every one; else any one of them); groups only on key (keyGroupsOf, the loose keywords joined in buildQuery). */
export function cleanFields(v: unknown) {
  const out: Fields = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [id, f] of Object.entries(v).slice(0, 60)) {
    if (!/^[a-z0-9_-]{1,30}$/.test(id) || !f || typeof f !== "object") continue;
    const x: Field = { inc: list(f.inc), exc: list(f.exc), range: rangeOf(f.range) };
    if (WHEN_FIELDS.includes(id) ? whenOf(f.when) !== "current" : id === "lang" && f.when === "all") x.when = f.when;
    if (
      id === "titles" &&
      f.employer &&
      typeof f.employer === "object" &&
      Object.hasOwn(ROLE_CONCEPTS, f.employer.concept)
    )
      x.employer = { concept: f.employer.concept };
    if (x.range && x.range[0] == null && x.range[1] == null) x.range = null;
    if (id === "key") {
      const g = keyGroupsOf(f.groups).groups;
      if (g) x.groups = g;
    }
    if (x.inc.length || x.exc.length || x.range || x.groups) out[id] = x;
  }
  return out;
}
const uniq = (xs: string[]) => {
  const seen = new Set();
  return xs.filter(x => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** The usual job title word of a vendor level, used to rank (never to filter). */
/* true = a filter: inside the field its values are alternatives, across fields all must hold. false = switched off:
   not sent at all (not as a filter, not as an exclusion, never as a silent ranking clause) and named in notSearched. A request without fields (an old caller) is not affected. */

/* Seniority filters on the vendor's level alone. */

export function employerClause(
  row: { industries: readonly string[]; subroles: readonly string[] } | null | undefined,
  when: unknown
) {
  if (!row) return null;
  const cur = whenOf(when) === "current";
  return {
    bool: {
      must: [
        { terms: { [cur ? "industry" : "experience.company.industry"]: [...row.industries] } },
        { terms: { [cur ? "job_title_sub_role" : "experience.title.sub_role"]: [...row.subroles] } }
      ]
    }
  };
}
const anyPlaceField = (l: string): Clause[] => PLACE_FIELDS.map(f => ({ match: { [f]: l } }));
/** The connector's own reading of a place (its clauses, any of them) and of a language (the vendor's names of it, any of them). */
export function buildQuery(c: Criteria, placeClauses = anyPlaceField, tongue = (v: string) => [v]): Query {
  const F = cleanFields(c.fields),
    inc = (id: string) => (F[id] ? F[id].inc : []),
    exc = (id: string) => (F[id] ? F[id].exc : []);
  const titles = uniq([...c.titles, ...inc("titles")]),
    locations = uniq([...c.locations, ...inc("loc")]),
    companies = uniq([...c.companies, ...inc("comp")]);
  const skills = uniq([...c.skills, ...inc("skills")]),
    keywords = uniq([...c.keywords, ...inc("key")]),
    languages = uniq([...c.languages, ...inc("lang")]);
  /* Without fields
     (an old caller), the old key works as before. */
  const withF = c.fields != null && typeof c.fields === "object" && !Array.isArray(c.fields);
  const indSplit = split("ind", withF ? uniq([...c.industries, ...inc("ind")]) : []),
    industries = withF ? [] : uniq(c.industries);
  const yr = F.years?.range ? F.years.range : null;
  const must: Clause[] = [];
  const should: Clause[] = [];
  const mustNot: Clause[] = [];
  const plan = withF ? wildPlan(c) : null;
  const tWhen = whenOf(F.titles?.when),
    cWhen = whenOf(F.comp?.when);
  const mpT = (f: string) => ({ match_phrase: { "job_title.text": f } }),
    mpX = (f: string) => ({ match_phrase: { "experience.title.name.text": f } });
  const emp = F.titles?.employer ? employerClause(ROLE_CONCEPTS[F.titles.employer.concept], tWhen) : null,
    withEmp = (xs: Clause[]) => (emp ? [...xs, emp] : xs);
  if (plan) {
    const forms = [...new Set(titleForms(titles).map(wildValue).filter(Boolean))],
      or = forms.map(mpT);
    if (or.length && tWhen === "current")
      must.push(or.length === 1 && !emp ? or[0] : { bool: { should: withEmp(or) } });
    else if (or.length && tWhen === "any")
      must.push({ bool: { should: withEmp(forms.flatMap(f => [mpT(f), mpX(f)])) } });
    else if (or.length) {
      must.push({ bool: { should: withEmp(forms.map(mpX)) } });
      mustNot.push(...or);
    }
  } else if (titles.length)
    must.push({ bool: { should: titleForms(titles).map(f => ({ match_phrase: { job_title: f } })) } });
  const places: Clause[] = [
    ...lower(locations).flatMap(l => placeClauses(l)),
    ...inc("zip").map(z => ({ match: { location_postal_code: postCode(z) } }))
  ];
  if (places.length) must.push({ bool: { should: places } }); /* an empty should finds everyone */
  if (yr && (yr[0] != null || yr[1] != null))
    must.push({
      range: {
        inferred_years_experience: {
          ...(yr[0] != null ? { gte: yr[0] } : {}),
          ...(yr[1] != null ? { lte: yr[1] } : {})
        }
      }
    });
  else if (c.yearsMin != null) must.push({ range: { inferred_years_experience: { gte: c.yearsMin } } });
  if (plan) {
    if (companies.length) {
      const cur = companies.flatMap(n => nameClauses("job_company_name", n)),
        past = companies.flatMap(n => nameClauses("experience.company.name", n));
      if (cWhen === "current") must.push({ bool: { should: cur } });
      else if (cWhen === "any") must.push({ bool: { should: [...cur, ...past] } });
      else {
        must.push({ bool: { should: past } });
        mustNot.push(...cur);
      }
    }
    if (inc("pastco").length)
      must.push({ bool: { should: uniq(inc("pastco")).flatMap(n => nameClauses("experience.company.name", n)) } });
  } else {
    if (companies.length) must.push(anyOf("job_company_name", companies));
    if (inc("pastco").length) must.push(anyOf("experience.company.name", lower(inc("pastco"))));
  }
  if (inc("school").length) must.push(anyOf("education.school.name", lower(inc("school"))));
  if (inc("degree").length) {
    if (plan) {
      const or: Clause[] = [];
      for (const v of uniq(inc("degree"))) {
        const lv = degreeLevel(v);
        or.push(
          lv
            ? { terms: { "education.degrees": degreeLevels()[lv] } }
            : { match: { "education.degrees": v.toLowerCase() } }
        );
      }
      must.push({ bool: { should: or } });
    } else must.push(anyOf("education.degrees", lower(inc("degree"))));
  }
  if (plan) {
    const cats = [...new Set(inc("field").flatMap(v => studyCategory(v) || []))];
    const or = [
      ...cats.map(k => ({ terms: { "education.majors": STUDY_CATEGORIES[k] } })),
      ...plan.studies.wild.map(w => ({ wildcard: { "education.majors": `*${w}*` } })),
      ...plan.studies.exact.map(w => ({ match: { "education.majors": w } }))
    ];
    if (or.length) must.push({ bool: { should: or } });
  } else if (inc("field").length) must.push(anyOf("education.majors", lower(inc("field"))));
  /* The level and its usual title word are ranking clauses. A left-out seniority still excludes. */
  {
    const lv = split("level", inc("level"));
    if (FILTERS.level && lv.values.length) must.push({ terms: { job_title_levels: lv.values } });
  }
  {
    const fn = split("func", inc("func")),
      or: Clause[] = [
        ...(fn.roles.length ? [{ terms: { job_title_role: fn.roles } }] : []),
        ...(fn.subroles.length ? [{ terms: { job_title_sub_role: fn.subroles } }] : [])
      ];
    if (or.length === 1) must.push(or[0]);
    else if (or.length) must.push({ bool: { should: or } });
  }
  if (F.yrsco?.range) {
    const [lo, hi] = F.yrsco.range;
    const r = {
      ...(hi != null ? { gte: `now-${hi}y/d` } : {}),
      ...(lo != null && lo > 0 ? { lte: `now-${lo}y/d` } : {})
    };
    if (Object.keys(r).length) must.push({ range: { job_start_date: r } });
  }
  {
    const cs = split("csize", inc("csize"));
    if (cs.values.length) must.push({ terms: { job_company_size: cs.values } });
  }
  /*
     Without fields (an old caller) they rank as before. */
  const anyOfClauses = (or: Clause[]) => (or.length === 1 ? or[0] : { bool: { should: or } });
  const speaks = languages.map(l => anyOfClauses(lower(tongue(l)).map(v => ({ term: { "languages.name": v } }))));
  if (withF) {
    if (FILTERS.skills && skills.length)
      must.push(anyOfClauses(skills.map(v => ({ term: { skills: v.toLowerCase() } }))));
    if (FILTERS.lang && languages.length) must.push(...(F.lang?.when === "all" ? speaks : [anyOfClauses(speaks)]));
    /* search-groups: with groups, one condition per group (the loose keywords in no group are one more group); without, one
       condition for every keyword, as before; each keyword is looked for in the fields of KEY_FIELDS */
    if (FILTERS.key) {
      const kg = keyGroupsOf(F.key?.groups, keywords).groups;
      if (kg) for (const g of kg) must.push(keyCondition(g));
      else if (keywords.length) must.push(keyCondition(keywords));
    }
    if (FILTERS.ind && (indSplit.values.length || indSplit.free.length))
      must.push(
        anyOfClauses([
          ...indSplit.values.map(v => ({ term: { industry: v } })),
          ...indSplit.free.map(v => ({ match: { industry: v } }))
        ])
      );
  } else {
    for (const v of skills) should.push({ term: { skills: v.toLowerCase() } });
    for (const k of keywords) should.push({ match: { job_title: k } }, { match: { summary: k } });
    should.push(...speaks);
    for (const v of industries) should.push({ match: { industry: v } });
  }
  /* a left-out value excludes (must_not) */
  if (plan) {
    for (const w of [...new Set(exc("titles").map(wildValue).filter(Boolean))])
      mustNot.push({ match_phrase: { "job_title.text": w } });
  } else for (const t of exc("titles")) mustNot.push({ match_phrase: { job_title: t.toLowerCase() } });
  for (const l of lower(exc("loc"))) mustNot.push(...placeClauses(l));
  for (const z of exc("zip")) mustNot.push({ match: { location_postal_code: postCode(z) } });
  if (plan) {
    for (const v of uniq(exc("comp"))) mustNot.push(...nameClauses("job_company_name", v));
    for (const v of uniq(exc("pastco"))) mustNot.push(...nameClauses("experience.company.name", v));
  } else {
    for (const v of lower(exc("comp"))) mustNot.push({ match: { job_company_name: v } });
    for (const v of lower(exc("pastco"))) mustNot.push({ match: { "experience.company.name": v } });
  }
  if (FILTERS.ind) {
    const ix = split("ind", exc("ind"));
    for (const v of ix.values) mustNot.push({ term: { industry: v } });
    for (const v of lower(ix.free)) mustNot.push({ match: { industry: v } });
  }
  if (FILTERS.skills) for (const v of lower(exc("skills"))) mustNot.push({ term: { skills: v } });
  if (FILTERS.lang) for (const v of lower(exc("lang").flatMap(tongue))) mustNot.push({ term: { "languages.name": v } });
  if (FILTERS.key)
    for (const v of uniq(exc("key")))
      mustNot.push(...keyClauses(v)); /* search-groups: the same fields as an included keyword */
  for (const v of lower(exc("school"))) mustNot.push({ match: { "education.school.name": v } });
  for (const v of uniq(exc("degree"))) {
    const lv = plan ? degreeLevel(v) : null;
    mustNot.push(
      lv ? { terms: { "education.degrees": degreeLevels()[lv] } } : { match: { "education.degrees": v.toLowerCase() } }
    );
  }
  for (const v of lower(exc("field"))) mustNot.push({ match: { "education.majors": v } });
  {
    const lv = split("level", exc("level"));
    if (FILTERS.level && lv.values.length) mustNot.push({ terms: { job_title_levels: lv.values } });
  }
  {
    const fn = split("func", exc("func"));
    if (fn.roles.length) mustNot.push({ terms: { job_title_role: fn.roles } });
    if (fn.subroles.length) mustNot.push({ terms: { job_title_sub_role: fn.subroles } });
  }
  {
    const cs = split("csize", exc("csize"));
    if (cs.values.length) mustNot.push({ terms: { job_company_size: cs.values } });
  }
  const q: Query = { bool: { must } };
  if (should.length) q.bool.should = should;
  if (mustNot.length) q.bool.must_not = mustNot;
  return q;
}
/** The fields given a value that the vendor cannot search: [{ id, label }]. */
const OLD_KEY: { [id: string]: "skills" | "languages" | "keywords" | "industries" } = {
  skills: "skills",
  lang: "languages",
  key: "keywords",
  ind: "industries"
};
export function notSearchedOf(
  fields: unknown,
  c: Partial<Pick<Criteria, "skills" | "languages" | "keywords" | "industries">> = {}
) {
  const F = cleanFields(fields);
  const out: { id: string; label: string; values?: string[] }[] = [];
  /* a field switched off in FILTERS, with a value in fields or in its old key (when fields are present) */
  const off = Object.keys(FILTERS).filter(id => !FILTERS[id] && (F[id] || (OLD_KEY[id] && c[OLD_KEY[id]]?.length)));
  for (const id of [...new Set([...Object.keys(F), ...off])].sort()) {
    if (off.includes(id)) {
      out.push({
        id,
        label: FIELD_MAP[id].label,
        values: uniq([...(F[id] ? [...F[id].inc, ...F[id].exc] : []), ...((OLD_KEY[id] && c[OLD_KEY[id]]) || [])])
      });
      continue;
    }
    if (!FIELD_MAP[id]) {
      out.push({ id, label: NOT_SEARCHED[id] || id });
      continue;
    }
    if (LISTED.includes(id)) {
      const sk = [...split(id, F[id].inc).skipped, ...split(id, F[id].exc).skipped];
      if (sk.length) out.push({ id, label: FIELD_MAP[id].label, values: sk });
    }
  }
  return out;
}

/* ---- Widen: one more search (search-all, 5 Dec: one page of up to PAGE_SIZE people, a run takes every match) for ONE value of a search, or for people similar to one profile. Fields path
   only (an old caller without fields is unchanged). Body: widen { kind, value, profile? } and exclude [service ids already in the list].
   company, industry, place, title: the search's own criteria with that field's included values replaced by the value (its left-out values stay);
   school: the criteria plus that school, exact name (term), the search's own included schools replaced; similar: a query from the profile only. */
export const WIDEN_KINDS: unknown[] = ["company", "school", "industry", "place", "title", "similar"];
export const EXCLUDE_MAX = 1000; /* a request cannot hold a list of more than 1,000 values (E2-none) */
export const SIMILAR_SKILLS = 5;
/** The widen of a body checked: { kind, value, industry?, profile? }, or { error } in plain words. Nothing of the profile goes in an error. */
export function widenOf(w: unknown): Widen | { error: string } {
  if (!isRec(w) || Array.isArray(w) || typeof w.kind !== "string" || !WIDEN_KINDS.includes(w.kind))
    return { error: `widen.kind must be one of: ${WIDEN_KINDS.join(", ")}` };
  const kind = w.kind,
    value = str(w.value);
  if (!value)
    return {
      error: `widen.value is empty: give the one ${kind === "similar" ? "profile" : kind} to widen the search with`
    };
  if (kind === "industry") {
    const m = vendorOf("ind", value);
    return m?.value
      ? { kind, value, industry: m.value }
      : {
          error:
            "widen by industry: this industry has no value in the people service's list of industries, so it cannot be searched"
        };
  }
  if (kind !== "similar") return { kind, value };
  const p: Record<string, unknown> = isRec(w.profile) && !Array.isArray(w.profile) ? w.profile : {};
  const title = str(p.title);
  if (!title) return { error: "widen by similar people needs the job title of the profile: the profile has no title" };
  const ind = str(p.industry) ? vendorOf("ind", str(p.industry)) : null;
  return {
    kind,
    value,
    profile: {
      title,
      country: str(p.country),
      industry: ind?.value ? ind.value : null,
      skills: uniq(list(p.skills)).slice(0, SIMILAR_SKILLS)
    }
  };
}
/** The criteria of a widen by company, school, industry, place or title: that field's included values replaced by the one value. */
export function widenCriteria(c: Criteria, w: Widen) {
  const F = { ...(c.fields || {}) },
    out = { ...c, fields: F };
  const set = (id: string, inc: string[]) => {
    F[id] = {
      inc,
      exc: F[id] ? F[id].exc : [],
      range: F[id] ? F[id].range : null,
      ...(F[id] && F[id].when != null ? { when: F[id].when } : {})
    };
  };
  if (w.kind === "company") {
    out.companies = [];
    set("comp", [w.value]);
  }
  if (w.kind === "school") set("school", []); /* the school itself is a term clause added by widenQuery */
  if (w.kind === "industry") {
    out.industries = [];
    set("ind", [w.value]);
  }
  if (w.kind === "place") {
    out.locations = [];
    set("loc", [w.value]);
    set("zip", []);
  }
  if (w.kind === "title") {
    out.titles = [];
    set("titles", [w.value]);
  }
  return out;
}
/** The query of a widen by similar people: the profile's title as a phrase, its country, and one clause "its industry OR any of its skills". */
export function similarQuery(p: NonNullable<Widen["profile"]>): Query {
  const one = (or: Clause[]) => (or.length === 1 ? or[0] : { bool: { should: or } });
  const must: Clause[] = [
    one(
      [...new Set(titleForms([p.title]).map(wildValue).filter(Boolean))].map(f => ({
        match_phrase: { "job_title.text": f }
      }))
    )
  ];
  if (p.country) must.push({ match: { location_country: p.country.toLowerCase() } });
  const or = [
    ...(p.industry ? [{ term: { industry: p.industry } }] : []),
    ...p.skills.map(s => ({ term: { skills: s.toLowerCase() } }))
  ];
  if (or.length) must.push(one(or));
  return { bool: { must } };
}
/** The ids of body.exclude: plain strings of letters, digits, _ or - only, once each; the last EXCLUDE_MAX kept, cut = the number left out. */
export function excludeOf(v: unknown) {
  const ids = [
    ...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === "string" && /^[A-Za-z0-9_-]+$/.test(x)))
  ];
  const cut = Math.max(0, ids.length - EXCLUDE_MAX);
  return { ids: ids.slice(cut), cut };
}
/** The vendor query of a request with fields: the first search, or a widen; the excluded ids in one must_not clause. */
export function widenQuery(c: Criteria, w: Widen | null | undefined, ids: string[] = []) {
  let q;
  if (w && w.kind === "similar" && w.profile) q = similarQuery(w.profile);
  else if (w) {
    q = buildQuery(widenCriteria(c, w));
    if (w.kind === "school") q.bool.must.push({ term: { "education.school.name": w.value.toLowerCase() } });
  } else q = buildQuery(c);
  if (ids.length) q.bool.must_not = [...(q.bool.must_not || []), { terms: { id: ids } }];
  return q;
}
