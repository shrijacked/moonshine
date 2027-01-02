/* How many people match the search of a new need, and the request it is asked with. A count is a number only and spends nothing. */
import { copyAsk } from "../crm-copy.ts";
import { notReady } from "../not-connected.ts";
import { askableOf, NOT_ASKABLE, notAsked, pdlBody } from "../searches/body.ts";
import { draftFields, searchSet } from "./draft-search.ts";
import { findsNobody } from "./facts-in.ts";
import { type Fields, required, wordsOf } from "./search.ts";
import { draw, real, S } from "./state.ts";
import { plural } from "../words.ts";

/** SAMPLE: the invented count of the invented search */
export const SAMPLE = { people: 1240, crm: 93 };

const likeOf = (fields: Fields, at: number | null, place: string) => ({
  crit: Object.entries(fields).map(([id, v]) => ({
    id,
    l: id,
    ic: "",
    inc: v.inc,
    exc: v.exc ?? [],
    range: v.range ? [v.range.min, v.range.max] : null
  })),
  /* a person needs a word of every group, as the step Criteria shows them */
  kg: fields.key?.groups ?? null,
  when: { lang: fields.lang?.when ?? "any" },
  ...(at == null ? {} : { at }),
  needPlace: place
});
/** the one request of these fields, for a count and for a run: the Searches screen's own, so the need's place comes in the same way, and
    a place or a language the people search does not take is left out the same way (N.out names it) */
export const bodyOf = (fields: Fields, at: number | null, place: string) => pdlBody(likeOf(fields, at, place));
export async function countPeople(fields: Fields, place = S.place ?? ""): Promise<{ n: number | null; why: string }> {
  if (notReady("people-search")) return { n: null, why: "No people search is connected" };
  const { criteria } = bodyOf(fields, null, place);
  if (!askableOf(criteria)) return { n: null, why: NOT_ASKABLE };
  try {
    const r = await fetch("/api/v3/people-search/count", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ criteria })
    });
    const a = r.ok ? await r.json() : null;
    if (a?.total != null && Number.isFinite(Number(a.total))) return { n: Number(a.total), why: "" };
    return { n: null, why: a?.why || "The people search gave no count" };
  } catch {
    return { n: null, why: "The people search did not answer" };
  }
}
/** how many people of the app's copy of the CRM have the first words of the search; null when nobody counted them */
export async function countCrm(words: string): Promise<number | null> {
  if (!words) return null;
  const { available, total } = await copyAsk("POST", "/people", { kind: "candidate", q: words, limit: 0 });
  return available === true && typeof total === "number" ? total : null;
}

/** the words of the search the CRM copy is counted with */
const crmWords = () =>
  S.srch
    ? required(S.srch)
        .map(g => wordsOf(g)[0]?.word)
        .filter(Boolean)
        .slice(0, 3)
        .join(" ")
    : "";
/** whether the search as it stands was counted and finds nobody */
export async function nobody() {
  if (!real()) return !searchSet();
  const [people, crm] = await Promise.all([countPeople(draftFields()), countCrm(crmWords())]);
  return findsNobody(people.n, crm);
}

type Counts = { people: number | null; crm: number | null; busy: boolean; why: string; out: string[] };
/** people is null until somebody counted: never 0, which means that nobody matches */
export const N: Counts = { people: null, crm: null, busy: false, why: "", out: [] };
/** the count as a card says it; nothing while it is asked for or when nobody counted */
export const peopleSaid = () => (N.people == null || N.busy ? "" : plural(N.people, "person", "people"));
let sig = "",
  timer: ReturnType<typeof setTimeout> | undefined;
/** counts again 0.4 s after the last change of the search; the answer for an older search is dropped */
export function recount() {
  const fields = draftFields();
  N.out = notAsked(likeOf(fields, null, S.place ?? ""));
  if (!real()) {
    const some = searchSet() ? SAMPLE : { people: 0, crm: 0 };
    if (N.people === some.people) return;
    Object.assign(N, some);
    return draw();
  }
  const words = crmWords(),
    now = JSON.stringify([fields, words, notReady("people-search")]);
  if (now === sig) return;
  sig = now;
  clearTimeout(timer);
  if (!Object.keys(fields).length) {
    /* no field to count by, as with a Boolean alone */
    Object.assign(N, { people: null, crm: null, busy: false, why: "" });
    return draw();
  }
  N.busy = true;
  draw();
  timer = setTimeout(async () => {
    const [people, crm] = await Promise.all([countPeople(fields), countCrm(words)]);
    if (sig !== now) return;
    Object.assign(N, { people: people.n, crm, busy: false, why: people.why });
    draw();
  }, 400);
}
