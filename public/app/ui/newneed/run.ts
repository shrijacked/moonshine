/* The first run of the search of the need just made. It starts at once when that was asked, and one the page was left before it answered is
   read again; its people join the need a page at a time, as they are read. In the sample nothing is asked. */
import type { App, Need, Needs, Search, ServicePerson } from "../../../../src/screen-types.ts";
import type { RunAnswer } from "../../../../src/screen-types-answers.ts";
import { APP } from "../../_kit/app.ts";
import { O01X } from "../data.ts";
import { addKnown } from "../known.ts";
import { notReady } from "../not-connected.ts";
import { ask, asksNobody, errorOf, join, note, ofNeed, pages, ruledSaid, saidOf } from "../searches/need-run.ts";
import { ruledCount } from "../searches/why.ts";
import { APPSERVICE } from "../words.ts";
import { bodyOf } from "./counts.ts";
import { fieldsOf } from "./search.ts";
import { S, again, asked, keepMade, real, shown } from "./state.ts";
import type { FirstRun } from "./types.ts";

/** a run is being read by this page: a redraw meanwhile reads it no second time */
let back = false;
/** the search whose run did not answer this page: a redraw does not ask it again */
let silent: Search | undefined;
export const made = (X: Needs): Search | undefined => (S.madeAt == null ? undefined : X.searches[S.madeAt]);

/** how the first search stands after an answer: a run that waits is not being read */
const standOf = (a: RunAnswer, found: number): FirstRun => ({
  ...{ busy: false, source: a.source || "", found, err: saidOf(a.error), ruled: ruledCount(a.progress) },
  ...(a.status === "running" ? (a.waiting ? { left: true } : { reading: true }) : {})
});
/** the pages ended: a run this page still read goes on at the server */
const ended = ({ reading, ...run }: FirstRun): FirstRun => (reading ? { ...run, left: true } : run);
/** the people of one answer join the need, and the page that shows it draws them */
async function joinNeed(K: App, X: Needs, n: Need, s: Search, at: number, people: ServicePerson[]) {
  const some = await join(K, X, n, s, at, people);
  if (shown() || (some && document.body.dataset.cur === "o01-need")) APP.redraw();
}
/** every page is with the need: the search is marked, so its people join once */
function joined(X: Needs, s: Search) {
  s.runIn = true;
  X.save("searches");
}
/** the search asks for nobody yet, by no place either: a people search refuses it */
export const asksNothing = () => asksNobody(bodyOf(S.srch ? fieldsOf(S.srch) : {}, S.madeAt, S.place || "").criteria);
/** whether creating the need runs its first search at once: now, for somebody, on a people search that is ready */
export const runsFirst = (off = notReady("people-search")) =>
  S.first === "now" && S.src.has("LinkedIn") && !off && !asksNothing();
export async function firstRun(K: App, n: Need) {
  const X = O01X,
    at = S.madeAt,
    s = made(X);
  if (!real() || at == null || !s) return;
  if (!runsFirst()) {
    await addKnown(K, X, n);
    return again();
  }
  const same = asked(),
    { criteria } = bodyOf(S.srch ? fieldsOf(S.srch) : {}, at, S.place || "");
  S.frun = { busy: true, source: "", found: 0, err: null };
  Object.assign(s, {
    runKey: `nn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    runCrit: criteria
  });
  X.save("searches");
  /* the answer can take half a minute */
  again();
  let done = S.frun;
  back = true;
  try {
    /* first, so that nobody the agency knows is paid for */
    await addKnown(K, X, n);
    again();
    for await (const a of pages(await ask("", { criteria, max: s.max, key: s.runKey, ...ofNeed(n) }))) {
      const people = note(X, s, a);
      done = standOf(a, s.found);
      if (same()) S.frun = done;
      await joinNeed(K, X, n, s, at, people);
    }
    joined(X, s);
  } catch (e) {
    done = done.busy ? { busy: false, source: "", found: 0, err: errorOf(e) } : { ...done, err: errorOf(e) };
  }
  done = ended(done);
  back = false;
  /* another need may have been started meanwhile: the people joined this one all the same */
  if (!same()) return;
  S.frun = done;
  keepMade();
  again();
}
/** a page left before the first run answered reads that run: by its id, else by the key it was started with, which starts no second one */
export async function readRun(K: App) {
  const X = O01X,
    at = S.madeAt,
    s = made(X);
  if (!real() || at == null || !s || !(s.runId || s.runKey) || s.runIn || s === silent || back || S.frun?.busy) return;
  const n = X.needs.find(x => x?.i === s.need);
  if (!n) return;
  back = true;
  const same = asked();
  try {
    /* not started as far as this page knows: whom the agency knows comes first, as in firstRun */
    if (!s.runId) await addKnown(K, X, n);
    const first = s.runId
      ? await ask(`/${encodeURIComponent(s.runId)}`)
      : await ask("", { criteria: s.runCrit, max: s.max, key: s.runKey, ...ofNeed(n) });
    for await (const a of pages(first)) {
      const people = note(X, s, a);
      if (same()) S.frun = standOf(a, s.found);
      await joinNeed(K, X, n, s, at, people);
    }
    joined(X, s);
  } catch {
    /* the need's own page shows its search, with "Run now" */
    silent = s;
  }
  back = false;
  if (!same()) return;
  S.frun &&= ended(S.frun);
  keepMade();
  again();
}

/** "the sample people search", "the people search", or its name: what the run went to, in the words of the screens */
export function ranOn(source: string) {
  const name = APPSERVICE.searchName,
    own = source && !/\s/.test(source) && source === source.toLowerCase() && !name.toLowerCase().includes(source);
  return own ? `the ${source} ${name}` : APPSERVICE.search;
}

/** how the first search stands, in one word and in a line: "Running" only while its pages are read
 * @param since the need holds people though this run found nobody: the agency knew them, or a later run or a person brought them */
export function runSaid(run: FirstRun, since = false): { state: string; text: string } {
  const on = ranOn(run.source),
    err = (run.err ?? "").replace(/[.\s]+$/, ""),
    show = "They show under People on the need.";
  if (run.busy) return { state: "Starting", text: `The first search starts on ${ranOn("")}.` };
  if (err && !run.source)
    return { state: "Not run", text: `${err}. Open the search and run it again: nothing was lost.` };
  if (err)
    return {
      state: "Stopped",
      text: `The first search on ${on} stopped: ${err}. ${run.found} found. Open the search to run it again.`
    };
  if (run.reading)
    return { state: "Running", text: `The first search runs on ${on}: ${run.found} found so far. ${show}` };
  if (run.left)
    return {
      state: "Not finished",
      text: `The first search on ${on} is not finished: ${run.found} found so far. Open the search to read the rest.`
    };
  const ruled = ruledSaid(run.ruled ?? 0);
  if (since && !run.found)
    return {
      state: "Done",
      text: `The first search on ${on} found nobody new${ruled ? ` to contact. ${ruled}` : "."} The people below are not from this search.`
    };
  return {
    state: "Done",
    text: `The first search on ${on} is done: ${
      run.found
        ? [`${run.found} found.`, ruled, show].filter(Boolean).join(" ")
        : ruled
          ? `nobody new to contact. ${ruled}`
          : "nobody found. Open the search, loosen its criteria and run it again."
    }`
  };
}
