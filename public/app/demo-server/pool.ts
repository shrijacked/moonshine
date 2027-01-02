/* The demo's pool: 288 invented people over the job families of families.ts, always the same ones. Each has a whole profile: a career
   that goes up, what they did in each job, studies, languages and skills. Invented data only. */
import type { ServicePerson } from "../../../src/screen-types.ts";
import { FAMILIES, type Family, FIRST, LAST, PLACES, type Role } from "./families.ts";
import { ALL_PLACES, flat } from "./words.ts";

export type Found = ServicePerson & { id: string; name: string };
/** One of the pool: the person as a people search answers them, and the family they are of. */
export type One = {
  person: Found;
  family: Family;
  role: Role;
  town: string;
  country: string;
  /** lives in a town because a search asked for it */
  settled?: boolean;
};

/** a number from 0 to 1 for a seed, the same each time (mulberry32) */
function rolls(seed: number) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PER_ROLE = 9,
  LEVELS = ["Native", "Fluent", "Good"];

/** a name no one else of the pool has */
const names = new Set<string>();
function nobodys(first: string, from: number): string {
  const name = `${first} ${LAST[from % LAST.length]}`;
  if (names.has(name)) return nobodys(first, from + 1);
  names.add(name);
  return name;
}
type Home = (typeof PLACES)[number];
function person(at: number, family: Family, role: Role, roleAt: number, home?: Home, id = `demo-${at + 1}`): One {
  const roll = rolls(at + 7),
    pick = <T>(list: T[]) => list[Math.floor(roll() * list.length)],
    /* each role has people in different towns, one of two in Belgium, France or the Netherlands */
    place = home ?? PLACES[(at * 11 + roleAt * 3) % PLACES.length],
    speaks = place.speaks,
    first = FIRST[speaks[0]] ?? FIRST.English,
    name = nobodys(first[(at * 5 + roleAt) % first.length], at * 31),
    /* 3 to 21 years: who is further on holds the higher title */
    years = 3 + ((at * 7 + roleAt * 2) % 19),
    level = years > 11 ? 2 : years > 5 ? 1 : at % 2,
    now = new Date().getFullYear(),
    fill = (line: string) =>
      line
        .replaceAll("{n}", () => String(3 + Math.floor(roll() * 6)))
        .replaceAll("{m}", () => String(12 + Math.floor(roll() * 80)))
        .replaceAll("{s}", () => `${1 + Math.floor(roll() * 4)}.${1 + Math.floor(roll() * 8)}`)
        .replaceAll("{h}", () => String(120 + Math.floor(roll() * 30) * 10));
  const jobs = Math.min(level + 1 + (years > 15 ? 1 : 0), 4),
    employers = [...family.employers].sort(() => roll() - 0.5),
    /* people of one job did not all do the same: each starts at another line of it, and is good at other parts */
    did = role.did.map((_, i) => fill(role.did[(i + at) % role.did.length])),
    from = now - years;
  const experience = Array.from({ length: jobs }, (_, i) => {
    /* i 0 is the job of today */
    const start = from + Math.round((years * (jobs - 1 - i)) / jobs) + (i === jobs - 1 ? 0 : 1),
      end = i === 0 ? null : from + Math.round((years * (jobs - i)) / jobs) + 1,
      elsewhere = i > 1 ? pick(PLACES) : place;
    return {
      title: role.titles[Math.max(0, level - i)],
      company: employers[i % employers.length],
      from: `${start}-0${1 + Math.floor(roll() * 9)}`,
      to: end ? `${end}-0${1 + Math.floor(roll() * 9)}` : null,
      current: i === 0,
      location: `${elsewhere.town}, ${elsewhere.country}`,
      summary: (i === 0 ? did.slice(0, 2) : [did[(i + 1) % did.length]]).join(" ")
    };
  });
  const others = ["English", "French", "Dutch", "German", "Spanish"].filter(l => !speaks.includes(l)),
    langs = [...speaks, ...(speaks.includes("English") ? [] : ["English"])];
  if (roll() > 0.55) langs.push(pick(others.filter(l => !langs.includes(l))));
  const skills = role.skills.filter((_, i) => i < 1 || (i * 3 + at) % 5 > 1),
    title = experience[0].title,
    sectors = [pick(family.sector), pick(family.sector)],
    [firstName, ...rest] = name.split(" "),
    plain = name.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l").replaceAll("Ø", "O").toLowerCase();
  return {
    family,
    role,
    town: place.town,
    country: place.country,
    person: {
      id,
      name,
      firstName,
      lastName: rest.join(" "),
      title,
      headline: `${title} at ${experience[0].company}`,
      company: experience[0].company,
      location: `${place.town}, ${place.country}`,
      place: { name: `${place.town}, ${place.country}`, locality: place.town, country: place.country },
      linkedin: `linkedin.com/in/moonshine-${id}`,
      years,
      industry: sectors[0],
      summary: `${title} with ${years} years in ${[...new Set(sectors)].join(" and ").toLowerCase()}. ${did[did.length - 1]} Knows ${skills.slice(0, 3).join(", ")}.`,
      experience,
      education: [
        {
          degree: role.study.split(" in ")[0],
          field: role.study.split(" in ")[1] ?? "",
          school: place.school,
          from: from - 4,
          to: from
        }
      ],
      skills,
      languages: langs,
      languagesLevel: langs.map((name, i) => ({
        name,
        level: i < speaks.length && i === 0 ? LEVELS[0] : LEVELS[i === 1 ? 1 : 2]
      })),
      openToWork: roll() > 0.8,
      workEmail: `${plain.replaceAll(" ", ".")}@example.com`,
      phoneNumbers: [`+44 7700 ${900000 + (at % 1000)}`],
      raw: { certificates: role.certificates?.slice(0, roll() > 0.4 ? 1 : 0) ?? [] }
    }
  };
}

/** `n` people of each role, from a place on in the order of everybody */
const made = (from: number, n: number) =>
  FAMILIES.flatMap((family, f) =>
    family.roles.flatMap((role, r) =>
      Array.from({ length: n }, (_, i) => person(from + (f * 4 + r) * n + i, family, role, f * 4 + r))
    )
  );
let everybody: { found: One[]; known: One[] } | undefined;
const all = () => (everybody ??= { found: made(0, PER_ROLE), known: made(293, 1) });
export const pool = () => all().found;
/** the people of the agency's own CRM: others than those a people search finds */
export const inCrm = () => all().known;
/* people round the towns that were asked for, by career and town: four of each, made once and the same each time */
const AROUND = 4,
  settled = new Set<string>();
const careers = FAMILIES.flatMap(family => family.roles.map(role => ({ family, role })));
function around(roleAt: number, town: string, country: string) {
  const key = `${roleAt}-${town}`,
    like = PLACES.find(p => p.town === town) ?? PLACES.find(p => p.country === country);
  if (settled.has(key) || !like) return;
  settled.add(key);
  const { family, role } = careers[roleAt],
    seed = 1000 + roleAt * 40 + ([...town].reduce((n, c) => n + c.charCodeAt(0), 0) % 997) * 7;
  for (let i = 0; i < AROUND; i++)
    all().found.push({
      ...person(
        seed + i,
        family,
        role,
        roleAt,
        { ...like, town, country },
        `demo-at-${roleAt}-${flat(town).replaceAll(" ", "_")}-${i}`
      ),
      settled: true
    });
}
/** makes sure that people of these careers live in these towns */
export function settle(roles: Set<string>, towns: { name: string; country: string }[]) {
  for (const [i, { role }] of careers.entries())
    if (roles.has(role.titles.join("|"))) for (const t of towns) around(i, t.name, t.country);
}
export function byId(given: string) {
  const id = given.replace(/^pdl-/, ""),
    /* one of a town, after the page was read again */
    [, role, name] = /^demo-at-(\d+)-(.+)-\d+$/.exec(id) ?? [],
    town = name ? ALL_PLACES.find(p => p.town && flat(p.name).replaceAll(" ", "_") === name) : undefined;
  if (town) around(Number(role), town.name, town.country);
  return pool().find(x => x.person.id === id);
}
