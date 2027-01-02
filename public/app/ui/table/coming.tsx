/* Lines on their way into a table with cells: grey ones with a light that crosses them while they are waited for, and the way a new line
   fills in, cell after cell. Who asked for less motion sees both stand still. */
import { useRef } from "react";
import { Bar, Spot, useLight } from "../waiting.tsx";
import { calm } from "./carry.ts";
import "./coming.css";

/** how long after the last word of a run a line still counts as brought by it */
const AFTER = 6000;
/** the lines that fill in one after another; those of a wave after them come at once with the last */
const TURNS = 30;

/** The lines that came since the table was opened, each with its turn. Those that were there are not new; a line fills in once. */
export function useArrivals(ids: string[], on: boolean): ReadonlyMap<string, number> {
  const at = useRef<{ seen: Set<string>; fresh: Map<string, number>; last: number; ends: number } | null>(null),
    now = Date.now();
  at.current ??= { seen: new Set(ids), fresh: new Map(), last: 0, ends: 0 };
  const a = at.current;
  if (on) a.last = now;
  /* drawn again by a scroll, a line that filled in stands */
  if (a.fresh.size && now > a.ends) a.fresh = new Map();
  const came = ids.filter(id => !a.seen.has(id));
  for (const id of came) a.seen.add(id);
  if (came.length && now - a.last < AFTER && !calm()) {
    a.fresh = new Map(came.map((id, i) => [id, Math.min(i, TURNS)]));
    a.ends = now + 2400;
  }
  return a.fresh;
}

/** Grey lines under those that are here, for the `left` that can still come. @param first the table itself is read: it stands full at once
    @param logo a line starts with a logo, not with a face */
export function Ghosts({ cols, left, first, logo }: { cols: number; left: number; first?: boolean; logo?: boolean }) {
  const light = useLight();
  return Array.from({ length: first ? left : Math.max(1, Math.min(left, 14)) }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: grey lines, all the same
    <tr key={`ghost:${i}`} className="mt-soon" style={{ ...light, "--turn": first ? 0 : i }}>
      <td className="mt-nm">
        <span>
          <Spot round={!logo} size={logo ? 26 : 30} />
          <Bar i={i} />
        </span>
      </td>
      {Array.from({ length: cols }, (_, c) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: one cell for each column
        <td key={c}>
          <Bar i={i * 3 + c * 2} />
        </td>
      ))}
      <td className="mt-z" />
    </tr>
  ));
}
