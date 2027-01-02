/* The people search of the demo's server: runs, their pages, the count, similar people. A run is read a page at a time and takes its time,
   as a real one does. */
import { did } from "./done.ts";
import { type Asked, find } from "./find.ts";
import { byId, type Found, type One, pool } from "./pool.ts";
import { stamp, wait } from "./state.ts";
import { flat } from "./words.ts";

const PAGE = 8,
  MOST = 24;
type Run = {
  id: string;
  people: Found[];
  given: number;
  at: string;
  near: boolean;
  stopped?: boolean;
  similar?: boolean;
};
const runs = new Map<string, Run>(),
  byKey = new Map<string, string>();

/** the same person in every search: each answer is a record of its own, which the page then changes */
const told = (o: One): Found => structuredClone(o.person);
const reasonOf = (o: One, a: Asked) => {
  const place = a.fields?.loc?.inc?.[0] ?? a.locations?.[0];
  return `${o.person.title} at ${o.person.company}, ${o.person.years} years of experience${place ? `, lives in ${o.person.location}` : ""}.`;
};
const progress = (r: Run) => {
  const done = r.stopped || r.given >= r.people.length;
  return {
    taken: r.given,
    total: r.people.length,
    done,
    pages: Math.ceil(r.given / PAGE),
    found: r.people.length,
    max: r.people.length
  };
};
const said = (r: Run, people: Found[], from: number) => ({
  runId: r.id,
  status: r.stopped ? "stopped" : r.given >= r.people.length ? "done" : "running",
  progress: progress(r),
  people,
  from,
  source: "prism",
  ranked: true,
  at: r.at,
  ...(r.near ? {} : { line: "Invented people, closest to your text" })
});

type Body = { criteria?: Asked; exclude?: string[]; runId?: string; max?: number; key?: string };
export async function run(body: Body) {
  let r = runs.get(body.runId ?? byKey.get(body.key ?? "") ?? "");
  if (!r) {
    const asked = body.criteria ?? {},
      out = new Set((body.exclude ?? []).map(String)),
      max = Math.min(Number(body.max) || MOST, MOST),
      right = new Set(find(asked)),
      /* whom the search finds, less those the need holds; when that leaves a handful, the nearest others come too */
      rest = find(asked, pool().length).filter(o => !out.has(o.person.id)),
      people = rest.slice(0, Math.min(max, Math.max(8, rest.filter(o => right.has(o)).length)));
    r = {
      id: `run-${Date.now().toString(36)}-${runs.size}`,
      near: right.size > 0,
      given: 0,
      at: stamp(),
      people: people.map((o, i) => ({
        ...told(o),
        /* the search's own score: how near they are to what was asked, best first */
        fit: { score: Math.max(41, 97 - i * 2 - (i % 3)), reason: reasonOf(o, asked), checks: [] }
      }))
    };
    dispatchEvent(new Event("demo:run"));
    did("launch");
    runs.set(r.id, r);
    if (body.key) byKey.set(body.key, r.id);
    await wait(1900);
  } else await wait(900);
  const from = r.given,
    page = r.stopped ? [] : r.people.slice(from, from + PAGE);
  r.given = Math.min(r.people.length, from + page.length);
  r.at = stamp();
  return said(r, page, from);
}
export function readRun(id: string, from: number) {
  const r = runs.get(id);
  return r ? said(r, r.people.slice(from, r.given), from) : null;
}
export function stop(body: { runId?: string; key?: string }) {
  const r = runs.get(body.runId ?? byKey.get(body.key ?? "") ?? "");
  if (r) r.stopped = true;
  return { ok: true, runId: r?.id ?? null };
}
export const count = (body: { criteria?: Asked }) => {
  const total = find(body.criteria ?? {}).length;
  return { total, ranked: true };
};

/** the people most like one or more others, of their trade alone: the same career first, then the skills they share and the place */
function like(seeds: One[]) {
  const skills = new Set(seeds.flatMap(s => s.person.skills ?? [])),
    alike = (o: One) =>
      (seeds.some(s => s.role === o.role) ? 4 : 0) +
      (o.person.skills ?? []).filter(s => skills.has(s)).length +
      (seeds.some(s => s.country === o.country) ? 1 : 0);
  return pool()
    .filter(o => !seeds.includes(o) && seeds.some(s => s.family === o.family))
    .sort((a, b) => alike(b) - alike(a));
}
type Similar = {
  need?: string;
  seeds?: { id?: string }[];
  max?: number;
  exclude?: string[];
  filter?: { countries?: string[]; towns?: string[]; languages?: string[] };
};
export async function similar(body: Similar) {
  const seeds = (body.seeds ?? []).flatMap(s => byId(String(s.id)) ?? []),
    out = new Set((body.exclude ?? []).map(String)),
    { languages = [], towns = [], countries = [] } = body.filter ?? {},
    places = [...towns, ...countries].map(flat),
    spoken = like(seeds.length ? seeds : pool().slice(0, 1)).filter(
      o =>
        !out.has(o.person.id) &&
        (!languages.length || languages.some(l => o.person.languages?.some(x => flat(x) === flat(l))))
    ),
    there = spoken.filter(o => places.some(x => x.includes(flat(o.town)) || x.includes(flat(o.country)))),
    /* a place where nearly nobody of the trade lives: the others come after them */
    people = (places.length && there.length > 3 ? there : [...new Set([...there, ...spoken])])
      .slice(0, Math.min(Number(body.max) || 12, there.length > 3 ? 20 : 12))
      .map(told);
  const r: Run = {
    id: `sim-${Date.now().toString(36)}`,
    people,
    given: people.length,
    at: stamp(),
    near: true,
    similar: true
  };
  runs.set(r.id, r);
  await wait(1600);
  return {
    ...said(r, [], 0),
    status: "running",
    available: true,
    need: body.need,
    progress: { calls: 1, answered: 1, credits: 0, kept: people.length }
  };
}
export const readSimilar = (id: string, from: number) => {
  const r = runs.get(id);
  return r
    ? {
        ...said(r, r.people.slice(from), from),
        available: true,
        total: r.people.length,
        progress: { calls: 1, answered: 1, credits: 0, kept: r.people.length },
        dropped: { rule: 0, known: 0 },
        rules: { daysBetweenContacts: 30, contactOwnClientsPeople: false, from: "settings" },
        notApplied: []
      }
    : null;
};
