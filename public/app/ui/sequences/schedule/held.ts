/* The people of a sequence the job would hold, for the calendar of its Rules tab. A page of real documents asks the server, which
   asks the job's own rules; a demo or trial page, where nothing is ever sent, asks the rules it can read from its own documents. */
import { useEffect, useState } from "react";
import { contactedIn, type Held, type HeldBody, type Hold } from "../../../../../src/contracts/held.ts";
import { AppStore } from "../../store.ts";
import { flushed } from "../../store-flush.ts";
import { askReal, awayFromReal } from "../real.ts";

/** `reading`: nothing has answered yet, so `wait` is for a screen reader only */
export type Answer = { holds: Hold[]; wait: string; reading?: boolean };

/** the holds a page can tell by itself: the companies not recruited from, and a contact by another sequence */
export function holdsHere(
  body: HeldBody,
  {
    runs,
    due,
    kept,
    now,
    skipDays
  }: {
    runs: Parameters<typeof contactedIn>[0];
    due: { id: string; step: number }[];
    kept: (person: string) => boolean;
    now: Date;
    skipDays: number | null;
  }
): Hold[] {
  return due.flatMap(({ id, step }): Hold[] => {
    const why = kept(id)
      ? "works at a company the agency does not recruit from"
      : skipDays &&
          contactedIn(runs, { seq: body.seq, person: id }, now, skipDays, {
            counts: x => "dry" in x && x.dry === false,
            place: () => ""
          })
        ? `contacted in the last ${skipDays} days by another sequence`
        : "";
    return why ? [{ person: id, step, why, from: null }] : [];
  });
}

/** `here`: the answer of a page with its own documents. Read again when what would be saved changes; the answer before stays
    meanwhile. */
export function useHeld(body: HeldBody, here: () => Hold[]): Answer {
  const away = awayFromReal(AppStore),
    key = JSON.stringify(body),
    [answer, setAnswer] = useState<Answer>({
      holds: [],
      wait: "Checking who may be written to",
      reading: true
    });
  useEffect(() => {
    if (away) return;
    let gone = false;
    const read = async () => {
      try {
        await flushed(AppStore);
        const r = await askReal(AppStore, () =>
          fetch("/api/v3/sequences/held", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: key
          })
        );
        if (!r?.ok) throw new Error("refused");
        const held: Held = await r.json();
        if (!gone) setAnswer({ holds: held.holds, wait: "" });
      } catch {
        if (!gone) setAnswer({ holds: [], wait: "Who is held could not be checked, so no days are shown" });
      }
    };
    /* a drag changes the draft many times a second: asked once it rests */
    const soon = setTimeout(() => void read(), 300);
    return () => {
      gone = true;
      clearTimeout(soon);
    };
  }, [away, key]);
  return away ? { holds: here(), wait: "" } : answer;
}
