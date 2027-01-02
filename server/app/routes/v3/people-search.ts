/* The people search: the people-search connector of the settings (server/app/found/people-connector.ts, the one door).

   POST /api/v3/people-search   { criteria: { titles, skills, locations, companies, languages, industries, keywords: string[], fields? }, page? }
        200 { source, live: true, total, next, people, keywordsCut?, notSearched?, filtered?, leftOutBy? }: one page of the connector's search.
        page is a whole number from 1, else 400 invalid; next is the next page number or null: a connector that pages by cursor goes on
        only in a run (people-run.ts), which keeps its cursor on the server, so no caller can hand a connector one. The criteria become the
        seven sections of "Select manually" and one keyword text (queryOf), or, to a connector with searchCriteria(), go as they are
        (searchPageOf); its notSearched, filtered and leftOutBy are answered too. No section value and no keyword: 400 invalid.
        A connector's error word is answered as a route's error word in plain words (failOf); its own message never.
   GET  /api/v3/people-search/status   { source, label, live, cap }: the connector of the settings, by its label. No call.
   GET  /api/v3/people-search/usage    { month, calls, profiles, last: [<= 20, newest first] }
   Usage: each search leaves one record { at, userId, vendor: <connector name>, size, profiles, total, status, ms } in the server state
   table of state.ts, document "@server/people-search-usage.<YYYY-MM>" (UTC month). No criteria or person in a record. A failed
   write logs one line and the search goes on. No route of this file reads a setting of an outside service: the connector holds its
   own key and switch. Who may call: a signed-in person of the app's group.
   The older path's mapPerson stays for the files that import it; the vendor query lives in the PDL folder. */

import type { Criteria, CriteriaField as Field } from "../../../connectors/contracts/people-search.ts";
import type { Database } from "../../db/database.ts";
import type { Ctx } from "../../router.ts";
/** One clause of the vendor's query. */
export type Clause = import("../../../connectors/contracts/_shapes.ts").JsonObject;
export type Query = { bool: { must: Clause[]; should?: Clause[]; must_not?: Clause[] } };
export type Fields = { [id: string]: Field };
/** A list value of the app as the vendor holds it: one of three kinds. */
export type ByValue = { value: string; role?: undefined; subrole?: undefined };
export type ByRole = { role: string; value?: undefined; subrole?: undefined };
export type BySub = { subrole: string; value?: undefined; role?: undefined };
/** One record of a month's usage. */
export type UsageRecord = {
  at: Date | string | number;
  userId?: string | null;
  vendor?: string;
  size?: number;
  profiles?: number;
  contacts?: number;
  total?: number | null;
  status?: number;
  ms?: number;
  calls?: number;
  people?: number;
  kind?: string;
  credits?: number;
};
/** What a widen asks for, checked (widenOf). */
export type Widen = {
  kind: string;
  value: string;
  industry?: string;
  profile?: { title: string; country: string | null; industry: string | null; skills: string[] };
};

import { faultOf } from "../../db/database.ts";
import {
  addLeftOut,
  byCriteria,
  failOf,
  hasCriteria,
  isEmpty,
  KeyFault,
  peopleConnector,
  personOf,
  queryOf,
  searchPageOf
} from "../../found/people-connector.ts";
import {
  cleanFields,
  EXCLUDE_MAX,
  KEY_GROUP_WORDS_MAX,
  KEY_GROUPS_MAX,
  KEY_WORD_CHARS_MAX,
  keyGroupsOf,
  keywordsCutOf,
  LIST_MAP,
  SIMILAR_SKILLS,
  VENDOR_VALUES,
  WHEN_FIELDS,
  WIDEN_KINDS,
  whenOf,
  widenOf
} from "../../found/people-query.ts";
import { resolveCaller } from "../../identity/caller.ts";
import { ApiError } from "../../router.ts";
import { bodyOf } from "../_body.ts";
import { searchBodySchema } from "./_people-search-bodies.ts";

/* PAGE_SIZE is the older path's page (size 1 to 100); kept for the files that import it. */
export const PAGE_SIZE = 100;
export const VENDOR_URL = "https://api.peopledatalabs.com/v5/person/search";
const LOG = "[app:v3-people-search]";

async function caller(ctx: Ctx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to search people");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return c;
}

/* ---- Usage: one record per vendor answer, in the state table of state.ts (app_state: key, value jsonb, updated_at, updated_by).
   The table is created by state.ts on first use; this file creates nothing. Rows starting "@" never reach the screens' state (state.ts). */
export const USAGE_LAST = 20;
const USAGE_PREFIX = "@server/people-search-usage.";
/** The document key of a month: the UTC month of `when`. */
export const usageKey = (when: Date | string | number = new Date()) =>
  USAGE_PREFIX + new Date(when).toISOString().slice(0, 7);
/* One statement appends the record to the month's document (a row lock, so two searches at once both land). */
const USAGE_APPEND = `insert into app_state (key, value, updated_by) values ($1, jsonb_build_object('records', jsonb_build_array($2::jsonb)), $3)
  on conflict (key) do update set value = jsonb_set(app_state.value, '{records}', coalesce(app_state.value->'records', '[]'::jsonb) || jsonb_build_array($2::jsonb)), updated_at = now(), updated_by = excluded.updated_by`;
/** Writes one usage record { at, userId, size, profiles, total, status, ms } to the document of its month (or of `key`). */
export async function recordUsage(db: Database, rec: UsageRecord, key = usageKey(rec.at)) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  await db.query(USAGE_APPEND, [key, JSON.stringify(rec), "people-search"]);
}
/** The usage of one month's document: { calls, profiles, last: up to USAGE_LAST records, newest first }. */
type Usage = {
  calls: number;
  profiles: number;
  last: UsageRecord[];
  renidly?: { calls: number; people: number; credits: number };
};
export async function readUsage(db: Database, key: string, withRenidly = false) {
  if (!db || typeof db.query !== "function") throw new Error("no database on this server");
  const { rows } = await db.query("select value from app_state where key = $1", [key]);
  const doc = rows[0]?.value;
  const recs = isRec(doc) && Array.isArray(doc.records) ? doc.records.filter(r => r && typeof r === "object") : [];
  const pdl = recs.filter(r => r.vendor !== "renidly"),
    rn = recs.filter(r => r.vendor === "renidly");
  const out: Usage = {
    calls: pdl.length,
    profiles: pdl.reduce((n, r) => n + (Number.isFinite(r.profiles) ? r.profiles : 0), 0),
    last: recs.slice(-USAGE_LAST).reverse()
  };
  if (rn.length || withRenidly)
    out.renidly = {
      calls: rn.reduce((n, r) => n + (Number.isFinite(r.calls) ? r.calls : 1), 0),
      people: rn.reduce((n, r) => n + (Number.isFinite(r.people) ? r.people : 0), 0),
      credits: rn.reduce((n, r) => n + (Number.isFinite(r.credits) ? r.credits : 0), 0)
    }; /* S19: the month's credits by the price list */
  return out;
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
/** A vendor's record, as JSON.parse gave it. */
const isRaw = (v: unknown): v is { [k: string]: import("../../found/store.ts").Json | undefined } => isRec(v);
const list = (v: unknown) =>
  Array.isArray(v) ? v.flatMap(x => (typeof x === "string" && x.trim() ? [x.trim()] : [])).slice(0, 50) : [];
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export {
  cleanFields,
  EXCLUDE_MAX,
  KEY_GROUP_WORDS_MAX,
  KEY_GROUPS_MAX,
  KEY_WORD_CHARS_MAX,
  keyGroupsOf,
  keywordsCutOf,
  LIST_MAP,
  SIMILAR_SKILLS,
  VENDOR_VALUES,
  WHEN_FIELDS,
  WIDEN_KINDS,
  whenOf,
  widenOf
};

const nameOf = (v: string | { name?: unknown } | null | undefined) => (typeof v === "string" ? str(v) : str(v?.name));

/** Display case for the vendor's lowercase text: first letter of each word (after a space, hyphen, slash or dot+space). */
export const titleCase = (s: string | null | undefined) =>
  s == null ? null : s.replace(/(^|[\s\-/(])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
/** The first string of an array; a plan-withheld `true` flag (or anything else) is no value. */
const first = (v: unknown) => (Array.isArray(v) ? (v.map(str).find(Boolean) ?? null) : null);
const fullUrl = (v: unknown) => {
  const s = str(v);
  return s ? (/^https?:\/\//i.test(s) ? s.replace(/^http:/i, "https:") : `https://${s.replace(/^\/+/, "")}`) : null;
};
/** The host name of a website ("Acme.com/about", "https://www.acme.com:8080/x") in lower case, no scheme, port or path; null when
    it is not a plain host name with a last part of 2 letters or more (an IP address or "not a site" is null). */
export function hostOf(v: unknown) {
  const s = str(v);
  if (!s || (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s))) return null;
  let h;
  try {
    h = new URL(/^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`).hostname.toLowerCase();
  } catch {
    return null;
  }
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h) ? h : null;
}

/** Whole years from the earliest experience start date ("YYYY", "YYYY-MM" or "YYYY-MM-DD") to `now`; null with no date. */
export function yearsSince(experience: unknown, now = new Date()) {
  const starts = (Array.isArray(experience) ? experience : [])
    .map(e => /^(\d{4})(?:-(\d{2}))?/.exec(str(e?.start_date) ?? ""))
    .filter(m => m !== null)
    .map(m => Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0));
  if (!starts.length) return null;
  const months = now.getUTCFullYear() * 12 + now.getUTCMonth() - Math.min(...starts);
  return months >= 0 ? Math.floor(months / 12) : null;
}

const strs = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const year = (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v > 1900 && v < 2100
    ? v
    : typeof v === "string" && /^\d{4}$/.test(v.trim())
      ? Number(v.trim())
      : null;
const day = (v: unknown) => {
  const s = str(v);
  return s && /^\d{4}(-\d{2}){0,2}$/.test(s) ? s : null;
};
/** The other profile links of a person: [{ network, url }] from `profiles` (the LinkedIn profile is in `linkedin`). */
const profileLinks = (v: unknown) =>
  Array.isArray(v)
    ? v
        .filter(x => x && typeof x === "object")
        .map(x => ({ network: str(x.network), url: fullUrl(x.url) }))
        .filter(x => x.url)
    : [];
const emailList = (v: unknown) =>
  Array.isArray(v)
    ? v
        .map(x =>
          typeof x === "string"
            ? { address: str(x), type: null }
            : x && typeof x === "object"
              ? { address: str(x.address), type: str(x.type) }
              : null
        )
        .filter(x => x && x.address)
    : [];
const joinOf = (...xs: unknown[]) => {
  const t = xs.map(str).filter(Boolean).join(", ");
  return t || null;
};

/** One vendor person record -> the contract's person. A missing or withheld (`true`) field is null or []. */
export function mapPerson(p: unknown, now = new Date()) {
  const r: Record<string, unknown> = isRec(p) ? p : {};
  const companyAddress = joinOf(
    r.job_company_location_street_address,
    r.job_company_location_address_line_2,
    [str(r.job_company_location_postal_code), titleCase(str(r.job_company_location_locality))]
      .filter(Boolean)
      .join(" "),
    titleCase(str(r.job_company_location_region)),
    titleCase(str(r.job_company_location_country))
  );
  const exp = Array.isArray(r.experience) ? r.experience.filter(e => e && typeof e === "object") : [];
  const primary = exp.find(e => e.is_primary === true) ?? null;
  const companyPlace = [str(r.job_company_location_locality), str(r.job_company_location_country)].filter(Boolean);
  const location =
    first(primary?.location_names) ??
    (companyPlace.length === 2 ? companyPlace.join(", ") : null) ??
    str(r.location_country);
  return {
    id: str(r.id),
    name: titleCase(str(r.full_name)),
    title: titleCase(str(r.job_title)),
    company: titleCase(str(r.job_company_name)),
    companyWebsite: hostOf(r.job_company_website),
    location: titleCase(location),
    linkedin: fullUrl(r.linkedin_url),
    years: yearsSince(exp, now),
    industry: str(r.industry),
    skills: Array.isArray(r.skills) ? r.skills.map(nameOf).filter(Boolean) : [],
    languages: Array.isArray(r.languages) ? r.languages.map(nameOf).filter(Boolean) : [],
    summary: str(r.summary),
    seniority: first(r.job_title_levels),
    function: str(r.job_title_role),
    companySize: str(r.job_company_size),
    companyIndustry: str(r.job_company_industry),
    currentSince: str(r.job_start_date),
    experience: exp.map(e => ({
      title: titleCase(nameOf(e.title)),
      company: titleCase(nameOf(e.company)),
      from: str(e.start_date),
      to: str(e.end_date),
      summary: str(e.summary),
      location: titleCase(first(e.location_names)),
      current: e.end_date == null,
      level: first(e.title?.levels)
    })),
    education: Array.isArray(r.education)
      ? r.education.map(e => ({
          school: titleCase(nameOf(e?.school)),
          degree: Array.isArray(e?.degrees)
            ? str(e.degrees.filter((x: unknown) => typeof x === "string").join(", "))
            : null,
          field: Array.isArray(e?.majors)
            ? str(e.majors.filter((x: unknown) => typeof x === "string").join(", "))
            : null,
          from: str(e?.start_date),
          to: str(e?.end_date)
        }))
      : [],
    workEmail: str(r.work_email),
    personalEmails: strs(r.personal_emails),
    recommendedPersonalEmail: str(r.recommended_personal_email),
    emails: emailList(r.emails),
    phoneNumbers: strs(r.phone_numbers),
    mobilePhone: str(r.mobile_phone),
    profiles: profileLinks(r.profiles),
    firstName: titleCase(str(r.first_name)),
    lastName: titleCase(str(r.last_name)),
    gender: str(r.sex),
    birthYear: year(r.birth_year),
    birthDate: day(r.birth_date),
    interests: strs(r.interests),
    place: {
      name: titleCase(str(r.location_name)),
      locality: titleCase(str(r.location_locality)),
      region: titleCase(str(r.location_region)),
      country: titleCase(str(r.location_country)),
      continent: titleCase(str(r.location_continent)),
      geo: str(r.location_geo),
      names: strs(r.location_names).map(titleCase)
    },
    jobLastVerified: day(r.job_last_verified),
    companyLinkedin: fullUrl(r.job_company_linkedin_url),
    companyFounded: year(r.job_company_founded),
    companyAddress,
    raw: isRaw(p) ? p : {}
  };
}

/** A text for a log line: no email address, no phone number (a name cannot be told apart, so a log line never carries vendor text). */
export const logSafe = (t: unknown) =>
  String(t)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\+?\d[\d ()-]{7,}\d/g, "[phone]")
    .slice(0, 200);

export function vendorReason(parsed: { error?: unknown; message?: unknown } | null | undefined, text: unknown) {
  const e = parsed?.error;
  if (isRec(e)) return [e.type, e.message].filter(x => typeof x === "string").join(": ") || JSON.stringify(e);
  if (typeof e === "string") return e;
  if (typeof parsed?.message === "string") return parsed.message;
  return (
    String(text ?? "")
      .trim()
      .slice(0, 500) || "an empty body"
  );
}

/* The key reading of the older path, for the Connections route only (no route of this file calls it). */
export { pdlSettingKey, vendorAccess } from "../../found/vendor-key.ts";
/** The criteria of a request body, cleaned as the search route cleans them: { c, withFields }. */
export function criteriaOf(b: { [key: string]: unknown } | null | undefined) {
  const raw: Record<string, unknown> = isRec(b) && isRec(b.criteria) ? b.criteria : {};
  const yearsMin = num(raw.yearsMin);
  const c: Criteria = {
    titles: list(raw.titles),
    skills: list(raw.skills),
    locations: list(raw.locations),
    companies: list(raw.companies),
    languages: list(raw.languages),
    industries: list(raw.industries),
    keywords: list(raw.keywords),
    yearsMin: yearsMin != null && yearsMin >= 0 ? Math.floor(yearsMin) : null,
    fields:
      raw.fields != null && typeof raw.fields === "object" && !Array.isArray(raw.fields)
        ? cleanFields(raw.fields)
        : undefined
  };
  return { c, withFields: raw.fields != null && typeof raw.fields === "object" && !Array.isArray(raw.fields) };
}
/** A connector call: its answer, or the route's error word in plain words (never the connector's own message). */
export async function ask<T>(ctx: Ctx, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const f = failOf(err);
    console.error(
      `${LOG} req=${ctx.requestId} the people search answered ${f.code}${f.outOfCredits ? " (no credits left)" : ""}`
    );
    ctx.fail(f.code, f.message);
  }
}
/** The connector of the settings, or 503 in plain words when it does not load. */
export async function connectorOf(ctx: Ctx, { check = true } = {}) {
  try {
    return await peopleConnector({ db: ctx.db, check });
  } catch (err) {
    if (err instanceof KeyFault) {
      console.error(`${LOG} req=${ctx.requestId} the typed key of the people search cannot be opened here`);
      ctx.fail("unavailable", err.message);
    }
    console.error(`${LOG} req=${ctx.requestId} the people-search connector of the settings did not load`);
    ctx.fail("unavailable", "The people search is not set up on this server: check the settings file.");
  }
}

export const routes = [
  {
    /* One page of the connector's search() for the criteria. */
    method: "POST",
    path: "/api/v3/people-search",
    handler: async (ctx: Ctx) => {
      const who = await caller(ctx);
      const b = await bodyOf(ctx, searchBodySchema);
      const { c } = criteriaOf(b);
      const q = queryOf(c);
      const pc = await connectorOf(ctx),
        t0 = Date.now();
      /* a connector that searches the criteria themselves is judged on them: a school, a degree or years alone have no query of search() */
      if (byCriteria(pc) ? !hasCriteria(c) : isEmpty(q))
        ctx.fail("invalid", "give at least one criterion to search", "criteria");
      const r = await ask(ctx, () => searchPageOf(pc, { criteria: c, query: q, page: b.page }));
      const people = r.people.map(p => personOf(p, pc.name));
      const rec = {
        at: new Date(t0).toISOString(),
        userId: who.userId ?? null,
        vendor: pc.name,
        size: people.length,
        profiles: people.length,
        total: r.total,
        status: 200,
        ms: Date.now() - t0
      };
      try {
        await recordUsage(ctx.db, rec);
      } catch (err) {
        console.error(`${LOG} req=${ctx.requestId} usage record not written: ${logSafe(faultOf(err).message ?? err)}`);
      }
      const kCut = keywordsCutOf(b.criteria ?? {});
      return {
        source: pc.name,
        live: true,
        total: r.total ?? people.length,
        next: Number.isInteger(r.next) ? r.next : null,
        people,
        ...(kCut ? { keywordsCut: kCut } : {}),
        ...(Array.isArray(r.notSearched) ? { notSearched: r.notSearched } : {}),
        ...(Number.isInteger(r.filtered) ? { filtered: r.filtered } : {}),
        ...(Array.isArray(r.leftOutBy) ? { leftOutBy: addLeftOut([], r.leftOutBy) } : {})
      };
    }
  },
  {
    /* Which connector the search uses, by its label. No call of the connector, nothing billed, no key in the answer. */
    method: "GET",
    path: "/api/v3/people-search/status",
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const pc = await connectorOf(ctx, { check: false });
      return { source: pc.name, label: pc.label, live: true, cap: null }; /* no cap: a run takes every match */
    }
  },
  {
    /* The month's searches: calls and people answered, and the last records. Same callers as the search. */
    method: "GET",
    path: "/api/v3/people-search/usage",
    handler: async (ctx: Ctx) => {
      await caller(ctx);
      const now = new Date();
      let u = null;
      try {
        u = await readUsage(ctx.db, usageKey(now));
      } catch (err) {
        const why = logSafe(faultOf(err).message ?? err);
        console.error(`${LOG} req=${ctx.requestId} usage not read: ${why}`);
        ctx.fail("unavailable", `the usage of the people search could not be read: ${why}`);
      }
      return { month: now.toISOString().slice(0, 7), ...u };
    }
  }
];
