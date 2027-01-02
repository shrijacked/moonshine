/* The queue of messages of the Sequences screen, and the counts of each step (src/contracts/sequence-queue.ts). The queue
   asks the job's own function (sequences.ts plansFor), so it says of each message what the job will do. Its three actions
   write one person's run of x.sequences and send nothing: the job reads what they wrote (when.ts: at; a stop). */

import { dayOver, firstDay, runsOn, scheduleOf, windowOf } from "../../../src/contracts/sending.ts";
import type { Queryable, Rows } from "../db/database.ts";
import type { Hours } from "./when.ts";
import type { CampaignRecord, PersonRun, SentStep, Sequence, SequencesDoc } from "./stored-docs.ts";
import type { ActionEnd, QueueItem, Queue, SequenceFigures } from "../../../src/contracts/sequence-queue.ts";
import {
  KEY,
  LIMIT_OF,
  LIMITS,
  countsIn,
  inner,
  limitsOf,
  liveOf,
  plansFor,
  ruleOn,
  todayOf,
  textOf,
  usedOn,
  type SequenceMessaging
} from "./sequences.ts";
import { readDoc, updateDoc } from "./docs.ts";
import { valuesOf } from "./person.ts";
import { dayIn } from "../usecases/campaigns/clock.ts";
import { handleOfValue } from "../found/identity.ts";
import { safeKey } from "../routes/v3/state.ts";
import { ensureState } from "../crm-copy/schema.ts";
import { faultOf } from "../db/database.ts";
import { SERVICE_THREAD } from "../usecases/inbox/reply-message.ts";

const DAY_MS = 864e5;
export const ACCEPTANCE = "waiting for the invitation to be accepted";
export const NO_MESSAGING = "messaging is not connected: nothing is sent";

const after = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const weekend = (day: string) => [0, 6].includes(new Date(day).getUTCDay());
const own = <T>(o: { [k: string]: T } | undefined, k: string) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
/* a sequence's records hold each person's run and, under its own key, the campaign's */
const isRun = (r: PersonRun | CampaignRecord | undefined): r is PersonRun =>
  !!r && !("campaign" in r) && !("pendingCampaign" in r);
const runOf = (D: SequencesDoc | null | undefined, seq: string, person: string) => {
  const r = own(own(D?.runs, seq), person);
  return isRun(r) ? r : undefined;
};

/** The first step of a run with no record that counts in this mode, else null. */
function nextOf(s: Sequence, run: PersonRun | undefined, live: boolean) {
  const counts = countsIn(live);
  let i = 0;
  while (i < s.steps.length && counts(run?.steps?.[i])) i++;
  return i < s.steps.length ? i : null;
}

/* The day step i leaves: the day a person moved it to, else its wait after the step before, on the sequence's own clock as the job
   reads it (sequences.ts dueSteps); never a day gone by on the team's. */
function dayOfStep(s: Sequence, run: PersonRun | undefined, i: number, now: Date, hours: Hours) {
  const window = windowOf(s, hours),
    zone = window.zone,
    today = dayIn(now, zone),
    moved = run?.at?.step === i ? run.at.day : null,
    before = run?.steps?.[i - 1]?.on;
  let day = moved ?? (before ? after(dayIn(new Date(before), zone), Math.trunc(Number(s.steps[i].d) || 0)) : today);
  if (!moved && run?.wait) day = [day, after(dayIn(new Date(run.wait), zone), 1)].sort()[1];
  if (day < today) day = today;
  if (day === today && runsOn(day, window).length && dayOver(now, window)) day = after(day, 1);
  return [firstDay(day, window), dayIn(now, hours.time_zone)].sort()[1];
}

type Waiting = { s: Sequence; person: string; i: number; day: string; run: PersonRun | undefined };
function waitingOf(D: SequencesDoc, live: boolean, now: Date, hours: Hours): Waiting[] {
  return D.list.flatMap(s => {
    if (s.state !== "active" || !safeKey(String(s.id))) return [];
    return (own(D.enrolled, s.id) ?? []).map(String).flatMap(person => {
      if (!safeKey(person)) return [];
      const run = runOf(D, s.id, person);
      if (run?.stopped) return [];
      const i = nextOf(s, run, live);
      return i === null ? [] : [{ s, person, i, day: dayOfStep(s, run, i, now, hours), run }];
    });
  });
}

/** What is due from today, for `days` days: the next message of each person of each running sequence. */
export async function readQueue({
  db,
  messaging,
  now,
  hours,
  days,
  refused
}: {
  db: Queryable;
  messaging: SequenceMessaging;
  now: Date;
  hours: Hours;
  days: number;
  /** the settings name a messaging connector that has no key yet: the job sends nothing */
  refused: boolean;
}): Promise<Queue> {
  await ensureState(db);
  const zone = hours.time_zone,
    today = dayIn(now, zone),
    last = after(today, days - 1),
    live = await liveOf(messaging, refused),
    byService = typeof messaging.startCampaign === "function",
    limits = await limitsOf(db),
    D = inner((await readDoc(db, KEY))?.value);
  const base = { zone, today, days, live, byService, limits };
  if (!D || !Array.isArray(D.list)) return { ...base, items: [], later: 0 };
  const all = waitingOf(D, live, now, hours),
    due = all.filter(w => w.day <= last);
  const { plans, ctx } = await plansFor(
    db,
    D,
    due.map(w => ({ seq: w.s.id, person: w.person, i: w.i })),
    { now, live, messaging }
  );
  const plan = new Map(plans.map(p => [`${p.seq}\n${p.person}`, p])),
    used = usedOn(D, now, zone);
  const count: { [day: string]: number } = Object.fromEntries(Object.keys(LIMITS).map(k => [`${today} ${k}`, used[k]]));
  /* the sequence's own limits a day: today's from what left, the days after from what is queued before */
  const own: { [slot: string]: { sent: number; started: number } } = {};
  const items = due
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((w): QueueItem => {
      const p = plan.get(`${w.s.id}\n${w.person}`),
        who = ctx.people.get(w.person),
        step = w.s.steps[w.i],
        need = w.s.needId == null ? null : ctx.needs.find(n => String(n.uid) === String(w.s.needId)),
        owner = ctx.owners.get(String(w.s.owner)),
        said = who && textOf(step, valuesOf(who, need, (need && ctx.sectors.get(need)) || "", owner ?? { name: "" }));
      let why: string | null =
        (refused ? NO_MESSAGING : p?.why) ?? (step.cond && w.run?.accepted !== true ? ACCEPTANCE : null);
      if (!why) {
        const channel = LIMIT_OF[step.ch] ?? step.ch,
          slot = `${w.day} ${channel}`;
        count[slot] = (count[slot] ?? 0) + 1;
        if (count[slot] > limits[channel]) why = `the team's limit of ${limits[channel]} a day is reached`;
      }
      const limit = scheduleOf(w.s);
      if (!why && (limit?.perDay || limit?.newPerDay)) {
        const slot = `${w.day} ${w.s.id}`,
          n =
            own[slot] ??
            (w.day === today ? todayOf(D, w.s.id, now, windowOf(w.s, hours).zone, live) : { sent: 0, started: 0 });
        own[slot] = n;
        if (limit.perDay && n.sent >= limit.perDay) why = `this sequence's limit of ${limit.perDay} a day is reached`;
        else if (w.i === 0 && limit.newPerDay && n.started >= limit.newPerDay)
          why = `this sequence starts ${limit.newPerDay} new people a day at most`;
        else {
          n.sent++;
          if (w.i === 0) n.started++;
        }
      }
      const ok = w.run?.ok,
        at = w.run?.at;
      return {
        seq: w.s.id,
        sequence: w.s.name,
        person: w.person,
        name: who?.name ?? "",
        step: w.i,
        ch: step.ch,
        day: w.day,
        subject: said?.why === undefined ? (said?.subject ?? "") : "",
        text: said?.why === undefined ? (said?.text ?? "") : "",
        why,
        checked: ok?.step === w.i ? { by: ok.by, at: ok.at } : null,
        moved: at?.step === w.i ? { day: at.day, by: at.by, on: at.on } : null
      };
    });
  return { ...base, items, later: all.length - due.length };
}

type Action = {
  db: Queryable;
  messaging: { live?: SequenceMessaging["live"]; startCampaign?: unknown };
  refused: boolean;
  now: Date;
  hours: Hours;
  by: string | null;
  seq: string;
  person: string;
};
const NOT_HERE = "this person is not in this sequence";

/* One person's run, changed on the version read (the job writes the same document): change answers why nothing is written. */
async function changeRun(
  { db, seq, person, by }: Pick<Action, "db" | "seq" | "person" | "by">,
  change: (run: PersonRun, s: Sequence) => string | null
): Promise<ActionEnd> {
  let why: string | null = NOT_HERE;
  if (safeKey(seq) && safeKey(person))
    await updateDoc(
      db,
      KEY,
      V => {
        const D = inner(V),
          s = D.list.find(x => x.id === seq);
        if (!s || !(own(D.enrolled, seq) ?? []).map(String).includes(person)) {
          why = NOT_HERE;
          return null;
        }
        D.runs ??= {};
        D.runs[seq] ??= {};
        D.runs[seq][person] ??= { steps: {} };
        const run = D.runs[seq][person];
        why = isRun(run) ? change(run, s) : NOT_HERE;
        return why === null ? V : null;
      },
      by ?? "app"
    );
  return why === null ? { ok: true } : { ok: false, why };
}

/* Why the message of step i can't be changed any more: it is not the person's next, or it left, or is leaving. */
function gone(s: Sequence, run: PersonRun, i: number, live: boolean) {
  if (run.stopped) return "this person is stopped in this sequence";
  const record: SentStep | undefined = run.steps?.[i];
  if (record && !(live && record.dry === true)) return "this message already left, or is leaving";
  return nextOf(s, run, live) === i ? null : "only the next message of a person can be changed";
}

/** Moves one message to another day; day null takes the move back. */
export async function moveStep({
  step,
  day,
  ...act
}: Action & { step: number; day: string | null }): Promise<ActionEnd> {
  const live = await liveOf(act.messaging, act.refused),
    today = dayIn(act.now, act.hours.time_zone);
  if (typeof act.messaging.startCampaign === "function")
    return { ok: false, why: "the messaging service runs this sequence: its days can't be changed from here" };
  return changeRun(act, (run, s) => {
    const no = gone(s, run, step, live);
    if (no) return no;
    if (day === null) {
      delete run.at;
      return null;
    }
    if (day < today) return "that day is past";
    if (day > after(today, 365)) return "a message is moved by a year at most";
    const window = windowOf(s, act.hours);
    if (!runsOn(day, window).length)
      return !window.own && ruleOn(s, 1) && weekend(day)
        ? "this sequence sends on weekdays only"
        : "this sequence does not send on that day";
    run.at = { step, day, by: act.by, on: act.now.toISOString() };
    return null;
  });
}

/** Marks the next message of a person as read by somebody, or takes the mark away. It does not let a held message go. */
export async function checkStep({ step, checked, ...act }: Action & { step: number; checked: boolean }) {
  const live = await liveOf(act.messaging, act.refused);
  return changeRun(act, (run, s) => {
    const no = gone(s, run, step, live);
    if (no) return no;
    if (checked) run.ok = { step, by: act.by, at: act.now.toISOString() };
    else delete run.ok;
    return null;
  });
}

/** Stops one person in one sequence, as the sequence's page does. */
export const stopPerson = (act: Pick<Action, "db" | "seq" | "person" | "by">) =>
  changeRun(act, run => {
    run.stopped ||= true;
    return null;
  });

/* The people who answered and whose conversation the messaging service read as interested, by their profile's handle. */
export async function interestedHandles(db: Queryable): Promise<Set<string>> {
  try {
    const { rows }: Rows<{ url: string | null }> = await db.query(
      `select p.profile_url as url from thread t join person p on p.id = t.person_id
         join app_state s on s.key = $1 || t.id where s.value ->> 'meaning' = 'interested'`,
      [SERVICE_THREAD]
    );
    return new Set(rows.flatMap(r => handleOfValue(r.url) ?? []));
  } catch (e) {
    if (faultOf(e).pgCode === "42P01" || faultOf(e).code === "42P01") return new Set(); /* no Inbox tables yet */
    throw e;
  }
}

const sentBack = (r: SentStep | undefined) => !!r && !r.failed && !r.skipped;
const answered = (r: PersonRun) =>
  r.stopped === "replied" || (r.stopped === "said no" && Object.values(r.steps ?? {}).some(x => x.dry === false));

/** Per sequence and step: what the records say, for the steps that left inside the period (days of the sending zone, both
    included). booked is null: the app records no meeting. */
export function stepFigures(
  D: SequencesDoc | null | undefined,
  { from, to, zone, live }: { from: string | null; to: string | null; zone: string; live: boolean },
  interested: Set<string>
): SequenceFigures[] {
  const inside = (on: string) => {
    const t = new Date(on);
    if (!Number.isFinite(t.getTime())) return false;
    const day = dayIn(t, zone);
    return (!from || day >= from) && (!to || day <= to);
  };
  return (D?.list ?? []).map(s => {
    const runs = Object.entries(own(D?.runs, s.id) ?? {}).flatMap(([k, r]) => (safeKey(k) && isRun(r) ? [r] : [])),
      enrolled = s.state === "draft" ? [] : (own(D?.enrolled, s.id) ?? []).map(String);
    const waiting = new Map<number, number>();
    for (const person of enrolled) {
      const run = runOf(D, s.id, person),
        i = run?.stopped ? null : nextOf(s, run, live);
      if (i !== null) waiting.set(i, (waiting.get(i) ?? 0) + 1);
    }
    return {
      id: s.id,
      name: s.name,
      steps: s.steps.map((step, i) => {
        const here = runs.flatMap(r => {
          const x = r.steps?.[i];
          return x && inside(x.on) ? [{ r, x }] : [];
        });
        const reached = here.filter(({ x }) => x.dry === false && !x.failed && !x.skipped),
          replied = here.filter(
            ({ r, x }) => answered(r) && sentBack(x) && !s.steps.some((_, k) => k > i && sentBack(r.steps?.[k]))
          );
        return {
          i,
          ch: step.ch,
          sent: reached.filter(({ x }) => !x.already).length,
          practised: here.filter(({ x }) => x.dry === true && !x.failed).length,
          accepted: step.ch === "inv" ? reached.filter(({ r }) => r.accepted === true).length : 0,
          replied: replied.length,
          interested: replied.filter(({ r }) =>
            Object.values(r.steps ?? {}).some(x => interested.has(handleOfValue(x.to) ?? ""))
          ).length,
          booked: null,
          failed: here.filter(({ x }) => !!x.failed).length,
          waiting: waiting.get(i) ?? 0
        };
      })
    };
  });
}
