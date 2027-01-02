/* Who is in a need, by the identities it stores: "bo:" + the CRM's id of a person, else "id:" + their own id.
   The screens and the API share this, so a person on a need is the same person on both sides.
   A place in the list of people counts in the sample only, where that list never changes. */

export type Known = { id?: string | number | null; bo?: unknown };
export type Stored = string | number;
export type NeedMembers = {
  people?: readonly unknown[];
  added?: readonly unknown[];
  gone?: readonly unknown[];
  i?: number;
};

const has = (v: unknown) => v != null && v !== "";

const boId = (bo: unknown) => {
  if (!bo || typeof bo !== "object" || !("id" in bo)) return null;
  const id = bo.id;
  return typeof id === "string" || typeof id === "number" ? id : null;
};
export const whoOf = (p: Known) => (!p ? null : has(boId(p.bo)) ? `bo:${boId(p.bo)}` : has(p.id) ? `id:${p.id}` : null);
export const isWho = (v: Stored) => typeof v === "string" && /^(bo|id):./.test(v);
export const isPlace = (v: Stored) =>
  (typeof v === "number" && Number.isInteger(v) && v >= 0) || (typeof v === "string" && /^\d+$/.test(v));

/** What a need may have stored for a person: one linked to the CRM after they were added still stands there under their own id. */
export const storedAs = (p: Known): Stored[] => [whoOf(p), has(p.id) ? `id:${p.id}` : null].filter(v => v !== null);
export const nameIn = (a: unknown) => {
  if (!a || typeof a !== "object") return a;
  const who = "who" in a ? a.who : undefined;
  const id = "id" in a ? a.id : undefined;
  return who || id;
};

let PLACES: { all: Known[]; n: number; at: Map<Stored, number[]> } | null = null;
/** The places in `all` of each identity a need may have stored: read once for every need of a drawing, and again in the next task. */
export function placesIn(all: Known[]) {
  if (PLACES?.all === all && PLACES.n === all.length) return PLACES.at;
  const at = new Map<Stored, number[]>();
  all.forEach((p, i) => {
    if (p) for (const v of new Set(storedAs(p))) at.set(v, [...(at.get(v) ?? []), i]);
  });
  PLACES = { all, n: all.length, at };
  queueMicrotask(() => {
    PLACES = null;
  });
  return at;
}

/** The places in `all` of the people of a need, the ones taken out of it left out, and those removed from the app (`removed`: by their own id).
    In the sample, its first need with no list holds everyone. */
export function memberPlaces(all: Known[], n: NeedMembers, real: boolean, removed: object = {}): number[] {
  const stored = (v: unknown): v is Stored => typeof v === "string" || typeof v === "number";
  const list = Array.isArray(n.people) ? n.people : !real && n.i === 0 ? null : [],
    gone = Array.isArray(n.gone) ? n.gone : [],
    placed = (l: unknown[]) => (real ? [] : l.filter(stored).filter(isPlace).map(Number)),
    goneAt = new Set(placed(gone)),
    who = new Set<Stored>((list ?? []).filter(stored).filter(isWho)),
    goneWho = new Set(gone.filter(stored).filter(isWho));
  for (const a of Array.isArray(n.added) ? n.added : []) {
    const v = nameIn(a);
    if ((typeof v === "string" || typeof v === "number") && v !== "") who.add(isWho(v) ? v : `id:${v}`);
  }
  const at = list ? new Set([...placed(list), ...[...who].flatMap(v => placesIn(all).get(v) ?? [])]) : all.keys();
  return [...at]
    .sort((a, b) => a - b)
    .filter(i => {
      const p = all[i];
      return !!p && !Object.hasOwn(removed, String(p.id)) && !goneAt.has(i) && !storedAs(p).some(v => goneWho.has(v));
    });
}
