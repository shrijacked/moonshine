/* The queue of a page that holds its own documents (the demo, a trial): the same lines as the server's, worked out from the
   sequences on screen, and its actions written on their records. Nothing here asks the server or sends anything.
   aheadHere is the one count of what leaves on which day: the queue, the list's "today" and the calendar of the Rules tab all
   read it. */
import { forecast } from "../../../../src/contracts/forecast.ts";
import type { Hold } from "../../../../src/contracts/held.ts";
import { dayIn, scheduleOf, type SendWindow, skipDaysOf, windowOf } from "../../../../src/contracts/sending.ts";
import type { Queue, QueueItem } from "../../../../src/contracts/sequence-queue.ts";
import type { App } from "../../../../src/screen-types.ts";
import { figuresOf, LIMITS, nextStep } from "../sequence-figures.ts";
import { SEQ } from "../screen-sequences.ts";
import { APPSENDING } from "../words.ts";
import { holdsHere } from "./schedule/held.ts";
import type { Run, Seq } from "./types.ts";

/** the record of a person, with what the queue writes on it */
type Held = Run & {
  at?: { step: number; day: string; by: null; on: string };
  ok?: { step: number; by: null; at: string };
};

const today = (zone: string) => dayIn(new Date(), zone);
const plus = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const teamHours = () => ({ start: APPSENDING.start, end: APPSENDING.end, time_zone: APPSENDING.zone });
export const ACCEPTANCE = "waiting for the invitation to be accepted";
export const COMPANY = "works at a company the agency does not recruit from";

/** the people of a sequence with a message still to get, and the day its wait makes the step due */
export function waitingHere(K: App, s: Seq, zone = APPSENDING.zone) {
  const plain = { ...s, state: "active", rules: [true, false], schedule: undefined };
  return SEQ.people(K, s).flatMap(p => {
    const w = SEQ.where(K, plain, p),
      step = s.steps[w.done];
    if (SEQ.stopped(w) || !step) return [];
    const run: Held = SEQ.runOf(K, s, p) ?? {},
      moved = run.at?.step === w.done ? run.at : null,
      due =
        moved?.day ?? nextStep(plain, SEQ.runOf(K, s, p), zone, new Date(), today(zone))?.day ?? w.day ?? today(zone);
    return [
      {
        p,
        run,
        step,
        moved,
        id: String(p.id),
        at: w.done,
        due,
        company: !!SEQ.keptOf(K, s, p),
        waits: !!step.cond && run.accepted !== true
      }
    ];
  });
}

export type Pace = { window: SendWindow; perDay: number | null; newPerDay: number | null };
/** what of these people leaves on which day, by the sequence's pace and the team's limits, the held left out */
export function aheadHere(s: Seq, people: ReturnType<typeof waitingHere>, pace: Pace, holds: Hold[]) {
  const zone = pace.window.zone,
    now = new Date(),
    sent = Object.values(SEQ.Q.D.runs[s.id] ?? {}).flatMap(r =>
      Object.entries(r.steps ?? {}).filter(
        ([, x]) => x.on && !x.failed && !x.skipped && dayIn(new Date(x.on), zone) === today(zone)
      )
    );
  return forecast({
    steps: s.steps,
    waiting: people.map(x => ({ id: x.id, step: x.at, due: x.due })),
    ...pace,
    now,
    today: { sent: sent.length, started: sent.filter(([i]) => i === "0").length },
    team: { limits: { ...LIMITS }, used: figuresOf(SEQ.Q.D, APPSENDING.zone).used },
    holds
  });
}

/** the holds a page of its own documents can tell: acceptance, the company, a contact by another sequence */
export function holdsOfPage(s: Seq, people: ReturnType<typeof waitingHere>, skipDays: number | null): Hold[] {
  const own = holdsHere(
      { seq: s.id, ask: false },
      {
        runs: SEQ.Q.D.runs,
        due: people.map(x => ({ id: x.id, step: x.at })),
        kept: id => !!people.find(x => x.id === id)?.company,
        now: new Date(),
        skipDays
      }
    ),
    held = new Set(own.map(h => h.person));
  return [
    ...own,
    ...people
      .filter(x => x.waits && !held.has(x.id))
      .map(x => ({ person: x.id, step: x.at, why: ACCEPTANCE, from: null }))
  ];
}

export function queueHere(K: App, days: number): Queue {
  const zone = APPSENDING.zone,
    from = today(zone),
    last = plus(from, days - 1),
    items: QueueItem[] = [];
  let after = 0;
  for (const s of SEQ.Q.seqs ?? []) {
    if (s.state !== "active" || SEQ.needClosed(K, s)) continue;
    const window = windowOf(s, teamHours()),
      people = waitingHere(K, s, window.zone),
      own = scheduleOf(s),
      pace = { perDay: own?.perDay ?? null, newPerDay: own?.newPerDay ?? null },
      holds = holdsOfPage(s, people, skipDaysOf(s)),
      ahead = aheadHere(s, people, { window, ...pace }, holds),
      leaves = new Map(
        Object.entries(ahead.days)
          .reverse()
          .flatMap(([day, x]) => [...x.first, ...x.follow].map(p => [`${p.id}\n${p.step}`, day] as const))
      );
    for (const x of people) {
      const planned = leaves.get(`${x.id}\n${x.at}`) ?? x.due,
        day = planned < from ? from : planned;
      if (day > last) {
        after += 1;
        continue;
      }
      const values = SEQ.valuesFor(K, s, x.p);
      items.push({
        seq: s.id,
        sequence: s.name,
        person: x.id,
        name: x.p.short,
        step: x.at,
        ch: x.step.ch,
        day,
        subject: SEQ.fill(x.step.subj ?? "", values),
        text: SEQ.fill(x.step.b, values),
        why: holds.find(h => h.person === x.id && h.step === x.at)?.why ?? null,
        checked: x.run.ok?.step === x.at ? { by: null, at: x.run.ok.at } : null,
        moved: x.moved ? { day: x.moved.day, by: null, on: x.moved.on } : null
      });
    }
  }
  items.sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
  return { zone, today: from, days, live: false, byService: false, limits: { ...LIMITS }, items, later: after };
}

/** "move", "check" or "stop" on the page's own record, as the server would write it */
export function actHere(
  action: "move" | "check" | "stop",
  body: { seq?: string; person?: string; step?: number; day?: string | null; checked?: boolean }
) {
  const { runs } = SEQ.Q.D,
    seq = body.seq ?? "",
    person = body.person ?? "";
  runs[seq] ??= {};
  runs[seq][person] ??= { steps: {} };
  const run: Held = runs[seq][person],
    step = body.step ?? 0,
    at = new Date().toISOString();
  if (action === "stop") run.stopped = true;
  else if (action === "check") {
    if (body.checked) run.ok = { step, by: null, at };
    else delete run.ok;
  } else if (body.day) run.at = { step, day: body.day, by: null, on: at };
  else delete run.at;
}
