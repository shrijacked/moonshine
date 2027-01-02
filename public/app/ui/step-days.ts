/* The day a person first reached each step of a need, kept on the person beside the step itself. */
import type { App, NeedAdded, Person } from "../../../src/screen-types.ts";
import { APPWORDS } from "./words.ts";

/** Notes that the person stands at this step from now on. The first day stays; a step back forgets the days of the later steps, so a
    step picked by mistake leaves none. The steps in between are not guessed. */
export function reached(p: Pick<Person, "o01on">, needKey: string, step: number, now = new Date()) {
  const had = Object.entries(p.o01on?.[needKey] ?? {}).filter(([s]) => Number(s) <= step);
  p.o01on = { ...p.o01on, [needKey]: { [step]: now.toISOString(), ...Object.fromEntries(had) } };
}

/** The step the stage of a person says, 0 to 5; the first one at an interview of the sample is submitted. */
export function stageStep(K: App, p: Person) {
  const s = K.stage(p),
    { KEY } = APPWORDS;
  if (s === "Interview") return p === K.P.find(x => K.stage(x) === "Interview") ? 5 : 4;
  return s === KEY.replied ? 3 : s === KEY.contacted ? 2 : s === "Kept" ? 1 : 0;
}

/** The step a person stands at once what happened is counted: a message that went brings them to Contacted (2), a reply to Replied (3),
    unless their step was set by hand after it. at: when it happened, NaN when no time was stored, undefined when it never did. */
export function raised(step: number, to: 2 | 3, setOn: string | undefined, at: number | undefined) {
  if (at === undefined || (setOn && !(at > Date.parse(setOn)))) return step;
  return Math.max(step, to);
}

/** The day a person was first selected for a need, or moved further at once; a person put in as selected before the days were kept has
    the day of the add. "" when no day is known. */
export function selectedOn(p: Pick<Person, "o01on">, needKey: string, add?: Partial<NeedAdded>): string {
  const days = Object.entries(p.o01on?.[needKey] ?? {})
    .filter(([s]) => Number(s) >= 1)
    .map(([, at]) => at);
  return days.sort()[0] ?? ((add?.s ?? 0) >= 1 ? (add?.at ?? "") : "");
}

export { interviewedThisWeek } from "../../../src/step-days.ts";
