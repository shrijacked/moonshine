/* People put at a step of a need from another page than the need's own: People, a person's page or a sequence. */
import type { App, Need, Needs, Person } from "../../../src/screen-types.ts";
import { tellFits } from "./found-feedback.ts";
import { O01NEEDPPL } from "./screen-need.ts";
import { reached } from "./step-days.ts";

/** They stand at this step of the need now. Who was not in it joins it, who was skipped there is back, who is further on stays there. */
export function putAt(K: App, X: Needs, n: Need, people: Person[], step: number) {
  const key = String(n.id ?? X.needs.indexOf(n)),
    here = new Set(O01NEEDPPL.of(n).all),
    at = new Date().toISOString(),
    moved = people.filter(p => !here.has(p) || O01NEEDPPL.out(n, p) || O01NEEDPPL.step(n, p) < step);
  if (!moved.length) return;
  n.added ??= [];
  for (const p of moved) {
    if (!here.has(p)) n.added.push({ id: p.id, s: step, sc: null, at });
    /* the step is kept on the person too, by the need's key, as the need's page keeps it */
    p.o01st = { ...p.o01st, [key]: step };
    p.o01skip = { ...p.o01skip, [key]: null };
    reached(p, key, step);
  }
  X.save("needs");
  X.save("data");
  if (step > 0) tellFits(K, moved.map(K.idx), true, n);
}

/** Skipped in this need, or back in it: the mark the need's own page reads. */
export function skipIn(X: Needs, n: Need, p: Person, skipped: boolean) {
  p.o01skip = { ...p.o01skip, [String(n.id ?? X.needs.indexOf(n))]: skipped ? { reason: "", at: Date.now() } : null };
  X.save("data");
}
