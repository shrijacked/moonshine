/* A search of a need as the need's own pages run it, with no Searches page open: it is asked a page at a time, and its people join the need
   as they are read. */
import type { App, Need, Needs, Person, Search, ServicePerson } from "../../../../src/screen-types.ts";
import type { RunAnswer } from "../../../../src/screen-types-answers.ts";
import { foundIds } from "../known.ts";
import { O01NEEDADD } from "../screen-searches.ts";
import { AppStore } from "../store.ts";
import { boughtFor, keepOnce } from "./need-add.ts";
import { pdlPerson } from "./person.ts";
import { waitOf } from "./run.ts";

const SILENT = "The people search did not answer";
export type Answer = RunAnswer & { runId: string };

export async function ask(route: string, body?: object): Promise<Answer> {
  const r = await fetch(`/api/v3/people-search/run${route}`, {
      credentials: "same-origin",
      ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
    }),
    a = await r.json().catch(() => null);
  if (!r.ok || !a?.runId) throw new Error(a?.error?.message || SILENT);
  return a;
}
export const errorOf = (e: unknown) => (e instanceof Error && e.message ? e.message : SILENT);
/** what went wrong in an answer, in words; null when nothing did */
export const saidOf = (e: RunAnswer["error"]) => (e ? (typeof e === "string" ? e : e.message || SILENT) : null);
/** The answers of a run, page by page: a request reads one. A run that waits, or that another request reads, goes on at the server; with
    `stay`, one that waits is asked again when it says to, for as long as the page is open. */
export async function* pages(a: Answer, stay = false) {
  yield a;
  while (a.status === "running" && (stay || !a.waiting)) {
    if (a.waiting) await new Promise(done => setTimeout(done, waitOf(a)));
    const next = await ask("", { runId: a.runId });
    if (next.at === a.at && !next.waiting) return;
    a = next;
    yield a;
  }
}
/** whether these criteria name nothing to look for: a people search refuses them */
export const asksNobody = (criteria: object) =>
  Object.values(criteria).every(v => (v && typeof v === "object" ? !Object.keys(v).length : !v));
/** what a run is told of its need: whom the agency found before is not paid for, and whom the team's rules keep out does not join */
export const ofNeed = (n: Need) => ({ needId: n.uid, exclude: [...new Set([...foundIds(n), ...boughtFor(n)])] });

/** whom the team's rules of contact kept out, in a sentence */
export const ruledSaid = (n: number) =>
  n ? `${n} ${n === 1 ? "person was" : "people were"} left out by your team's rules of contact.` : "";

/** What a run answered, kept with its search: the Searches screen goes on from it. had: how many its runs before this one found, which
    stay readable from it. */
export function note(X: Needs, s: Search, a: Answer, had = 0) {
  const people = (a.people ?? []).filter(Boolean),
    { id, prev = [] } = s.run ?? {},
    before = (id && id !== a.runId ? [...prev, id] : prev).slice(-20);
  Object.assign(s, {
    runId: a.runId,
    run: { id: a.runId, ...(before.length ? { prev: before } : {}) },
    state: a.status !== "done" ? "Running" : s.f && s.f.rep !== "once" ? "Scheduled" : "Done",
    found: had + (a.progress?.taken ?? people.length),
    last: new Date().toISOString()
  });
  X.save("searches");
  return people;
}
/** The people of one answer join the need; how many were not in it. at: the place of the search among the searches */
export async function join(K: App, X: Needs, n: Need, s: Search, at: number, people: ServicePerson[]) {
  const all = (await Promise.all(people.map(p => person(K, X, p, s.name)))).filter(p => p !== null),
    { added } = all.length ? O01NEEDADD(n, all, { search: s.name, s: 0, sx: at, run: s.runId }) : { added: 0 };
  await AppStore.flush();
  return added;
}
/** a person the page holds already is that person; anyone else is kept as a found record, the same one the Searches page keeps */
async function person(K: App, X: Needs, p: ServicePerson, search: string): Promise<Person | null> {
  if (p?.id == null) return null;
  return keepOnce(K, X, pdlPerson(p, String(p.id)), { search }).catch(() => null);
}
