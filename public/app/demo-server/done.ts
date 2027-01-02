/* Which of the acts of "What to try" the visitor has done: kept with the visit, told to the list when one more is. */
import { content, put } from "./state.ts";

export type Act = "launch" | "proof" | "calibrate" | "sequence" | "answer" | "scores";
const KEY = "@demo/done";
let last: { text: string; acts: Act[] } = { text: "", acts: [] };
/** the acts done so far; the same list while nothing was added */
export function done(): Act[] {
  const acts: Act[] = content(KEY) ?? [],
    text = acts.join();
  if (text !== last.text) last = { text, acts };
  return last.acts;
}
const heard = new Set<() => void>();
export const onDone = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export function did(act: Act) {
  if (done().includes(act)) return;
  put(KEY, { d: [...done(), act] });
  for (const f of heard) f();
}
