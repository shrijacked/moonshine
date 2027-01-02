/* The pages that the tabs and windows of a need replaced. Their addresses stay good (a saved link, the search box, a button elsewhere): each
   one is read as the address of what stands there now, before anything is drawn, so that Back returns to where one came from. */
import type { App, Need, Needs } from "../../../src/screen-types.ts";
import { O01NEED, O01NEEDPAGE } from "./screen-need.ts";
import { shared } from "./shared.ts";

export type Address = [view: string, arg: string];

const keyOf = (n: Need) => (n.uid ? `uid:${n.uid}` : O01NEED.key(n));
const needArg = (n: Need) => `need=${encodeURIComponent(keyOf(n))}`;

/** the search the address names, when it stands */
const searchOf = (X: Needs, q: URLSearchParams) => {
  const at = q.get("s");
  if (at == null || !/^\d+$/.test(at)) return null;
  const item = X.searches[+at];
  return item && !item.archived && item.draft !== true ? { at: +at, item } : null;
};

/** the Searches tab of the need of the search named, else of the open need; the page of every search when there is neither */
function searches(X: Needs, q: URLSearchParams): Address {
  const found = searchOf(X, q),
    own = found ? X.needs[found.item.need == null ? 0 : Number(found.item.need)] : undefined,
    need = own ?? X.open;
  if (!need) return ["o01-every-search", ""];
  return ["o01-need", `${needArg(need)}&tab=searches${found && own ? `&s=${found.at}` : ""}`];
}

/** the ways of the search window an address of New search can name; any other state opens it on the fields */
const WAY = /^(similar|jd|boolean|manual|m-[a-z]+)$/;

/** the search window over the Searches tab of the open need, on the way the address names */
function newSearch(X: Needs, q: URLSearchParams): Address {
  if (!X.open) return ["o01-needs", ""];
  const state = q.get("state") ?? "",
    way = state === "file" ? "jd" : WAY.test(state) ? state : "manual";
  return ["o01-need", `${needArg(X.open)}&tab=searches&way=${way}`];
}

/** the Assessment tab of the open need, with the person, the criterion or the words the address names (criteria/state.ts enter) */
function criteria(X: Needs, q: URLSearchParams): Address {
  if (!X.open) return ["o01-needs", ""];
  const named = ["p", "crit", "cwq"].flatMap(k => {
    const v = q.get(k);
    return v ? [`&${k}=${encodeURIComponent(v)}`] : [];
  });
  return ["o01-need", `${needArg(X.open)}&tab=assessment${named.join("")}`];
}

/** where an address of an old page leads now; null for any other address */
export function moved(K: App, view: string, q: URLSearchParams): Address | null {
  const page = { "o01-searches": searches, "o01-search": newSearch, "o01-criteria": criteria }[view];
  if (!page || !shared.O01) return null;
  const to = page(shared.O01(K), q),
    tab = view === "o01-criteria" ? "assessment" : "searches";
  /* from the need's own page the tab does not change with the address: it is said here */
  if (to[0] === "o01-need") Object.assign(O01NEEDPAGE.Q, { tab, tabAuto: false });
  return to;
}
