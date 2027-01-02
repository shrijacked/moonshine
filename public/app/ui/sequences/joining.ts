/* Who can join a sequence, who is ticked at first, and what is said once they are in. */
import { plural } from "../words.ts";
import type { Seq } from "./types.ts";

const RANK = ["active", "paused", "draft"];
/** the sequences these people can still join: not archived, for a need that is open, not holding all of them; the running ones first */
export const joinable = <S extends Pick<Seq, "id" | "state">>(
  list: S[],
  enrolled: { [sequenceId: string]: string[] },
  personIds: (string | number)[],
  closed: (s: S) => boolean
) =>
  list
    .filter(s => RANK.includes(s.state) && !closed(s) && !personIds.every(id => enrolled[s.id]?.includes(String(id))))
    .sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));

/** Add people only adds: the people ticked join those already in the sequence, and nobody is taken out by being left unticked (a
 *  teammate's add never removes anyone; in a campaign a person taken out never joins again). */
export const added = (now: string[] | undefined, ids: string[]) => [...new Set([...(now || []), ...ids])];

export const draftSaid = (s: Pick<Seq, "ready">) =>
  `Draft made from ${s.ready === "blank" ? "a blank start" : s.ready}. Check each step, then add people`;

/** who is in a sequence once Add people started it */
export const startedSaid = (n: number, first: string) => `${plural(n, "person", "people")} in the sequence. ${first}`;

/** what happens next to `n` people who just joined; `first` says when step 1 goes */
export function joinedSaid(n: number, s: Pick<Seq, "name" | "state">, first: string, out: string[] = []) {
  const left = out.length ? ` ${out.length} left out: works at ${[...new Set(out)].join(", ")}.` : "";
  if (!n) return left ? `Nobody was added.${left}` : `Already in ${s.name}`;
  const who = `${plural(n, "person", "people")} added to ${s.name}.`;
  const then =
    s.state === "active"
      ? first
      : `Nothing goes until you start it: it is ${s.state === "draft" ? "a draft" : "paused"}`;
  return `${who} ${then}${left && `${then.endsWith(".") ? "" : "."}${left}`}`;
}

/** the people a sequence offers: those of its need first, the selected ones before the others, then the highest score;
 *  never one marked Do not contact, nor one the team skipped for this need. `step` is the step of a person on the need, -1 when they
 *  were skipped there, undefined when they are not in it */
export function offeredOf<P extends { score?: number | null }, N>(
  people: P[],
  need: N | null,
  step: (n: N, p: P) => number | undefined,
  canContact: (p: P) => boolean
) {
  const at = (p: P) => (need ? step(need, p) : undefined),
    rank = (s: number | undefined) => (s === 1 ? 0 : s === undefined ? 2 : 1);
  return people
    .filter(canContact)
    .map(p => ({ p, s: at(p) }))
    .filter(x => x.s !== -1)
    .sort((a, b) => rank(a.s) - rank(b.s) || (b.p.score ?? 0) - (a.p.score ?? 0))
    .map(({ p, s }) => ({ p, step: s }));
}

/** puts into the sequence those of `asked` who are not in it and whom the rules of contact let in (keptOf: the client that keeps
 *  one out); says how many joined and the clients that kept the others out */
export function joinInto<P extends { id?: string | number }>(
  enrolled: { [sequence: string]: string[] },
  s: Pick<Seq, "id"> & { people: number },
  asked: (string | number)[],
  people: P[],
  keptOf: (p: P) => string
) {
  const now = enrolled[s.id] ?? [],
    by = new Map(people.map(p => [String(p.id), p])),
    out: string[] = [],
    may = asked.map(String).filter(id => {
      const p = now.includes(id) ? undefined : by.get(id),
        company = p ? keptOf(p) : "";
      if (company) out.push(company);
      return !company;
    }),
    all = added(now, may),
    n = all.length - now.length;
  if (n) {
    enrolled[s.id] = all;
    s.people = all.length;
  }
  return { n, out };
}
