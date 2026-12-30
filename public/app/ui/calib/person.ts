/* The profile the calibration shows of a person of a need. No picture, birth date, age or gender: only what the work says. */
import type { App, Person, ScoreModel } from "../../../../src/screen-types.ts";
import type { Profile } from "./types.ts";

const year = (v?: number | string | null) => /\d{4}/.exec(String(v ?? ""))?.[0] ?? "";
/** "2019 to 2022", "2019 to today", "2019 to unknown" for a past job with no end year */
export function span(from?: number | string | null, to?: number | string | null) {
  const a = year(from),
    z = year(to);
  if (!a) return z;
  return a === z ? a : `${a} to ${z || (to === "unknown" ? to : "today")}`;
}
type Said = string | { name?: string; language?: string; label?: string; title?: string } | null | undefined;
/** the word of a skill, a language or a diploma, however the record writes it */
export const word = (v: Said) =>
  (typeof v === "string" ? v : v?.name || v?.language || v?.label || v?.title || "").trim();
export const words = (list?: Said[] | null) => [...new Set((list ?? []).map(word).filter(Boolean))];
type Role = {
  title?: string | null;
  company?: string | null;
  from?: number | string | null;
  to?: number | string | null;
  description?: string | null;
};
export const rolesOf = (list?: (Role | null)[] | null) =>
  (list ?? [])
    .map(x => ({
      t: x?.title ?? "",
      c: x?.company ?? "",
      y: span(x?.from, x?.to),
      d: (x?.description ?? "").trim()
    }))
    .filter(x => x.t || x.c)
    .slice(0, 3);

/** the id a review of a person is kept under */
export const reviewIdOf = (p: Person) => p.bo?.id || p.id || undefined;
export const profileOf = (K: App, p: Person): Profile => ({
  id: `s${K.idx(p)}`,
  name: p.short || p.name || "",
  title: p.headline || p.current || "",
  place: K.city(p) || "",
  years: p.years_total == null ? "" : `${p.years_total} years`,
  about: (p.summary ?? "").trim(),
  roles: rolesOf(p.positions),
  edu: (p.education ?? [])
    .map(e => (typeof e === "string" ? e : [e.degree, e.field, e.school].filter(Boolean).join(", ")))
    .filter(Boolean)
    .slice(0, 2),
  langs: words(p.languages),
  skills: words(p.skills),
  scores: {},
  unread: true
});
/** What the AI read of a person on the criteria of the need. One the profile does not answer counts as it does in the score of the need, so
    both say the same figure. */
export function readingsOf(m: Pick<ScoreModel, "crit" | "read" | "counts">, p: Person) {
  const of = m.crit.map(c => ({ c, r: m.read(p, c) })),
    by = <V>(list: typeof of, v: (x: (typeof of)[number]) => V) => Object.fromEntries(list.map(x => [x.c.id, v(x)]));
  return {
    status: by(of, ({ r }) => r.status),
    proof: by(of, ({ r }) => (r.pending || r.status === "not_stated" ? [] : [r.ev])),
    musts: by(
      of.filter(x => x.c.must),
      ({ r }) => r.status !== "not_met"
    ),
    scores: by(
      of.filter(x => !x.c.must),
      ({ c }) => m.counts(p, c)
    )
  };
}
/** best match first, as the ranking of the need has them */
export const byScore = (K: App, people: Person[]) =>
  [...people].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || K.idx(a) - K.idx(b));
