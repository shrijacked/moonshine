/* How many people the fields find, shown beside the sheet. A count is a number only and spends nothing (searches/body.ts pdlBody is the
   request a run sends). The sample shows its own figure; a search with no count says why. */
import { useEffect, useState } from "react";
import type { Needs, SearchField } from "../../../../src/screen-types.ts";
import { countCrm } from "../newneed/counts.ts";
import { notReady } from "../not-connected.ts";
import { askableOf, NOT_ASKABLE, pdlBody } from "../searches/body.ts";
import { psVendor } from "../searches/why.ts";
import { manualCount } from "./manual.ts";

export type Count = { n: number | null; said: string; reading?: boolean };
const NONE: Count = { n: null, said: "" };

async function ask(criteria: object): Promise<Count> {
  const vendor = await psVendor();
  if (vendor === "renidly" || vendor == null) return { n: null, said: "Counted when the search runs" };
  const r = await fetch("/api/v3/people-search/count", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ criteria })
  });
  const j = r.ok ? await r.json() : null;
  return j && !j.unknown && j.total != null && Number.isFinite(Number(j.total))
    ? { n: Number(j.total), said: "" }
    : { n: null, said: j?.why || "Counted when the search runs" };
}

/** how many of the CRM's own copy fit: the first word of each group of keywords, else the first title; null when nobody counted them */
export function useCrmCount(X: Needs, groups: SearchField[]): number | null {
  const keys = groups.find(g => g.id === "key"),
    words = (keys?.groups?.map(g => g[0]) ?? keys?.inc ?? []).filter(Boolean).slice(0, 3),
    q = words.length ? words.join(" ") : (groups.find(g => g.id === "titles")?.inc[0] ?? ""),
    [had, setHad] = useState<{ q: string; n: number | null }>({ q: "", n: null });
  useEffect(() => {
    if (!X.real || !q || notReady("crm")) return;
    let off = false;
    const t = setTimeout(() => {
      countCrm(q)
        .catch(() => null)
        .then(n => {
          if (!off) setHad({ q, n });
        });
    }, 400);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [X, q]);
  return q && had.q === q ? had.n : null;
}

export function useCount(X: Needs, groups: SearchField[]): Count {
  const set = groups.filter(g => g.inc.length || g.exc.length || g.range),
    crit = set.map(g => ({ id: g.id, l: g.l, ic: g.ic, inc: g.inc, exc: g.exc, range: g.range ?? null })),
    sig = JSON.stringify([crit, set.map(g => g.oi ?? 0)]),
    [had, setHad] = useState<Count & { sig: string }>({ ...NONE, sig: "" });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `sig` holds all of the criteria
  useEffect(() => {
    if (!X.real || !crit.length || notReady("people-search")) return;
    const { criteria } = pdlBody({ crit });
    if (!askableOf(criteria)) return;
    let off = false;
    const t = setTimeout(() => {
      ask(criteria)
        .catch(() => ({ n: null, said: "The people search did not answer" }))
        .then(c => {
          if (!off) setHad({ ...c, sig });
        });
    }, 400);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [sig]);
  if (!X.real) return { n: set.length ? manualCount(X) : null, said: "" };
  if (!set.length) return NONE;
  if (notReady("people-search")) return { n: null, said: "No people search is connected" };
  if (!askableOf(pdlBody({ crit }).criteria)) return { n: null, said: NOT_ASKABLE };
  return had.sig === sig ? had : { n: had.n, said: "", reading: true };
}
