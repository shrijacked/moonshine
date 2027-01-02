/* The Sequences screen without its drawing: a sequence is a set of timed contact steps (network invitation, network message,
   paid message, e-mail), and this file holds the list, what is open, each rule and what each control does. sequences/sequences.tsx
   draws it. In sample mode the first sequence runs on the need of the data with its ten people; the others are invented, and so
   are the ready sequences (sequences/ready.ts). The overview's figures are x.sequences' own (sequence-figures.ts). */

import { keptUpTo } from "../../../src/contracts/sequence-places.ts";
import type { App, Member, Need, Person, Position } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { draftOf, noAi } from "./ai-draft.ts";
import { asPerson, forEveryone, triedOn } from "./sequences/ai-text.ts";
import { O01X } from "./data.ts";
import { type Wrote, wroteTo } from "./last-contact.ts";
import { notReady } from "./not-connected.ts";
import { keepInAddress, namedIn } from "./page-address.ts";
import { O01REASON } from "./reason.ts";
import { O01CONN } from "./screen-connections.ts";
import { O01NEEDPPL } from "./screen-need.ts";
import { O01TEAM } from "./screen-team.ts";
import { answered, nextStep, sentSteps } from "./sequence-figures.ts";
import { campaignRules } from "./sequences/campaign.ts";
import { added, draftSaid, joinable, joinedSaid, joinInto, offeredOf, startedSaid } from "./sequences/joining.ts";
import { ownerIn } from "./sequences/owner.ts";
import { whyKept } from "./sequences/places.ts";
import type { Step } from "./sequences/ready.ts";
import { readySequences } from "./sequences/ready.ts";
import { filtersOf, recordsOf, settleStep, toSettle } from "./sequences/records.ts";
import { accountOf, dayAt, figuresOfSteps, fill, gist, initials, linesOf, sector, stopped } from "./sequences/said.ts";
import { firstDoc, holdPeople, sampleOf } from "./sequences/sample.ts";
import { sendingTimes } from "./sequences/times.ts";
import type { Run, Runs, Seq, SeqDoc, Where } from "./sequences/types.ts";
import { FRESH } from "./sequences/types.ts";
import { shared } from "./shared.ts";
import { AppStore } from "./store.ts";
import { APPSENDING, APPSERVICE, APPWORDS } from "./words.ts";

/** what the other screens read */
export type SeqApi = {
  all(): { id: string; name: string; need: number | null; state: string; steps: number; people: number }[];
  /** the sequences these people can still join: not archived, for a need that is open, not holding all of them; the running ones first */
  open(personIds: (string | number)[]): { id: string; name: string; steps: string; state: string }[];
  /** the saved document as the screen reads it, for figures that count what went and what is planned */
  kept(): Pick<SeqDoc, "list" | "enrolled" | "runs"> | null;
  /** puts people into a sequence, and says what happens to them next */
  join(sequenceId: string, personIds: (string | number)[]): string;
  /** the first message of a sequence as this person gets it, with the account it goes from */
  first(sequenceId: string, p: Person): { text: string; from: string } | null;
  of(personId: string | number): { id: string; name: string; state: string }[];
  /** what happened to a person in every sequence, a deleted one too */
  runs(personId: string | number): Run[];
  /** the messages that went for real to a person for a need, the first one first */
  wrote(personId: string | number): Wrote[];
};

export let O01SEQ: SeqApi;
export let O01SEQSAMPLE: (id: string) => { state: string; holds(people: number, steps: string): boolean } | null;
/** the screen's state, rules and controls, for sequences/*.tsx */
export let SEQ: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  SEQ = model();
}

function model() {
  const {
    channels: CH,
    variables: VARS,
    texts,
    sampleTexts,
    ready: READY
  } = readySequences(APPSERVICE, APPSENDING.start);
  const REPLIED = APPWORDS.KEY.replied;
  const VIEW = "o01-sequences";
  const data = (K: App) => {
    if (!shared.O01) throw new Error("the needs document is not built yet");
    return shared.O01(K);
  };

  const { campaigns, kinds, locked, FIRST, LOCKED, fit, offers } = campaignRules(APPSERVICE, CH),
    times = sendingTimes(APPSENDING, APPSERVICE, () => new Date()),
    { dueDay, goesAt, clock, goesFirst, dryRuns, dryNote, goesFrom, firstStep, rule, hours } = times,
    { waitsFor, planOf, stateOf, sentAt, doneLine, runLine, planned, guide, fitNote } = linesOf(
      campaigns,
      times,
      () => Q.D.runs,
      id => Q.D.enrolled[id] ?? doc()?.enrolled[id] ?? [],
      s => needOf(APP, s)?.state
    );

  /* ---------- the sample's own sequences ---------- */
  const readyOf = (id: string | null | undefined) => {
    const r = READY.find(x => x.id === id);
    if (!r) throw new Error(`No ready sequence ${id}`);
    return r;
  };
  /** steps with their texts in place of the texts' keys */
  const withTexts = (steps: Step[], from = texts) =>
    steps.map(x => ({ ...x, b: from[x.b] ?? x.b, subj: x.subj ? (from[x.subj] ?? x.subj) : "" }));
  const SAMPLE = sampleOf(readyOf, steps => withTexts(steps, sampleTexts), APPSERVICE.email);
  O01SEQSAMPLE = SAMPLE.untouched;
  /* real mode: no invented sequence, the list starts empty */
  const sample = (K: App) => (data(K).real ? [] : SAMPLE.list(data(K).needs));

  /* ---------- the saved document "x.sequences" (store.ts) ----------
     { list, enrolled: { <sequence id>: [person ids] }, runs, tests }; runs[<sequence id>][<person id>] = { steps: { <step index>:
     { ch, at, on, dry } }, stopped, held }: each step the sequences job (server/app/schedule/sequences.ts) sent, dry: false only for
     a real send; held, why it waits. A sequence keeps its need's uid (needId) and its owner, the user id of the person who last
     changed what it sends (owner), set by the server when it is saved (routes/v3/state.ts keepSequences), never by this page: its
     steps go from the owner's own accounts. A save never takes away the job's records. */
  const KEY = "x.sequences";
  const pid = (K: App, p: Person) => (p.id != null ? String(p.id) : `i${K.idx(p)}`);
  let DOC: SeqDoc | null = null;
  function doc(K: App = APP) {
    if (DOC) return DOC;
    if (!K?.P || !shared.O01 || !AppStore) return null;
    const everyone = K.P.map(p => ({ id: pid(K, p), stage: K.stage(p) }));
    DOC = AppStore.get(KEY, () => firstDoc(sample(K), everyone, REPLIED, SAMPLE.story), 1);
    if (!Array.isArray(DOC.list)) DOC.list = sample(K);
    /* a sample written before its steps held their texts names each text by its key */
    for (const s of DOC.list) s.steps = withTexts(s.steps || [], sampleTexts);
    /* a sample saved with a figure and no list gets its people; the real sequences are never filled */
    holdPeople(DOC, data(K).real ? null : everyone, REPLIED, SAMPLE.story);
    return DOC;
  }
  /* the states "draft" and "add" of the drawings work on a copy, so opening them never adds a draft to the database */
  /** `s`: what it sends changed, so it sends as this person from now on; the server writes the same */
  const save = (s?: Seq) => {
    if (s) s.owner = AppStore.me()?.userId;
    if (!Q.copy) AppStore.save(KEY);
  };
  /** in real mode the sample's sequences a store kept are hidden by a view (data.ts hideSequences); nothing is written. The view keeps a
   *  hole for each hidden one: spread, the list holds only what shows, so its length and its places are right */
  const shownOf = (list: Seq[]): Seq[] => {
    const X = O01X || (shared.O01 && APP ? data(APP) : null);
    return [...(X?.hideSequences?.(list) ?? list)];
  };
  O01SEQ = {
    kept: () => doc(),
    all() {
      const D = doc();
      return D
        ? shownOf(D.list).map(s => ({
            id: s.id,
            name: s.name,
            need: s.need,
            state: s.state,
            steps: s.steps.length,
            people: D.enrolled[s.id]?.length || s.people || 0
          }))
        : [];
    },
    open(personIds) {
      const D = doc();
      return joinable(D ? shownOf(D.list) : [], D?.enrolled ?? {}, personIds, s => !!needClosed(APP, s)).map(s => ({
        id: s.id,
        name: s.name,
        state: stateOf(s, D?.runs).st,
        steps: `${s.steps.length} ${s.steps.length === 1 ? "step" : "steps"} over ${dayAt(s)} days`
      }));
    },
    first(sequenceId, p) {
      const s = doc()?.list.find(x => x.id === sequenceId),
        x = s?.steps[0];
      return s && x ? { text: fill(x.b, valuesFor(APP, s, p)), from: account(CH[x.ch].from).name } : null;
    },
    join(sequenceId, personIds) {
      const D = doc(),
        s = D && shownOf(D.list).find(x => x.id === sequenceId);
      if (!D || !s) return "This sequence is no longer there: nobody was added";
      const { n, out } = joinInto(D.enrolled, s, personIds, APP.P, p => keptOf(APP, s, p));
      if (n) {
        AppStore.save(KEY);
        if (Q.K && document.body.dataset.cur === VIEW) Q.K.redraw();
      }
      return joinedSaid(n, s, firstStep(s), out);
    },
    of: personId =>
      shownOf(doc()?.list ?? [])
        .filter(s => doc()?.enrolled[s.id]?.includes(String(personId)))
        .map(s => ({ id: s.id, name: s.name, state: s.state })),
    runs: id => Object.values(doc()?.runs || {}).flatMap(r => r?.[String(id)] || []),
    wrote: id => (data(APP).real ? wroteTo(shownOf(doc()?.list ?? []), doc()?.runs ?? {}, String(id)) : [])
  };

  /* ---------- state of the screen ---------- */
  type State = typeof FRESH & {
    D: SeqDoc;
    /** what the list shows; null until the screen first draws */
    seqs: Seq[] | null;
    /** the page works on a copy that is never saved */
    copy: boolean;
    scope: string;
    /** the state of the address drawn last */
    last: string;
    /** the step drawn in the editor: it may have another place once a colleague's change came in */
    drawn: Step | null;
    /** the people ticked in Add people */
    add: Set<number>;
    /** the editor opens with the caret in the text */
    focus: boolean;
    /** the reasons are being asked: their window needs the page */
    asking: boolean;
    /** what the last test of the preview said */
    ai: { step: Step; busy?: boolean; note?: string; none?: boolean; changed?: string[] } | null;
    K: App | null;
  };
  const Q: State = {
    ...FRESH,
    D: { list: [], enrolled: {}, runs: {}, tests: [] },
    seqs: null,
    copy: false,
    scope: "team",
    last: "",
    drawn: null,
    add: new Set(),
    focus: false,
    asking: false,
    ai: null,
    K: null
  };
  const list = () => Q.seqs ?? [],
    seq = () => list().find(s => s.id === Q.sel),
    /** the sequence whose page is open; one beside the list is not */
    whole = () => (Q.mode === "list" ? undefined : seq());
  /** the open sequence, for a control that has no meaning without one */
  const openSeq = () => {
    const s = seq();
    if (!s) throw new Error("No sequence is open");
    return s;
  };
  const openStep = () => openSeq().steps[Q.step];
  const placeWhy = (s: Seq, i: number) => whyKept(Q.D.runs[s.id], i);
  const set = (K: App, to: Partial<State>) => {
    Object.assign(Q, to);
    if (Q.last !== "new" || (to.over ?? "new") === "new") return K.redraw();
    /* the window the address asked for has closed: a reload opens the list, and the next "New sequence" the window again */
    Q.last = "loaded";
    K.setState("loaded");
    K.go(VIEW);
  };
  /** whether a colleague removed the step open in the editor; a step they only moved keeps being the open one */
  const gone = (K: App) => {
    const s = seq();
    if (!s || !Q.drawn || Q.mode !== "open" || Q.tab !== "path") return false;
    const i = s.steps.indexOf(Q.drawn);
    if (i > -1) {
      Q.step = i;
      return false;
    }
    K.toast("A colleague removed this step");
    Q.drawn = null;
    set(K, { over: "" });
    return true;
  };
  /** a change of the open step: not made when a colleague removed it, or when the sequence keeps its steps */
  const change = (K: App, does: (x: Step, s: Seq) => void, redraw = true) => {
    if (gone(K)) return;
    const s = openSeq();
    if (locked(s)) return void K.toast(LOCKED);
    does(s.steps[Q.step], s);
    save(s);
    if (redraw) K.redraw();
  };

  /* ---------- who and what for ---------- */
  const me = (K: App): Member => {
    const B = K.T?.members || [],
      kit = B.find(b => b.me),
      t = O01TEAM?.me?.();
    if (t?.n) return { ...(B[t.idx] || kit || {}), n: t.n, i: initials(t.n), me: true };
    return kit || { n: "You", i: "Y", me: true };
  };
  const member = (K: App, i: number) => {
    const b = K.T?.members[i % (K.T.members.length || 1)];
    return b?.me ? me(K) : b;
  };
  const sender = (K: App, s: Seq) => ownerIn(s, me(K), AppStore.me()?.userId, O01TEAM.ofUser);
  const owners = (K: App, s: Seq) => (data(K).real ? [sender(K, s)] : s.own.map(i => member(K, i)).filter(Boolean));
  const ownerOf = (K: App, s: Seq, p: Person) => owners(K, s)[K.idx(p) % s.own.length] ?? sender(K, s);
  const needOf = (K: App, s: Pick<Seq, "need">) => (s.need == null ? null : data(K).needs[s.need]);
  /** a sequence whose need is closed stays in the list with the Needs page's own words; it leaves the figures of the running
   *  sequences, and nothing on it adds people or starts it again */
  const needClosed = (K: App, s: Seq) => {
    const n = needOf(K, s);
    return n ? data(K).needClosed(n) : null;
  };
  const pos = (p: Person): Partial<Position> => p.positions?.[0] || {};
  /** the people of a sequence who answered it, with a no too (the sequences job and the campaign's moves write it); a sample sequence keeps its own figure */
  const replied = (s: Seq, runs: Runs = Q.D.runs) =>
    ran(s, runs) ? Object.values(runs[s.id] || {}).filter(answered).length : s.replied || 0;
  /** SAMPLE: a sequence of the sample holds figures and no record of its steps */
  const ran = (s: Seq, runs: Runs = Q.D.runs) => s.real && (!!runs[s.id] || data(APP).real);
  const valuesFor = (K: App, s: Seq, p?: Person): { [variable: string]: string } => {
    const n = needOf(K, s);
    return {
      first: p ? K.first(p) : "",
      company: p ? (pos(p).company || "").trim() : "",
      role: p ? (pos(p).title || p.current || "").trim() : "",
      title: n ? n.need : "consultant",
      sector: sector(n, data(K).real),
      me: sender(K, s).n.split(" ")[0]
    };
  };
  const people = (K: App, s: Seq) => {
    const by = new Map(K.P.map(p => [pid(K, p), p]));
    return (Q.D.enrolled[s.id] || [])
      .flatMap(id => by.get(String(id)) ?? [])
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  };
  const byScore = (K: App) => K.P.toSorted((a, b) => (b.score ?? 0) - (a.score ?? 0));
  /** the people a message is previewed for: those in the sequence, everyone while it has none */
  const readers = (K: App, s: Seq) => {
    const P = people(K, s);
    return P.length ? P : byScore(K);
  };

  /* ---------- the accounts, as the Connections screen reads them ---------- */
  const account = (from: string) => accountOf(from, APPSERVICE, O01CONN?.accounts?.() ?? []);
  /** asks the servers for the accounts once, never with nostore=1; the screen draws again on each answer */
  let asked = false;
  const readAccounts = () => {
    if (asked || !O01CONN?.refresh || !AppStore || AppStore.off) return;
    asked = true;
    Promise.resolve(O01CONN.refresh()).catch(e => console.info(`[app sequences] connections: ${e}`));
  };
  window.addEventListener("o01conn", () => {
    if (Q.K && document.body.dataset.cur === VIEW) Q.K.redraw();
  });

  /* ---------- how things stand, in words ---------- */
  const runOf = (K: App, s: Seq, p: Person): Run | undefined => Q.D.runs[s.id]?.[pid(K, p)];
  /** where a person stands in a sequence, from their own run */
  function where(K: App, s: Seq, p: Person): Where {
    const R = runOf(K, s, p),
      plan0 = nextStep(planOf(s), R, APPSENDING.zone, new Date(), dueDay(s)),
      next = plan0 ? goesAt(plan0.day, s) : "",
      done = toSettle(R)?.i ?? Object.keys(R?.steps ?? {}).length,
      w: Where =
        R && done
          ? doneLine(R, s, done)
          : { at: 0, done: 0, st: "First step to go", tone: "mute", ic: "clock", next: "" },
      l = runLine(R);
    return { ...w, ...l, next: l ? "" : next || (w.next === "When accepted" ? w.next : ""), day: plan0?.day };
  }
  const FILTERS = filtersOf(dueDay);
  const figures = (s: Seq) => figuresOfSteps(s, Q.D.runs[s.id] ?? {});
  const records = (K: App, s: Seq) => recordsOf(Q.D.runs[s.id] ?? {}, new Map(K.P.map(p => [pid(K, p), p])));
  /* ---------- Write with AI: POST ai/write-message; the step changes only on a real answer (ai-draft.ts) ---------- */
  type UiDoc = { lang: { [key: string]: string } };
  let UI: UiDoc | null = null;
  const ui = () => {
    UI ??= AppStore.get("ui.sequences", { lang: {} }, 1);
    if (!UI.lang || typeof UI.lang !== "object") UI.lang = {};
    return UI;
  };
  const LANGS: { [lang: string]: string } = { en: "English", fr: "French", nl: "Dutch" };
  /** the language of a step's next draft: the sequence's own until another is picked */
  const draftLang = (s: Seq, i: number) => {
    const v = ui().lang[`${s.id}:${i}`];
    return v in LANGS ? v : String(s.lang || "EN").toLowerCase();
  };
  async function write(K: App) {
    const s = openSeq(),
      i = Q.step,
      x = s.steps[i],
      p = readers(K, s).at(0),
      n = needOf(K, s),
      v = valuesFor(K, s, p),
      c = CH[x.ch];
    if (noAi()) return set(K, { ai: { step: x, none: true } });
    set(K, { ai: { step: x, busy: true } });
    const body: import("../../../src/screen-types.ts").WriteMessageBody = {
      ...asPerson(n ? n.client : ""),
      step: { channel: c.l, intent: i ? `follow-up, step ${i + 1}` : "first contact" },
      tone: "short, warm, professional",
      language: draftLang(s, i)
    };
    const r = draftOf(await AppStore.ai("write-message", body).catch((e: unknown) => e));
    if ("none" in r)
      Q.ai = { step: x, note: r.none === "unread" ? "AI not reached. Try again." : "", none: r.none === "no-ai" };
    else {
      const tried = triedOn(p, v, p ? K.city(p) : ""),
        b = forEveryone(r.text, tried),
        subj = forEveryone((c.subj && r.subject) || "", tried);
      Object.assign(x, { b: b.text.slice(0, c.max || 5000), ok: false, ai: true }, subj.text && { subj: subj.text });
      Q.ai = { step: x, changed: [...new Set([...b.changed, ...subj.changed])] };
      save(openSeq());
      K.toast(`Written by AI. Check it${dryRuns() ? ": every send stays a dry run" : ""}`);
    }
    if (document.body.dataset.cur === VIEW) K.redraw();
  }
  document.addEventListener("app:connected", e => {
    if (Q.ai?.none && "detail" in e && e.detail === "ai-steps") Q.ai = null;
  });

  /* ---------- a new sequence ---------- */
  /** the open needs a sequence can be for; a need that closed since is no longer the pick */
  const openNeeds = (K: App) => {
    const ns = data(K)
      .openNeeds()
      .map(o => o.n);
    if (Q.needFor !== -1 && !ns.some(n => n.i === Q.needFor)) Q.needFor = ns.length ? ns[0].i : -1;
    return ns;
  };
  /** creates a draft from the pick of New sequence */
  function make(K: App): Seq {
    const n = Q.needFor >= 0 ? data(K).needs[Q.needFor] : null;
    let steps: Step[], name: string, ready: string;
    if (Q.way === "blank") {
      steps = [{ ch: Q.channel, d: 0, b: "Hello {first}, ", subj: "" }];
      name = Q.name.trim() || (n ? `${n.need}, new sequence` : "New sequence");
      ready = "blank";
    } else if (Q.way === "copy") {
      const c = list().find(s => s.id === Q.pick);
      if (!c) throw new Error(`No sequence ${Q.pick} to copy`);
      steps = c.steps.map(x => ({ ...x, ok: false }));
      name = `${c.name} (copy)`;
      ready = c.name;
    } else {
      const r = readyOf(Q.pick);
      steps = withTexts(r.steps);
      name = `${n ? n.need : "Pool"}, ${r.name.toLowerCase()}`;
      ready = r.name;
    }
    const fitted: string[] = [];
    const s: Seq = {
      id: `d${Date.now() % 1e6}`,
      name,
      need: n ? n.i : null,
      needId: n?.uid || null,
      steps: fit(steps, fitted),
      own: [0],
      state: "draft",
      people: 0,
      sent: 0,
      replied: 0,
      fresh: true,
      ready,
      lang: Q.lang,
      real: false,
      rules: [true, true, true, false],
      ...(fitted.length ? { fitted } : {})
    };
    Q.D.list.unshift(s); /* the stored list: what shows may be a view of it */
    Q.seqs = shownOf(Q.D.list);
    return s;
  }
  /** opens New sequence; `pick` is what the empty screen offers: a ready one, or "blank" */
  const startNew = (K: App, pick = "r1") =>
    set(K, { over: "new", ...(pick === "blank" ? { way: "blank", pick: "" } : { way: "ready", pick }) });

  /* ---------- the state of the address ---------- */
  const contacted = (K: App, p: Person) => K.stage(p) === REPLIED || K.stage(p) === "Interview";
  const offered = (K: App, s: Seq) => {
    const n = needOf(K, s),
      of = new Set(n ? O01NEEDPPL.of(n).people : []);
    const at = (x: Need, p: Person) => (O01NEEDPPL.out(x, p) ? -1 : of.has(p) ? O01NEEDPPL.step(x, p) : undefined);
    return offeredOf(K.P, n, at, p => !Q.D.enrolled[s.id]?.includes(String(p.id)) && data(K).canContact(p));
  };
  /** the client that keeps a person out of this sequence, else "": the rules page's own reading (screen-team.ts keptOut) */
  const keptOf = (K: App, s: Seq, p: Person) => O01TEAM.keptOut(K, K.idx(p), needOf(K, s) ?? undefined) ?? "";
  /** ticked at first: only those already selected for the need of the sequence, never the whole pool */
  const tickSelected = (K: App, s: Seq) =>
    new Set(
      offered(K, s).flatMap(({ p, step }) => (step === 1 && !contacted(K, p) && !keptOf(K, s, p) ? [K.idx(p)] : []))
    );
  function reset(K: App, st: string) {
    const D0 = doc(K);
    if (!D0) throw new Error("The sequences document is not loaded");
    Q.copy = st === "draft" || st === "add";
    const D: SeqDoc = Q.copy ? structuredClone(D0) : D0;
    Object.assign(Q, FRESH, { D, seqs: shownOf(D.list), ai: null, add: new Set(), drawn: null });
    /* an address that names a state opens the sample's first sequence when it shows, else the first that shows: never a hidden one */
    const first = (list().find(s => s.id === "s1") || list()[0])?.id ?? "";
    if (st === "queue") Q.view = "queue";
    if (["open", "step", "preview", "people"].includes(st) && first)
      Object.assign(Q, {
        sel: first,
        mode: "open",
        tab: st === "people" ? "people" : "path",
        show: st === "preview",
        step: st === "open" ? 0 : 1
      });
    if (st === "new") Q.over = "new";
    if (Q.copy) {
      const s = make(K);
      Object.assign(Q, { sel: s.id, mode: "open", tab: "path", over: st === "add" ? "add" : "" });
      if (st === "add") {
        for (const x of s.steps) x.ok = true;
        Q.add = tickSelected(K, s);
      }
    }
  }
  const linked = namedIn("seq");
  /** what the screen shows now: called by each draw, before it reads anything else */
  function open(K: App, st: string) {
    Q.K = K;
    if (st !== Q.last || !Q.seqs) {
      Q.last = st;
      reset(K, st);
    }
    const asked = linked(K);
    if (asked && asked !== whole()?.id && list().some(s => s.id === asked))
      Object.assign(Q, { ...FRESH, sel: asked, mode: "open" });
    keepInAddress("seq", whole()?.id ?? null);
    /* the people of a sequence are those in it now, a colleague's additions included; the sample's others keep their own figure */
    /* a number is the length of the list one can open */
    for (const s of Q.D.list) if (Q.D.enrolled[s.id]) s.people = people(K, s).length;
    const s = seq();
    if (s) {
      Q.step = Math.min(Q.step, s.steps.length - 1);
      Q.drawn = s.steps[Q.step];
    }
    return s;
  }

  /* ---------- what a control does ---------- */
  const toList = (K: App) => set(K, { mode: "list", sel: "", person: -1 });
  /** the page of one sequence, on the path */
  const openOne = (K: App, id: string, step = 0) =>
    set(K, { sel: id, mode: "open", tab: "path", step, person: -1, over: "", show: false });
  /** running and paused, as the switch of a line turns them; a draft and an archived one do not move. `back`: the "Undo" of that
   *  switch, with the owner as it was; the server takes it as an undo (keepSequences) */
  const turn = (K: App, id: string, to: "active" | "paused", back?: Pick<Seq, "owner">) => {
    const s = list().find(x => x.id === id);
    if (!s || s.state === to || (s.state !== "active" && s.state !== "paused")) return false;
    if (to === "active" && (notReady("messaging") || needClosed(K, s))) return false;
    Object.assign(s, { state: to, undo: !!back }, back && { owner: back.owner });
    save(to === "active" && !back ? s : undefined);
    return true;
  };
  const does = {
    startNew,
    toList,
    openOne,
    turn,
    /** the list of sequences or the queue of messages */
    pickView: (K: App, view: string) => set(K, { view, sel: "", mode: "list" }),
    selectStep: (K: App, step: number) => set(K, { step, mode: "open", tab: "path" }),
    /** the message as a person receives it, or as fields */
    pickShow: (K: App, show: boolean) => set(K, { show }),
    pickTab: (K: App, tab: string) => set(K, { tab, person: -1 }),
    pickFilter: (K: App, filter: string) => set(K, { filter }),
    rename(name: string) {
      const v = name.replace(/\s+/g, " ").trim();
      if (!v) return;
      openSeq().name = v.slice(0, 120);
      save();
    },
    duplicate(K: App) {
      const s = openSeq(),
        fitted: string[] = [],
        c: Seq = {
          ...structuredClone(s),
          id: `d${Date.now() % 1e6}`,
          name: `${s.name} (copy)`,
          state: "draft",
          people: 0,
          sent: 0,
          replied: 0,
          fresh: true,
          ready: s.name,
          real: false
        };
      c.steps = fit(c.steps, fitted).map(x => ({ ...x, ok: false }));
      delete c.fitted;
      if (fitted.length) c.fitted = fitted;
      if (campaigns()) c.rules = [...(c.rules || [true, true, true]).slice(0, 3), false];
      Q.D.list.unshift(c);
      save();
      K.toast("Duplicated as a draft. Check each step, then add people");
      set(K, { seqs: shownOf(Q.D.list), sel: c.id, mode: "open", tab: "path", step: 0 });
    },
    /** into the archive, or back to where it was */
    setArchived(s: Seq, on: boolean) {
      if (on === (s.state === "archived")) return;
      if (on) {
        s.prev = s.state === "active" ? "paused" : s.state;
        s.state = "archived";
      } else s.state = s.prev || "paused";
      save();
    },
    archive(K: App) {
      const s = openSeq(),
        on = s.state !== "archived";
      does.setArchived(s, on);
      if (on) Object.assign(Q, { mode: "list", sel: "", view: "list" });
      K.redraw();
      K.toast(on ? "Archived. Nothing goes out from it" : "Restored from the archive", () => {
        does.setArchived(s, !on);
        K.redraw();
      });
    },
    pause(K: App) {
      const s = openSeq();
      /* asked again here: a button drawn before the messaging was taken away starts nothing either */
      if (s.state === "paused" && notReady("messaging")) return;
      Object.assign(s, { state: s.state === "paused" ? "active" : "paused", undo: false });
      save(s.state === "active" ? s : undefined);
      K.toast(
        s.state === "paused"
          ? "Paused. Nothing goes out until you start it again"
          : `Running again${dryRuns() ? ", in dry run" : ""}`
      );
      K.redraw();
    },
    /** the Rules tab's Save: the sequence's own schedule (undefined: the team's hours) and its four rules */
    setSending(K: App, schedule: Seq["schedule"], rules: boolean[]) {
      const s = openSeq();
      Object.assign(s, { schedule, rules });
      save(s);
      K.redraw();
    },
    setLang(K: App, lang: string) {
      openSeq().lang = lang;
      save();
      K.redraw();
    },

    /* the steps */
    edit: (K: App, step: number) => set(K, { step, mode: "open", tab: "path", show: false }),
    preview(K: App, step: number) {
      if (!gone(K)) set(K, { step, mode: "open", tab: "path", show: true });
    },
    /** one layer back: what lies over the page, then the list */
    back: (K: App) => (Q.over ? set(K, { over: "" }) : toList(K)),
    check(K: App) {
      if (gone(K)) return;
      const s = openSeq(),
        x = openStep();
      x.ok = !x.ok;
      save();
      if (x.ok && s.fresh) {
        const n = s.steps.findIndex(y => !y.ok);
        if (n > -1) Q.step = n;
        K.toast(
          n > -1 ? `Step ${n + 1} of ${s.steps.length}: check it next` : "Every step is checked. Add people to start"
        );
      }
      K.redraw();
    },
    looksRight(K: App) {
      if (gone(K)) return;
      openStep().ok = true;
      save();
      K.redraw();
    },
    /** how long the job waits before step `i` */
    setWait(K: App, i: number, d: number) {
      const s = openSeq();
      if (gone(K)) return;
      if (locked(s)) return void K.toast(LOCKED);
      s.steps[i].d = Math.max(3, Math.min(28, d));
      save(s);
      K.redraw();
    },
    /** a step added before place `at`; a campaign keeps its first step first */
    insertStep(K: App, at: number) {
      const s = openSeq();
      if (gone(K)) return;
      if (locked(s)) return void K.toast(LOCKED);
      const i = campaigns() ? Math.max(1, at) : at;
      if (placeWhy(s, i)) return void K.toast(placeWhy(s, i));
      const was = structuredClone(s.steps);
      s.steps.splice(i, 0, { ch: "msg", d: i ? 7 : 0, b: "{first}, ", subj: "", ok: false });
      if (!i && s.steps[1]) s.steps[1].d = 3;
      save(s);
      set(K, { step: i, mode: "open", tab: "path", show: false });
      K.toast("Step added", () => {
        s.steps = was;
        save(s);
        set(K, { step: Math.min(i, was.length - 1) });
      });
    },
    /** a step carried to another place: the waits stay where they are, the steps change places */
    moveStep(K: App, from: number, to: number) {
      const s = openSeq();
      if (gone(K) || from === to) return;
      if (locked(s)) return void K.toast(LOCKED);
      const why = placeWhy(s, Math.min(from, to));
      if (why) return void K.toast(why);
      if (campaigns() && (from === 0 || to === 0)) return void K.toast(`Step 1 stays: ${FIRST}`);
      const was = structuredClone(s.steps),
        waits = s.steps.map(x => ({ d: x.d, cond: x.cond })),
        [x] = s.steps.splice(from, 1);
      s.steps.splice(to, 0, x);
      s.steps.forEach((step, i) => {
        step.d = waits[i].d;
        if (i && s.steps[i - 1].ch === "inv") step.cond = "Once the invitation is accepted";
        else delete step.cond;
      });
      save(s);
      set(K, { step: to });
      K.toast("Step moved", () => {
        s.steps = was;
        save(s);
        set(K, { step: from });
      });
    },
    setChannel: (K: App, ch: string) =>
      change(K, x => {
        x.ch = ch;
        if (campaigns() && ch === "inv") x.b = "";
        if (CH[ch].subj && !x.subj) x.subj = "{title}";
      }),
    setDays: (K: App, d: number) =>
      change(K, x => {
        x.d = Math.max(3, Math.min(28, d));
      }),
    setText: (K: App, b: string) =>
      change(K, x => {
        x.b = b;
        if (Q.ai?.none) Q.ai = null;
      }),
    setSubject: (K: App, subj: string) =>
      change(K, x => {
        x.subj = subj;
      }),
    removeStep(K: App) {
      if (openSeq().steps.length < 2) return;
      if (placeWhy(openSeq(), Q.step)) return void K.toast(placeWhy(openSeq(), Q.step));
      if (campaigns() && Q.step === 0) return void K.toast(`Step 1 stays: ${FIRST}`);
      change(K, (_, s) => {
        const was = structuredClone(s.steps),
          at = Q.step;
        s.steps.splice(at, 1);
        s.steps[0].d = 0;
        Q.step = Math.max(0, at - 1);
        K.toast("Step removed", () => {
          s.steps = was;
          save(s);
          set(K, { step: at });
        });
      });
    },
    setDraftLang(K: App, lang: string) {
      ui().lang[`${Q.sel}:${Q.step}`] = lang;
      if (!Q.copy) AppStore.save("ui.sequences");
      K.redraw();
    },
    write: (K: App) => (gone(K) ? undefined : locked(openSeq()) ? K.toast(LOCKED) : write(K)),
    /** the person before or after in the preview */
    reader(K: App, by: number) {
      const n = readers(K, openSeq()).length;
      set(K, { who: ((Q.who % n) + by + n) % n });
    },

    /* the people */
    closePerson: (K: App) => set(K, { person: -1 }),
    pickPerson: (K: App, i: number) => set(K, { person: Q.person === i ? -1 : i }),
    stop(K: App, p: Person) {
      ((Q.D.runs[Q.sel] ??= {})[pid(K, p)] ??= { steps: {} }).stopped = true;
      save();
      K.toast("Stopped for this person");
      K.redraw();
    },
    /** what a person says of a step that is never sent again by itself (said.ts toSettle): it went, or send it again */
    settle(K: App, p: Person, how: "went" | "again") {
      const n = settleStep(openSeq(), runOf(K, openSeq(), p), how);
      if (!n) return;
      save();
      K.toast(how === "went" ? `Step ${n} counts as sent` : `Step ${n} goes again`);
      K.redraw();
    },
    askPeople(K: App) {
      if (Q.sel && openSeq().state !== "archived") set(K, { over: "add", add: tickSelected(K, openSeq()) });
    },
    tick(K: App, i: number) {
      if (!Q.add.delete(i)) Q.add.add(i);
      K.redraw();
    },
    /** adds the ticked people and starts the sequence; the open needs they are not in yet first ask why each person fits */
    async addPeople(K: App) {
      if (notReady("messaging")) return;
      const s = openSeq();
      if (s.state === "archived") return void K.toast("Restore it from the archive first");
      const ps = [...Q.add].flatMap(i => K.P[i] ?? []).filter(p => data(K).canContact(p) && !keptOf(K, s, p));
      set(K, { asking: true });
      const go = await O01REASON.askSequence(K, O01X, ps, s.name, needOf(K, s));
      Q.asking = false;
      if (!go) return K.redraw();
      const ids = added(
        Q.D.enrolled[s.id],
        ps.map(p => pid(K, p))
      );
      Q.D.enrolled[s.id] = ids;
      if (s.state !== "active") s.owner = AppStore.me()?.userId;
      Object.assign(s, {
        people: ids.length,
        state: "active",
        real: true /* step 1 is the sequences job's to send and record */,
        sent: sentSteps(Q.D.runs[s.id])
      });
      save();
      K.toast(startedSaid(s.people, firstStep(s)));
      set(K, { mode: "open", over: "", tab: "people" });
    },

    /* New sequence */
    pickWay: (K: App, way: string) =>
      set(K, { way, pick: way === "ready" ? "r1" : way === "copy" ? (list()[0]?.id ?? "") : "" }),
    setNew: (K: App, to: Partial<Pick<State, "pick" | "needFor" | "lang" | "channel" | "name">>) => set(K, to),
    use(K: App) {
      const s = make(K);
      save();
      K.toast(draftSaid(s));
      set(K, { sel: s.id, mode: "open", over: "", tab: "path", step: 0, name: "" });
    }
  };

  /* the empty page draws its starts as lines of a list: their clicks come here */
  document.addEventListener("click", e => {
    const { K } = Q,
      t = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-sq-new]") : null;
    if (!t || !K || document.body.dataset.cur !== VIEW) return;
    e.preventDefault();
    startNew(K, t.dataset.sqPick);
  });

  shared.SCREENS ||= {};
  shared.SCREENS[VIEW] = {
    title: "Sequences",
    icon: "workflow",
    nav: VIEW,
    states: [
      ["loaded", "The list"],
      ["queue", "The queue of messages"],
      ["open", "One sequence, its path"],
      ["step", "A step chosen"],
      ["preview", "The message for one person"],
      ["people", "The people in it"],
      ["new", "New: blank or from a ready one"],
      ["draft", "A draft from a ready one, with its guide"],
      ["add", "Add people, then it starts"]
    ],
    view: () => import("./sequences/sequences.tsx"),
    esc(K) {
      if (Q.asking) return;
      if (Q.over) does.back(K);
      else if (Q.person > -1) set(K, { person: -1 });
      else if (Q.mode === "open") toList(K);
      else return;
      return true;
    },
    key(k, _, K) {
      if (k === "n" && Q.over !== "new") {
        startNew(K);
        return true;
      }
      const s = whole();
      if (!s || Q.over || Q.tab !== "path") return;
      /* in the preview of a message, the keys step through the people it goes to */
      const who = k === "ArrowRight" || k === "j" ? 1 : k === "ArrowLeft" || k === "k" ? -1 : 0;
      if (who && Q.show) {
        does.reader(K, who);
        return true;
      }
      const by = k === "ArrowDown" ? 1 : k === "ArrowUp" ? -1 : 0;
      if (by) {
        set(K, { step: Math.max(0, Math.min(s.steps.length - 1, Q.step + by)) });
        return true;
      }
    }
  };
  return {
    ...does,
    placeWhy,
    keptUpTo: (s: Seq) => keptUpTo(Q.D.runs[s.id]),
    /** the person a sequence document names by this id */
    personOf: (K: App, id: string) => K.P.find(p => pid(K, p) === id),
    Q,
    CH,
    VARS,
    READY: offers(READY),
    LANGS,
    FILTERS,
    LOCKED,
    REPLIED,
    open,
    data,
    campaigns,
    kinds,
    locked,
    fit,
    fitNote,
    guide,
    added,
    replied,
    rule,
    hours,
    firstStep,
    dryRuns,
    dryNote,
    goesFrom,
    clock,
    goesFirst,
    me,
    owners,
    sender,
    ownerOf,
    needOf,
    needClosed,
    pos,
    dayAt,
    valuesFor,
    fill,
    people,
    readers,
    account,
    readAccounts,
    waitsFor,
    stateOf,
    sentAt,
    doneLine,
    runLine,
    runOf,
    where,
    stopped,
    planned,
    ran,
    gist,
    figures,
    records,
    draftLang,
    openNeeds,
    contacted,
    interviewed: (K: App, p: Person) => K.stage(p) === "Interview",
    offered,
    keptOf,
    texts: (steps: Step[]) => withTexts(steps),
    isEmpty: (K: App) => data(K).real && !data(K).count(list())
  };
}
