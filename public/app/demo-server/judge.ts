/* Reads one profile against the criteria of a need, as the AI step judge-profile does, by rule: each verdict stands on one line of the
   profile, or the profile does not say. The page works the score out of the verdicts. */
import type { ScorePersonBody } from "../../../src/screen-types-answers.ts";
import { FAMILIES } from "./families.ts";
import { languagesIn, placesIn, skillsIn, yearsIn } from "./read-text.ts";
import { flat, has, JOBS, kilometres } from "./words.ts";

type Job = { title?: string; company?: string; from?: unknown; to?: unknown; description?: string };
type Profile = {
  headline?: string;
  summary?: string;
  location?: string;
  years_total?: number | string | null;
  positions?: Job[];
  education?: { degree?: string; field?: string; school?: string }[];
  certifications?: (string | { name?: string })[];
  skills?: (string | { name?: string })[];
  languages?: (string | { name?: string; level?: string })[];
};
export type Mark = { status: "met" | "likely" | "not met" | "not stated"; evidence: string[]; level?: number };

const nameOf = (x: string | { name?: string }) => (typeof x === "string" ? x : (x.name ?? ""));
const year = (v: unknown) => Number(/\d{4}/.exec(String(v ?? ""))?.[0]) || 0;
/** the sentences a profile says of a job or of the person, most recent first; weight: how much one proves */
function linesOf(p: Profile) {
  const jobs = (p.positions ?? []).flatMap((j, i) => [
    ...String(j.description ?? "")
      .split(/(?<=[.!?])\s+/)
      .filter(Boolean)
      .map(s => ({
        text: `${s.replace(/\.$/, "")} (${j.company}, ${year(j.from)} to ${year(j.to) || "now"})`,
        weight: i === 0 ? 10 : 8
      })),
    { text: `${j.title} at ${j.company}, ${year(j.from)} to ${year(j.to) || "now"}`, weight: 8 }
  ]);
  return [
    ...jobs,
    ...String(p.summary ?? "")
      .split(/(?<=[.!?])\s+/)
      .filter(Boolean)
      .map(s => ({ text: s, weight: 5 })),
    ...(p.skills?.length ? [{ text: `Skills: ${p.skills.map(nameOf).join(", ")}`, weight: 3 }] : [])
  ];
}
const ROLES = FAMILIES.flatMap(f => f.roles);
const none: Mark = { status: "not stated", evidence: [] };
/** how long the career holds jobs of a kind */
function yearsOf(p: Profile, words: string[]) {
  const now = new Date().getFullYear(),
    /* a job counts when its words say it, or when it is a job one does not hold without it */
    jobs = (p.positions ?? []).filter(
      j =>
        words.some(w => has(flat(`${j.title} ${j.description}`), w)) ||
        ROLES.some(r => r.titles.includes(j.title ?? "") && r.skills.slice(0, 5).some(s => words.includes(flat(s))))
    );
  return jobs.reduce((n, j) => n + Math.max(0, (year(j.to) || now) - (year(j.from) || now)), 0);
}

const SMALL = new Set(
  "a an and are as at be by for from has have in into is it of on or our that the their this to was were will with you your must need needs required at least strong good experience knowledge years year work works working able who which de la le les des du et en un une dans pour avec een het van met voor".split(
    " "
  )
);
const wordsOf = (s: string) =>
  flat(s)
    .split(/[^a-z0-9+#&]+/)
    .filter(w => w.length > 2 && !SMALL.has(w));

/** one criterion, as the page sends it: "name: what it means" */
export function judge(p: Profile, name: string): Mark {
  const head = name.split(/:\s/)[0].replace(/^Experience as an? /, ""),
    lines = linesOf(p),
    skills = skillsIn(head);
  const y = yearsIn(`${head} experience`) ?? yearsIn(name);
  if (y) {
    const total = Number(p.years_total) || 0,
      on = skills[0] ? yearsOf(p, skills[0].words) : total,
      level = Math.max(1, Math.min(10, Math.round(5 + (Math.max(on, skills[0] ? 0 : total) - y.min) * 0.7))),
      first = (p.positions ?? []).at(-1);
    if (!total) return none;
    const says = `${total} years of experience, since ${year(first?.from) || "the first job"}`;
    if (skills[0] && on >= y.min)
      return {
        status: "met",
        evidence: [
          `${on} years in jobs with ${skills[0].name.toLowerCase()}: ${p.positions?.[0]?.title} at ${p.positions?.[0]?.company}`
        ],
        level
      };
    if (total >= y.min) return { status: skills[0] ? "likely" : "met", evidence: [says], level: skills[0] ? 7 : level };
    return { status: total >= y.min - 1 ? "likely" : "not met", evidence: [says], level: total >= y.min - 1 ? 5 : 2 };
  }
  const asked = languagesIn(head);
  if (asked.length) {
    const spoken = (p.languages ?? []).map(l => ({
        name: nameOf(l),
        level: typeof l === "string" ? "" : (l.level ?? "")
      })),
      held = asked.filter(l => spoken.some(s => s.name === l)),
      either = / or /i.test(head);
    if (!spoken.length) return none;
    const says = `Speaks ${spoken.map(s => (s.level ? `${s.name} (${s.level.toLowerCase()})` : s.name)).join(", ")}`;
    if (held.length === asked.length || (either && held.length)) {
      const strong = held.filter(l => /native|fluent/i.test(spoken.find(s => s.name === l)?.level ?? "")).length;
      return { status: "met", evidence: [says], level: strong === held.length ? 10 : 7 };
    }
    /* one of two asked together is not both */
    return { status: "not met", evidence: [says], level: held.length ? 3 : 1 };
  }
  if (/\b(?:master|bachelor|degree|diploma|phd|mba|studies)\b/i.test(head)) {
    const e = p.education?.[0];
    if (!e?.degree) return none;
    const says = `${[e.degree, e.field].filter(Boolean).join(" in ")}, ${e.school}`,
      high = /master|phd|mba/i.test(e.degree);
    return /master/i.test(head) && !high
      ? { status: "likely", evidence: [says], level: 3 }
      : { status: "met", evidence: [says], level: high ? 10 : 3 };
  }
  if (/certific|licen[cs]e|\bacca\b|\bcpa\b|\bcfa\b|\bpmp\b/i.test(head)) {
    const c = (p.certifications ?? []).map(nameOf).filter(Boolean);
    return c.length ? { status: "met", evidence: [`Certificate: ${c.join(", ")}`], level: 9 } : none;
  }
  const places = placesIn(head);
  if (places.length && !skills.length) {
    const here = p.location ?? "",
      [lives] = placesIn(here);
    if (!here) return none;
    const far = lives
        ? Math.min(
            ...places.map(x =>
              x.town ? (kilometres(x.name, lives.name) ?? 9999) : x.country === lives.country ? 0 : 9999
            )
          )
        : 9999,
      level = far < 30 ? 10 : far < 200 ? 7 : places.some(x => x.country === lives?.country) ? 3 : 1;
    return {
      status: level > 6 ? "met" : level > 2 ? "likely" : "not met",
      evidence: [`Lives in ${here}${far > 29 && far < 9999 ? `, about ${Math.round(far / 10) * 10} km away` : ""}`],
      level
    };
  }
  /* a job title asked for */
  const job = JOBS.find(j => j.words.some(w => w === flat(head)));
  if (job) {
    const at = (p.positions ?? []).findIndex(j => job.role.includes(j.title ?? "?"));
    const j = p.positions?.[at];
    return j
      ? {
          status: at === 0 ? "met" : "likely",
          evidence: [`${j.title} at ${j.company}, ${year(j.from)} to ${year(j.to) || "now"}`],
          level: at === 0 ? 10 : 7
        }
      : none;
  }
  /* a skill: what a job says proves it, the list of skills only names it */
  const words = skills.length ? skills.flatMap(s => s.words) : wordsOf(head);
  if (!words.length) return none;
  const proofs = lines
    .map(l => ({ ...l, n: words.filter(w => has(flat(l.text), w)).length }))
    .filter(l => l.n)
    .sort((a, b) => b.n * b.weight - a.n * a.weight);
  const [best] = proofs;
  if (!best) return none;
  const part = skills.length ? 1 : best.n / words.length;
  if (part < 0.34) return none;
  /* the job of today 10, or 9 when one line alone says it; an earlier job 7 or 8; the summary 5; the list of skills 3 (levels.ts) */
  const more = proofs.length > 1,
    level = best.weight > 9 ? (more ? 10 : 9) : best.weight > 7 ? (more ? 8 : 7) : best.weight > 4 ? 5 : 3;
  return part > 0.6
    ? { status: level > 5 ? "met" : "likely", evidence: [best.text], level }
    : { status: "likely", evidence: [best.text], level: Math.min(level, 5) };
}
/** POST ai/score-person */
export const scorePerson = (body: Omit<ScorePersonBody, "person"> & { person: Profile }) => ({
  sample: false,
  scores: body.criteria.map(c => ({ name: c.name, ...judge(body.person, c.name) }))
});
