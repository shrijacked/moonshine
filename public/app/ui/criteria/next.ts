/* "Find 25 more like these": with a people search that scores whom it finds, what was said of its people in the calibration guides the next
   ones. The answers stay in the app until it is pressed. They are told first; then the newest search of the need runs again, for people the
   agency has not found yet. */
import type { App, Need, Needs, Search } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { reviewIdOf } from "../calib/person.ts";
import type { Review } from "../calib/types.ts";
import { said, tell } from "../found-feedback.ts";
import { readKnown, wasAsked } from "../known.ts";
import { O01NEEDPPL } from "../screen-need.ts";
import { pressKey } from "../screen-search-read.ts";
import { askedOf } from "../search-asked.ts";
import { HELD } from "../searches/base.ts";
import { ask, asksNobody, errorOf, join, note, ofNeed, pages, ruledSaid, saidOf } from "../searches/need-run.ts";
import { ruledCount } from "../searches/why.ts";
import { APPSERVICE, plural } from "../words.ts";
import { C } from "./state.ts";

/** how many people one press asks for, at one credit each */
export const MORE = 25;
/** a press and how it stands; key: its search has not answered, so the next press asks for that same one */
export type Hunt = { busy: boolean; found: number; ruled: number; err: string; key: string };
const HUNTS = new Map<string | undefined, Hunt>();
export const huntOf = (n: Need) => HUNTS.get(n.uid);

const again = () => {
  if (/^o01-(criteria|need)$/.test(document.body.dataset.cur ?? "")) APP.redraw();
};

/** the search that runs again: the newest one of the need that asks the people search */
export const searchOf = (X: Needs, n: Need): Search | undefined =>
  X.searches.findLast(
    s =>
      s?.need === X.needs.indexOf(n) &&
      !s.draft &&
      s.way !== "similar" &&
      !asksNobody(s.ask ?? {}) &&
      askedOf(s.src) === "people"
  );

/** What the people search is told of these decisions. Unsure says nothing, and one the need says otherwise of since, by Select or Skip, was
    told by that. */
function told(n: Need, reviews: Review[]) {
  const people = new Map(O01NEEDPPL.of(n).all.map(p => [String(reviewIdOf(p)), p]));
  return reviews.flatMap(r => {
    const p = people.get(r.id);
    if (!p || r.verdict === "unsure") return [];
    const now = O01NEEDPPL.out(n, p) ? "no" : O01NEEDPPL.step(n, p) > 0 ? "yes" : r.verdict;
    return now === r.verdict ? [said(n, p, now === "yes")] : [];
  });
}

export async function findMore(K: App, X: Needs, n: Need) {
  const s = searchOf(X, n),
    one = C.calib?.of.one,
    last = huntOf(n);
  if (!s || !one || last?.busy) return;
  const hunt: Hunt = { busy: true, found: 0, ruled: 0, err: "", key: last?.key || pressKey() },
    at = X.searches.indexOf(s),
    had = s.found ?? 0,
    fresh = one.fresh(),
    /* at once: a decision made while it searches is for the next press */
    before = one.use();
  HUNTS.set(n.uid, hunt);
  again();
  try {
    if (!(await tell(told(n, fresh)))) {
      /* the calibration may have been closed and opened again meanwhile */
      (C.calib?.of.one ?? one).use(before);
      throw new Error(`${APPSERVICE.searchCap} did not take your answers. Nothing was searched.`);
    }
    /* whom the agency found for another need is not paid for again */
    if (!wasAsked(n)) await readKnown(X, n, s);
    const first = await ask("", { criteria: s.ask, max: MORE, key: hunt.key, ...ofNeed(n) });
    hunt.key = "";
    for await (const a of pages(first, true)) {
      const people = note(X, s, a, had);
      hunt.found += await join(K, X, n, s, at, people);
      hunt.ruled = ruledCount(a.progress);
      hunt.err = saidOf(a.error) ?? "";
      again();
    }
    /* the Searches page makes its list again */
    if (HELD.m) HELD.m.n = -1;
  } catch (e) {
    hunt.err = errorOf(e);
  }
  hunt.busy = false;
  again();
}

/** how a press stands, in words */
export function huntSaid({ busy, found, ruled, err }: Hunt) {
  const { searchCap: who } = APPSERVICE,
    joined = found ? `${plural(found, "new person", "new people")} joined this need.` : "";
  if (busy) return found ? `${found} found so far.` : `${who} is searching. This can take a few minutes.`;
  if (err) return [`${err.replace(/[.\s]+$/, "")}.`, joined].filter(Boolean).join(" ");
  return [joined || `${who} found nobody new. Loosen the criteria of the search to find more.`, ruledSaid(ruled)]
    .filter(Boolean)
    .join(" ");
}
