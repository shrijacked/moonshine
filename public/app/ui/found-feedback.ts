/* The people search is told whether someone it found fits, when it wants to know (boot.ts app.search.feedback): its next pages look
   for more like the ones who do. */
import type { App, Need, Person } from "../../../src/screen-types.ts";
import { reviewIdOf } from "./calib/person.ts";
import { O01X } from "./data.ts";
import { per } from "./searches/base.ts";
import { AppStore } from "./store.ts";
import { APPSERVICE } from "./words.ts";

/** fits null takes back what was said; about: the criteria of the need that mattered, by their names */
export type Told = { id: string; fits: boolean | null; about?: string[] };

/** What is told of a person. A verdict replaces the one before with all it said, so one given on the need repeats what mattered in the
    calibration, when that was told already and says the same of them. */
export function said(
  n: Pick<Need, "reviews" | "reviewApplied"> | null | undefined,
  p: Person,
  fits: boolean | null
): Told {
  const told = n?.reviews?.slice(0, n.reviewApplied ?? 0) ?? [],
    verdict = fits === null ? null : fits ? "yes" : "no",
    about = told.find(r => r.verdict === verdict && r.id === String(reviewIdOf(p)))?.reasons ?? [];
  return { id: String(p.id ?? "").replace(/^pdl-/, ""), fits, ...(about.length ? { about } : {}) };
}

/** Tells it, and answers whether all of it arrived. */
export async function tell(list: Told[]): Promise<boolean> {
  const people = list.filter(x => x.id);
  if (!APPSERVICE.searchFeedback || AppStore.off) return true;
  let all = true;
  for (let i = 0; i < people.length; i += 100)
    try {
      const r = await fetch("/api/v3/people-search/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ people: people.slice(i, i + 100) })
      });
      all = r.ok && (await r.json()).ok === true && all;
    } catch (e) {
      console.info(`[app search] feedback: ${e}`);
      all = false;
    }
  return all;
}

/** Said once, waited for by nobody: a failure changes nothing here.
    @param places the people as the screens number them (searches/base.ts per) */
export function tellFits(K: App, places: number[], fits: boolean | null, n: Need | null = O01X?.open ?? null) {
  tell(places.flatMap(i => per(K, i) ?? []).map(p => said(n, p, fits)));
}
