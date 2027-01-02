/* The conversations of the demo and the job that sends the sequences: a few seconds after a sequence starts its first messages have left,
   and one or two people write back. The page's own copy of what changed is changed with it, as it reads its documents once. */
import { did } from "./done.ts";
import { byId } from "./pool.ts";
import { content, docs, type Json, put, stamp } from "./state.ts";
import { PERSON } from "./team.ts";
import { answerOf, fill, thanks } from "./write.ts";

type Message = { id: string; direction: "in" | "out"; text: string; at: string };
type Talk = { id: string; person: string; product: "linkedin" | "outlook"; messages: Message[]; meaning?: string };
const KEY = "@demo/talks";
const all = (): Talk[] => content(KEY) ?? [];
const keep = (list: Talk[]) => void put(KEY, { d: JSON.parse(JSON.stringify(list)) });
export const ACCOUNT = "demo-network";

function write(person: string, direction: "in" | "out", text: string, product: Talk["product"] = "linkedin") {
  const list = all();
  let t = list.find(x => x.person === person && x.product === product) ?? list.find(x => x.person === person);
  if (!t) {
    t = { id: `talk-${person}`, person, product, messages: [] };
    list.push(t);
  }
  if (direction === "in") t.meaning = /not looking/.test(text) ? "later" : "interested";
  t.messages.push({ id: `m-${list.length}-${t.messages.length}`, direction, text, at: stamp() });
  keep(list);
  return t;
}
/** the page reads its Inbox again when it is looked at again: this is that moment */
const look = () => document.dispatchEvent(new Event("visibilitychange"));

const messageOf = (t: Talk, m: Message) => ({
  ...m,
  threadId: t.id,
  sendMode: m.direction === "out" ? "live" : null,
  channel: t.product,
  connectionId: ACCOUNT,
  author: m.direction === "out" ? { memberId: PERSON.memberId, name: PERSON.name } : null,
  mine: true,
  sample: false,
  undelivered: null
});
function itemOf(t: Talk) {
  const last = t.messages[t.messages.length - 1],
    p = byId(t.person)?.person;
  return {
    kind: "thread",
    threadId: t.id,
    person: {
      id: t.person,
      firstName: p?.firstName ?? "",
      lastName: p?.lastName ?? "",
      name: p?.name ?? "",
      headline: p?.headline ?? "",
      city: p?.place?.locality ?? "",
      sample: false
    },
    channel: t.product,
    source: "reply",
    status: "open",
    owner: { memberId: PERSON.memberId, name: PERSON.name },
    ownedByMe: true,
    ownerLeft: false,
    accountLeft: false,
    connectionId: ACCOUNT,
    product: t.product,
    lastMessage: last ? messageOf(t, last) : null,
    meaning: last?.direction === "in" ? (t.meaning ?? null) : null,
    waiting: last?.direction === "in",
    contact: { unanswered: 0, silenceWarning: false },
    noteCount: 0,
    sample: false
  };
}
/** GET /api/screens/inbox */
export function inbox(thread: string | null) {
  const shown = all().filter(t => t.messages.some(m => m.direction === "in")),
    open = thread ? all().find(t => t.id === thread) : undefined,
    items = shown.map(itemOf);
  return {
    me: { memberId: PERSON.memberId, name: PERSON.name, role: "partner" },
    limits: { silenceCount: 3 },
    counts: { waiting: items.filter(i => i.waiting).length, all: items.length },
    sourceCounts: [{ source: "reply", count: items.length }],
    items,
    accounts: [{ connectionId: ACCOUNT, product: "linkedin", state: "connected", lastSyncAt: stamp(), sample: false }],
    openThread: open ? { ...itemOf(open), messages: open.messages.map(m => messageOf(open, m)) } : null,
    openApplication: null
  };
}
let turn = 0;
/** POST /api/actions/reply-message: it goes, and the person writes once more */
export function reply({ threadId, text }: { threadId: string; text: string }) {
  const t = all().find(x => x.id === threadId);
  if (!t) return null;
  did("answer");
  write(t.person, "out", text, t.product);
  if (t.messages.filter(m => m.direction === "in").length < 2)
    setTimeout(() => {
      write(t.person, "in", thanks(turn++), t.product);
      look();
    }, 7000);
  return {
    ok: true,
    changes: [{ record: "message", id: `sent-${Date.now()}`, field: "sendMode", before: null, after: "live" }]
  };
}

/* ---- the sequences ---- */
type Step = { ch: string; b: string; subj?: string };
type Run = { steps?: { [step: string]: Json }; stopped?: string };
type Doc = {
  list: { id: string; name: string; state: string; need: number | null; steps: Step[] }[];
  enrolled: { [seq: string]: string[] };
  runs: { [seq: string]: { [person: string]: Run } };
};
/** changes the sequences where the server and the page each hold them, so neither finds the other's copy older */
async function change(how: (d: Doc) => void) {
  const held = docs.get("x.sequences"),
    d: Doc | null = content("x.sequences");
  if (!held || !d) return;
  how(d);
  docs.set("x.sequences", { ...held, value: JSON.parse(JSON.stringify({ v: 1, d })) });
  const [{ AppStore }, { APP }] = await Promise.all([import("../ui/store.ts"), import("../_kit/app.ts")]),
    mine: Doc = AppStore.get("x.sequences", () => ({ list: [], enrolled: {}, runs: {} }), 1);
  if (mine?.runs) how(mine);
  const typing = document.activeElement?.matches("input, textarea, [contenteditable=true]");
  if (!typing && !document.querySelector("dialog[open]")) APP.redraw();
}
const busy = new Set<string>();
/** after each save of the sequences: who has a first step to get, in a sequence that runs, gets it */
export function sendDue() {
  const d: Doc | null = content("x.sequences");
  for (const s of d?.list ?? []) {
    const due = (d?.enrolled?.[s.id] ?? []).filter(p => !d?.runs?.[s.id]?.[p]?.steps?.[0] && !busy.has(`${s.id}|${p}`));
    if (s.state !== "active" || !due.length || !s.steps?.[0]) continue;
    for (const p of due) busy.add(`${s.id}|${p}`);
    setTimeout(() => send(s.id, due), 2600);
  }
}
async function send(id: string, people: string[]) {
  const d: Doc | null = content("x.sequences"),
    s = d?.list.find(x => x.id === id);
  for (const p of people) busy.delete(`${id}|${p}`);
  if (s?.state !== "active") return;
  did("sequence");
  const needs: { need: string; client: string }[] = content("x.needs") ?? [],
    need = s.need == null ? undefined : needs[s.need],
    step = s.steps[0],
    now = new Date();
  for (const pid of people) {
    const p = byId(pid)?.person,
      text = fill(step.b, {
        first: p?.firstName ?? "",
        title: need?.need ?? "",
        company: p?.company ?? "",
        role: p?.title ?? "",
        city: p?.place?.locality ?? "",
        client: need?.client ?? "",
        me: "Aline"
      });
    write(pid, "out", text, step.ch === "out" ? "outlook" : "linkedin");
  }
  await change(x => {
    x.runs[id] ??= {};
    for (const p of people) {
      x.runs[id][p] ??= {};
      const r = x.runs[id][p];
      r.steps = {
        ...r.steps,
        0: { ch: step.ch, at: now.toTimeString().slice(0, 5), on: now.toISOString(), by: "timer", dry: false }
      };
    }
  });
  /* one in three writes back, two at most at a time */
  const back = people.filter((_, i) => i % 3 === 0).slice(0, 2);
  for (const [i, pid] of back.entries())
    setTimeout(
      async () => {
        write(pid, "in", answerOf(byId(pid)?.person ?? {}, turn++), step.ch === "out" ? "outlook" : "linkedin");
        await change(x => {
          x.runs[id] ??= {};
          x.runs[id][pid] = { ...x.runs[id][pid], stopped: "replied" };
        });
        look();
        dispatchEvent(new CustomEvent("demo:reply", { detail: byId(pid)?.person.name ?? "" }));
      },
      4200 + i * 4600
    );
}
/** GET /api/v3/sequences/figures, counted from the runs */
export function figures(from: string | null) {
  const d: Doc | null = content("x.sequences");
  return {
    zone: "Europe/Brussels",
    from,
    to: null,
    sequences: (d?.list ?? []).map(s => {
      const runs = Object.values(d?.runs?.[s.id] ?? {});
      return {
        id: s.id,
        name: s.name,
        steps: s.steps.map((x, i) => {
          const sent = runs.filter(r => r.steps?.[i]).length,
            replied = runs.filter(r => r.stopped === "replied" && r.steps?.[i] && !r.steps?.[i + 1]).length;
          return {
            i,
            ch: x.ch,
            sent,
            practised: 0,
            accepted: x.ch === "inv" ? Math.round(sent * 0.7) : 0,
            replied,
            interested: Math.ceil(replied / 2),
            booked: null,
            failed: 0,
            waiting: 0
          };
        })
      };
    })
  };
}
/** GET /api/v3/sequences/queue: the next step of who has not answered, on its day */
export function queue() {
  const d: Doc | null = content("x.sequences"),
    day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const items = (d?.list ?? [])
    .filter(s => s.state === "active")
    .flatMap(s =>
      Object.entries(d?.runs?.[s.id] ?? {}).flatMap(([person, r]) => {
        const step = Object.keys(r.steps ?? {}).length,
          x = s.steps[step],
          p = byId(person)?.person;
        if (r.stopped || !x || !p) return [];
        return {
          seq: s.id,
          sequence: s.name,
          person,
          name: p.name,
          step,
          ch: x.ch,
          day: day(2 + step * 2),
          subject: "",
          text: fill(x.b, {
            first: p.firstName ?? "",
            company: p.company ?? "",
            role: p.title ?? "",
            title: s.name,
            me: "Aline"
          }),
          why: null,
          checked: null,
          moved: null
        };
      })
    );
  return {
    zone: "Europe/Brussels",
    today: day(0),
    days: 14,
    live: true,
    byService: false,
    limits: { inv: 20, msg: 40, inm: 25, mail: 60 },
    items,
    later: 0
  };
}
