/* The people search of the demo: ranks the pool by what is asked. Each field says how near a person is, from 0 to 1; a person is found
   when they are near on the whole. Somebody far on a field that leaves people out (a language, years, a word not wanted) is not. */
import { FAMILIES } from "./families.ts";
import { type One, pool, settle } from "./pool.ts";
import { placesIn } from "./read-text.ts";
import { flat, has, JOBS, kilometres, SKILLS } from "./words.ts";

type Field = {
  inc?: string[];
  exc?: string[];
  range?: (number | null)[] | { min?: number | null; max?: number | null } | null;
  when?: string;
  groups?: string[][];
};
/** what the page sends to count and to run (searches/body.ts pdlBody) */
export type Asked = {
  titles?: string[];
  skills?: string[];
  locations?: string[];
  companies?: string[];
  languages?: string[];
  industries?: string[];
  keywords?: string[];
  yearsMin?: number | null;
  fields?: { [id: string]: Field };
};

const textOf = new WeakMap<One, string>();
function text(o: One) {
  const had = textOf.get(o);
  if (had) return had;
  const p = o.person,
    t = flat(
      [
        p.title,
        p.summary,
        p.industry,
        o.family.sector.join(" "),
        ...(p.skills ?? []),
        ...(p.experience ?? []).flatMap(e => [e.title, e.company, e.summary]),
        ...(p.education ?? []).map(e => `${e.degree} ${e.field} ${e.school}`)
      ].join(" . ")
    );
  textOf.set(o, t);
  return t;
}
/** how near a person is to a job title or a word: 1 it is theirs, less when it is the same career or the same family of jobs */
function near(o: One, word: string) {
  const w = flat(word.replace(/["*]/g, "").trim());
  if (!w) return 0;
  const job = JOBS.find(j => j.words.includes(w)) ?? JOBS.find(j => has(w, j.words[0])),
    mine = o.role.titles.join("|");
  if (job) {
    if (flat(o.person.title ?? "") === w) return 1;
    if (job.role === mine) return 0.92;
    const other = FAMILIES.find(f => f.roles.some(r => r.titles.join("|") === job.role));
    return other === o.family ? 0.35 : has(text(o), w) ? 0.4 : 0;
  }
  const skill = SKILLS.find(s => s.words.includes(w));
  if (skill) return skill.words.some(x => has(text(o), x)) ? 1 : 0;
  if (has(text(o), w)) return 1;
  /* a longer phrase: the share of its words the profile holds */
  const parts = w.split(/[^a-z0-9+#]+/).filter(x => x.length > 2);
  return parts.length > 1 ? (parts.filter(x => has(text(o), x)).length / parts.length) * 0.8 : 0;
}
const best = (o: One, words: string[]) => Math.max(0, ...words.map(w => near(o, w)));
/** 1 in the town or the country asked, less with each kilometre */
function placeNear(o: One, place: string) {
  const [asked] = placesIn(place);
  if (!asked) return flat(place).includes(flat(o.country)) ? 1 : 0.2;
  if (!asked.town) return asked.country === o.country ? 1 : 0.15;
  const far = kilometres(asked.name, o.town) ?? (asked.country === o.country ? 400 : 1200);
  return far < 30 ? 1 : Math.max(0.05, 0.85 - far / 1000) + (asked.country === o.country ? 0.05 : 0);
}
const rangeOf = (r: Field["range"]): [number | null, number | null] =>
  Array.isArray(r) ? [r[0] ?? null, r[1] ?? null] : [r?.min ?? null, r?.max ?? null];

/** What one person misses of all that is asked: 0 is somebody who has it all. Each thing asked can only add to it, so a field more never
    finds more people. null: something leaves them out. */
function missOf(o: One, a: Asked): number | null {
  const f = a.fields ?? {},
    p = o.person,
    out: number[] = [],
    asked = (list: string[] | undefined, most: number, near = (w: string[]) => best(o, w)) => {
      if (list?.length) out.push((1 - near(list)) * most);
    };
  /* the job comes first: who holds another one of the same trade misses more than any other field takes */
  asked(f.titles?.inc ?? a.titles, 3);
  for (const g of f.key?.groups ?? (f.key?.inc?.length ? [f.key.inc] : a.keywords?.length ? [a.keywords] : []))
    asked(g, 3);
  asked(f.skills?.inc ?? a.skills, 0.6, w => w.reduce((n, s) => n + near(o, s), 0) / w.length);
  asked(f.ind?.inc ?? a.industries, 0.3);
  asked(f.func?.inc, 0.3);
  asked(f.loc?.inc ?? a.locations, 0.9, w => Math.max(...w.map(x => placeNear(o, x))));
  asked(f.lang?.inc ?? a.languages, 0.45, w => {
    const held = w.filter(l => p.languages?.includes(l)).length;
    return f.lang?.when === "all" ? held / w.length : Math.min(1, held);
  });
  asked(f.comp?.inc ?? a.companies, 3, w =>
    w.some(c => p.experience?.some(e => flat(e.company ?? "").includes(flat(c)))) ? 1 : 0
  );
  for (const id of ["school", "field", "pastco", "level", "degree"])
    asked(f[id]?.inc, 0.5, w => (w.some(v => text(o).includes(flat(v))) ? 1 : 0));
  const [min, max] = f.years ? rangeOf(f.years.range) : [a.yearsMin ?? null, null],
    years = Number(p.years) || 0,
    off = Math.max(0, (min ?? 0) - years, years - (max ?? 99));
  if (min != null || max != null) out.push(Math.min(1.2, off * 0.35));
  for (const [id, x] of Object.entries(f))
    for (const v of x?.exc ?? [])
      if (id === "loc" ? placeNear(o, v) >= 0.8 : id === "lang" ? p.languages?.includes(v) : has(text(o), v))
        return null;
  return out.length ? out.reduce((n, x) => n + x, 0) : null;
}
/* who misses more than this is not found: somebody of another trade never is, somebody near the trade is when the rest is right */
const MOST = 2.95;
/* `all`: those who were settled in a town a search asked for too (pool.ts settle); else only who was there before */
const ranked = (a: Asked, all: boolean) =>
  pool()
    .filter(o => all || !o.settled)
    .flatMap(one => {
      const miss = missOf(one, a);
      return miss == null ? [] : [{ one, miss }];
    })
    .sort((x, y) => x.miss - y.miss);
/** everybody the search finds, best first; `least`: when fewer are, the nearest others are added up to it */
export function find(a: Asked, least = 0): One[] {
  const f = a.fields ?? {},
    places = f.loc?.inc ?? a.locations ?? [],
    jobs = [...(f.titles?.inc ?? a.titles ?? []), ...(f.key?.inc ?? a.keywords ?? [])].map(flat),
    careers = new Set(JOBS.filter(j => jobs.some(w => j.words.includes(w))).map(j => j.role));
  /* a place asked never finds more than the same search with none: who lives further leaves for who lives there */
  const most = places.length
    ? ranked({ ...a, locations: [], fields: { ...f, loc: { exc: f.loc?.exc } } }, false).filter(x => x.miss <= MOST)
        .length
    : Number.POSITIVE_INFINITY;
  /* somebody who does the job lives in the town that is asked for */
  for (const place of places)
    settle(
      careers,
      placesIn(place).filter(p => p.town)
    );
  const all = ranked(a, places.length > 0),
    found = all.filter(x => x.miss <= MOST).slice(0, most);
  return (found.length >= least ? found : all.slice(0, least)).map(x => x.one);
}
