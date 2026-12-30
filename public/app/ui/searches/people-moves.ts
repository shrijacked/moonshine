/* What is done to the people of the open search: put in the need, skipped, walked through, looked up. */
import type { App, Person } from "../../../../src/screen-types.ts";
import { R, again, data, per, personOf, pid } from "./base.ts";
import { skipIn } from "../need-join.ts";
import { addMsg, askYes, heldOf, keepAdded, needAsk } from "./need-add.ts";
import { model } from "./model.ts";
import { ticked, untick, walk } from "./people-table.ts";
import { isOut } from "./rows.ts";
import { widen } from "./widen.ts";
import { tellFits } from "../found-feedback.ts";

/** puts people in the need at its first step; the page shows them there at once, then says what the store kept */
function add(K: App, places: number[], tail = "") {
  const one = places.length === 1 ? per(K, places[0]).short : null,
    k = places.length;
  for (const i of places) R.added.add(i);
  const kept = keepAdded(K, places);
  tellFits(K, places, true, needAsk(K, R.sel == null ? null : model(K).L[R.sel]));
  kept.then(done => {
    K.toast(addMsg(model(K).real ? done : { ...done, need: null, had: 0 }, one, k, tail));
    again(K);
  });
  again(K);
  return kept;
}
/** Add to the need: a person who fails a must-have is asked about first; `anyway` is the answer */
export function addPerson(K: App, i: number, anyway = false) {
  if (!anyway && isOut(K, per(K, i))) {
    R.askAdd = i;
    return again(K);
  }
  askYes(K, [i], () => {
    R.askAdd = null;
    return add(K, [i], anyway ? ", though a must-have fails" : "");
  });
}
export function addTicked(K: App, anyway = false) {
  const places = ticked();
  if (!anyway && places.some(i => per(K, i) && isOut(K, per(K, i)))) {
    R.askSel = true;
    return again(K);
  }
  askYes(K, places, () => {
    R.askSel = false;
    untick();
    return add(K, places);
  });
}

/** the person before or after the open one, in the order of the table */
export function step(K: App, d: number) {
  const ids = walk(),
    i = R.person == null ? -1 : ids.indexOf(R.person);
  R.person = ids[Math.max(0, Math.min(ids.length - 1, i + d))] ?? R.person;
  again(K);
}
/** Skipped in the need of the search, where the next person opens, or back in it. */
export function skip(K: App, skipped = true) {
  const p = personOf(K),
    n = needAsk(K, R.sel == null ? null : model(K).L[R.sel]);
  if (!p || !n) return;
  const ids = walk();
  skipIn(data(K), n, heldOf(K, p), skipped);
  tellFits(K, [pid(K, p)], skipped ? false : null, n);
  K.toast(skipped ? `${p.short} is skipped in this need` : `${p.short} is back in this need`);
  if (skipped) R.person = ids[ids.indexOf(pid(K, p)) + 1] ?? null;
  again(K);
}
export function closePerson(K: App) {
  Object.assign(R, { full: false, person: null, askAdd: null });
  again(K);
}
/** one more search of every match, by a company, a school, a place, a title or a person */
export function widenBy(K: App, kind: string, value: string, p: Person | null = null) {
  const S = R.sel == null ? null : model(K).L[R.sel];
  if (S) widen(K, S, kind, value, p);
}
