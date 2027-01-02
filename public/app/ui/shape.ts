/* How a list looked the last time it was read in this browser, so that the wait for it has the same shape: how many lines, how high a
   card, how wide each column. Numbers only: never a name, or a word of a line. */
import { useEffect } from "react";

export type Shape = {
  lines: number;
  /** how many there are in all, when only a part is read */
  all?: number;
  /** how wide the window was: another one has other widths and heights */
  wide?: number;
  high?: number;
  cols?: { [column: string]: number };
};
const size = (v: unknown) => (typeof v === "number" && v >= 0 && v < 1e7 ? Math.round(v) : undefined);

const place = (list: string) => `app.shape.${list}`;

/** null when nothing was kept, or what was kept is old or broken */
export function shapeOf(list: string): Shape | null {
  try {
    const { lines, all, wide, high, cols } = JSON.parse(localStorage.getItem(place(list)) ?? ""),
      kept = size(lines);
    if (kept === undefined) return null;
    return {
      lines: kept,
      all: size(all),
      wide: size(wide),
      high: size(high),
      cols: Object.fromEntries(Object.entries(cols ?? {}).flatMap(([id, w]) => (size(w) ? [[id, size(w) ?? 0]] : [])))
    };
  } catch {
    return null;
  }
}
export function keepShape(list: string, shape: Shape) {
  try {
    localStorage.setItem(place(list), JSON.stringify({ ...shapeOf(list), ...shape }));
  } catch {
    /* private window: the next wait has the usual shape */
  }
}

/** How many grey lines stand for a list while it is read: as many as it had the last time. One that was empty waits as one line.
    @param now how many it has, or null while it is read  @param first how many the first time  @param most how many fit */
export function useLines(list: string, now: number | null, first: number, most = 12) {
  useEffect(() => {
    if (now !== null) keepShape(list, { lines: now });
  }, [list, now]);
  return now === null ? Math.max(1, Math.min(most, shapeOf(list)?.lines ?? first)) : 0;
}
