/* The Inbox without its drawing: the conversations, what is open, each rule and what each control does. inbox/inbox.tsx draws it.
   In sample mode every message is invented (inbox/sample.ts); a real installation shows its own (inbox/stored.ts). No control
   sends anything, a send is a dry run, except one case: a conversation of the app's database on the reader's own account, while the
   messaging connection answers conversations itself and real sending is on (APPSERVICE.replies and .live). Then Send posts it
   (POST /api/actions/reply-message). */
import type { App, Needs, Screen } from "../../../src/screen-types.ts";
import { APP } from "../_kit/app.ts";
import { canEmail, stopOf } from "./contact-marks.ts";
import { O01CLOCK } from "./data.ts";
import { refusedNow } from "./do-not-write.ts";
import { one } from "./dom.ts";
import { askNeed, askReply } from "./inbox/ask.ts";
import { contactsOf } from "./inbox/contacts-of.ts";
import { saysOf, valuesOf } from "./inbox/values.ts";
import { channels } from "./inbox/channels.ts";
import { type Facet, offers, tagsKeep, wordsKeep } from "./inbox/filters.ts";
import { practiceDraft } from "./inbox/practice.ts";
import { serverThreads } from "./inbox/received.ts";
import { byMail, LANGS, meansOf, sayings } from "./inbox/said.ts";
import { sampleThreads } from "./inbox/sample.ts";
import { postHand, postReply, readMessages } from "./inbox/server.ts";
import { entryOf, joinPeople, madeAt, newest, placesOf, storedThreads, whoOf } from "./inbox/stored.ts";
import { tab } from "./inbox/tab.ts";
import { asleep, dayLabel, timeOf, tomorrowAt9 } from "./inbox/times.ts";
import type { Entry, Fit, InboxDoc, InboxLine, Made, Reply, State, Thread } from "./inbox/types.ts";
import type { Team, Who } from "./inbox-team.ts";
import { colleagues, firstName, nameIn } from "./inbox-team.ts";
import { messagesIn, needAt } from "./last-contact.ts";
import { notReady } from "./not-connected.ts";
import { keepInAddress, namedIn } from "./page-address.ts";
import { O01CONN } from "./screen-connections.ts";
import { O01SEQ } from "./screen-sequences.ts";
import { O01TEAM } from "./screen-team.ts";
import { shared } from "./shared.ts";
import { AppStore } from "./store.ts";
import { APPBRAND, APPSERVICE } from "./words.ts";

/** what the other screens read: how many conversations wait on you (Home and the side bar, as "My turn" here), the ones that wait on
    anyone of the team (the Dashboard and each need), and every conversation. `read` asks for all that was said with the person at a
    place, of whom the list holds the last message alone; `openWith` opens the Inbox on their newest conversation */
export let O01INBOX: {
  waiting(K: App): number;
  waitingIds(K: App): string[];
  threads(K: App): InboxLine[];
  read(K: App, place: number): void;
  openWith(K: App, place: number): void;
};
export let INBOX: ReturnType<typeof model>;

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  INBOX = model();
  const { myTurn: waiting, lines: threads, waitingIds, read, openWith } = INBOX;
  O01INBOX = { waiting, waitingIds, threads, read, openWith };
}

const VIEW = "o01-inbox";
const say = (e: unknown) => (e instanceof Error && e.message) || String(e);

function model() {
  const { CH } = channels(APPSERVICE);

  /* ---------- who reads, and the team ---------- */
  let XX: Needs;
  /* the reader: their member id, or place 0 in the sample. A stored 0 of an older page in real mode was its writer, whoever that was. */
  let ME: Who = 0;
  const data = (K: App) => {
    if (XX) return XX;
    if (!shared.O01) throw new Error("the needs document is not built yet");
    XX = shared.O01(K);
    if (XX.real) ME = AppStore.me?.()?.memberId || 0;
    return XX;
  };
  const here = () => document.body?.dataset.cur === VIEW,
    /* on every screen: the menu beside it holds the number of the Inbox */
    redraw = () => APP?.redraw();
  /* in real mode the page holds the reader only, so the colleagues come from the Team screen's read, asked once */
  let mates: Team | null = null;
  const folk = (K: App): Team => {
    if (typeof ME === "number") return K.T.members.map((b, i) => [i, b]);
    if (!mates) {
      mates = [];
      colleagues(ME).then(l => {
        mates = l;
        if (l.length) redraw();
      });
    }
    return [[ME, K.T.members[0]], ...mates];
  };
  const nameOf = (K: App, who: Who | null | undefined) => nameIn(folk(K), who),
    firstOf = (K: App, who: Who | null | undefined) => firstName(nameOf(K, who));
  /** the reader's own name: the Team screen knows it first */
  const myName = (K: App) => {
    try {
      return O01TEAM?.me?.()?.n || K.T.members[0].n;
    } catch {
      return K.T.members[0].n;
    }
  };

  /* ---------- the conversations ---------- */
  let TH: Thread[] | null = null;
  let DD: InboxDoc | null = null;
  const today = (ago: number, place: number) => {
    const time = O01CLOCK.todayAt(ago, place),
      d = new Date(),
      m = Math.max(0, d.getHours() * 60 + d.getMinutes() - (+time.slice(0, 2) * 60 + +time.slice(3, 5)));
    return { time, ago: m };
  };
  const threads = (K: App): Thread[] => {
    if (TH) return TH;
    const X = data(K);
    TH = X.real
      ? storedThreads(
          K,
          X,
          AppStore.get("x.inbox", (): InboxDoc => ({ c: {} }), 1),
          received(),
          ME,
          CH
        )
      : X.open
        ? sampleThreads(K, X, myName(K).trim().split(/\s+/)[0], APPSERVICE, APPBRAND.name, today)
        : [];
    return TH;
  };
  const { SRV, received, readOn } = serverThreads(() => relist());
  const relist = (again = redraw) => {
    TH = null;
    DD = null;
    again();
  };

  /* the saved document "x.inbox": one entry per conversation, by id, with what a person did to it: read or unread, the owner, the
     status (waiting, answered, done, declined), a snooze, the archive mark, the need (a place in X.needs) and the dry-run replies.
     `made` holds the conversations started here, each with the id of its person; one that does not show stays as it is. */
  const madeThread = (m: Made, p: number): Thread => ({
    id: m.id,
    p,
    ch: m.ch,
    need: m.need != null ? XX.needs[m.need] || null : null,
    own: ME,
    wait: false,
    unread: false,
    time: "Now",
    fresh: true,
    msgs: [],
    next: ["Write the first message", "New thread", "Today"]
  });
  /** after the other conversations of the same person */
  const place = (T: Thread[], t: Thread) => T.splice(T.map(x => x.p).lastIndexOf(t.p) + 1, 0, t);
  const doc = (K: App) => {
    if (DD) return DD;
    const T = threads(K);
    DD = AppStore.get(
      "x.inbox",
      (): InboxDoc => ({ c: Object.fromEntries(T.map(t => [t.id, entryOf(t, K.idx(K.P[t.p]))])) }),
      1
    );
    const at = placesOf(K.P);
    for (const m of Array.isArray(DD.made) ? DD.made : []) {
      const p = madeAt(m, !!XX.real, K.P, at);
      if (p >= 0 && !T.some(t => t.id === m.id)) place(T, madeThread(m, p));
    }
    return DD;
  };
  const C = (t: Thread) => {
    if (!DD) throw new Error("the Inbox document is read before a thread is");
    const c = (DD.c[t.id] ??= entryOf(t, null)),
      since = t.since || 0;
    if (c.since != null && (c.status !== "waiting" || c.archived) && since > c.since) {
      Object.assign(c, { since, unread: true, status: "waiting", archived: false });
      Q.done.delete(t.id);
    }
    return c;
  };
  /** the conversation waits on nobody, until the person writes after what they wrote so far */
  const settle = (t: Thread, status: string) => Object.assign(C(t), { status, since: t.since || 0 });
  /** every conversation, with its document read */
  const all = (K: App) => {
    data(K);
    const T = threads(K);
    doc(K);
    return T;
  };
  const save = () => AppStore.save("x.inbox");
  /** written at once, not after the store's short wait: a reload right after keeps it */
  const saveNow = () => {
    save();
    void AppStore.flush?.().then(r => r.ok || console.info(`[app inbox] save: ${r.line}`));
  };

  /* ---------- what is open ---------- */
  const NONE = (): Pick<State, "ch" | "q" | "tags"> => ({ ch: "all", q: "", tags: [] }),
    CLOSED: Pick<State, "prof" | "beside" | "draft" | "ai"> = { prof: false, beside: null, draft: false, ai: null };
  const Q: State = {
    ...NONE(),
    ...CLOSED,
    state: "",
    sel: "",
    auto: false,
    turn: "me",
    nt: null,
    add: false,
    pick: null,
    text: {},
    smp: {},
    sure: "",
    done: new Set(),
    focus: false,
    sending: new Set()
  };
  let restored = false,
    /* the conversation open before a reload, until it is on the page: one of the app's database comes a moment later */
    want = "",
    asked = false;
  const addressed = namedIn("c");
  const tOf = (id: string | null) => (TH || []).find(t => t.id === id);
  /** a conversation that was pressed, or asked for: it is read, and its tab is the one shown */
  const go = (K: App, id: string) => {
    if (Q.sel !== id) Object.assign(Q, { sel: id, draft: false, ai: null });
    Q.auto = false;
    if (Q.beside === id) Q.beside = null;
    K.redraw();
  };
  const set = (K: App, o: Partial<State>) => {
    Object.assign(Q, o);
    K.redraw();
  };
  /** a tab, a channel, a tag or a word changed what the list holds: the open conversation follows it */
  const narrow = (K: App, o: Partial<State>) => {
    Object.assign(Q, o);
    if (!listed(K).some(t => t.id === Q.sel)) Object.assign(Q, CLOSED, { sel: "" });
    K.redraw();
  };
  /** a conversation started here or opened from elsewhere stands in its own tab, with nothing filtered out */
  const reveal = (t: Thread) => Object.assign(Q, NONE(), { turn: tabIn(t), sel: t.id, auto: false });
  const write = (id: string, v: string | null) => {
    if (v) Q.text[id] = v;
    else delete Q.text[id];
    tab.put("text", JSON.stringify({ me: ME, text: Q.text, smp: Q.smp }));
  };

  /** the state asked by the address, and what this tab had open before a reload; answers the open conversation */
  const open = (K: App, state: string) => {
    const X = data(K),
      T = all(K);
    if (state !== Q.state) {
      const waits = state === "filter" || state === "empty";
      Object.assign(Q, NONE(), CLOSED, {
        state,
        sel:
          { thread: "dragos", draft: "dragos", application: "fahd", beside: "dragos", newthread: "dragos" }[state] ||
          "",
        turn: "me",
        beside: state === "beside" ? "dragos-li" : null,
        nt: state === "newthread" ? { p: 3, ch: "ol", need: X.open?.i ?? null } : null,
        add: false,
        text: {},
        done: new Set(state === "empty" && waits ? T.filter(t => t.wait).map(t => t.id) : []),
        draft: state === "draft",
        prof: state === "thread" || state === "application"
      });
      if (!restored) restore();
      reopenWanted();
    }
    const named = addressed(K);
    if (named && named !== Q.sel) {
      Object.assign(Q, CLOSED, { sel: "" });
      want = named;
    }
    /* the side bar's "Replies waiting" of a need opens the Inbox on that need: its place, read once */
    if (shared.O01INBOXNEED != null) {
      const need = +shared.O01INBOXNEED;
      shared.O01INBOXNEED = null;
      if (XX.needs[need])
        Object.assign(Q, NONE(), { sel: "", turn: "me", tags: [{ f: "need", v: [XX.needs[need].need] }] });
    }
    reopenWanted();
    let t = tOf(Q.sel);
    if (!t) Object.assign(Q, CLOSED, { sel: "", add: false });
    /* a wide window opens the first of the list; it stays unread until it is pressed */
    if (!t && !want && !PHONE()) {
      t = listed(K)[0];
      if (t) Object.assign(Q, { sel: t.id, auto: true });
    }
    tab.put("sel", (Q.auto ? "" : Q.sel) || want);
    keepInAddress("c", (Q.auto ? "" : Q.sel) || want || null);
    if (!t) return;
    if (t.srv) readMessages(SRV.items, t.id, relist);
    if (C(t).unread && !Q.auto) {
      C(t).unread = false;
      save();
    }
    if (Q.beside && (Q.beside === t.id || tOf(Q.beside)?.p !== t.p)) Q.beside = null;
    return t;
  };
  const reopenWanted = () => {
    const t = tOf(want);
    if ((!Q.sel || Q.auto) && t) {
      Object.assign(Q, { sel: want, auto: false, turn: tabIn(t) });
      Q.focus = tab.get("focus") === want;
    }
    if (Q.sel || SRV.state !== "wait") want = "";
  };
  const restore = () => {
    restored = true;
    try {
      const kept: { me?: Who; text?: State["text"]; smp?: State["smp"] } = JSON.parse(tab.get("text") || "{}");
      if (kept.me === ME) Object.assign(Q, { text: kept.text || {}, smp: kept.smp || {} });
    } catch {
      /* not ours: nothing was being written */
    }
    want = tab.get("sel");
  };

  /* ---------- what is said of a conversation ---------- */
  /** who holds it, by the server for one of the app's database; a 0 of an older page names nobody here, so anyone may take it */
  const holder = (t: Thread) => {
    const o = (t.srv ? t.own : C(t).own) ?? null;
    return o === 0 && ME !== 0 ? null : o;
  };
  const isMe = (who: Who | null | undefined) => who === ME;
  /** the reader cannot answer in it: only the account a conversation of the app's database is on can, whoever holds it */
  const locked = (t: Thread) => (t.srv ? !t.mine : holder(t) != null && !isMe(holder(t)));
  /** the place of the need a conversation was about at a time: the one picked for it, else the one a sequence last wrote for by then */
  const placeOf = (t: Thread, at = newest([t])) => C(t).need ?? (t.who ? needAt(O01SEQ.wrote(t.who), at) : null);
  const needOf = (t: Thread) => XX.needs[placeOf(t) ?? -1] || null;
  /** a dry run sends nothing: the person still waits after it; one who asked not to be written to waits on nobody */
  const owed = (t: Thread) => C(t).status === "waiting" && !asleep(C(t), t.since) && !refusedNow(APP.P[t.p]);
  const waits = (t: Thread) => owed(t) && !Q.done.has(t.id);
  const turnOf = (t: Thread) => (!waits(t) ? "cand" : holder(t) == null || isMe(holder(t)) ? "me" : "col");
  /** how many minutes the person has waited; undefined when nobody waits, or since an unknown time */
  const waited = (t: Thread) => (!waits(t) ? undefined : t.since ? (Date.now() - t.since) / 6e4 : t.ago);
  /** done, or "not now": nothing is left to do with it */
  const closed = (t: Thread) => C(t).status === "done" || C(t).status === "declined" || Q.done.has(t.id);
  /** the tab it stands in */
  const tabIn = (t: Thread) => (closed(t) ? "done" : turnOf(t));
  /** whose turn it is, in words */
  const turn = (K: App, t: Thread) => {
    const c = C(t),
      whose = turnOf(t);
    if (whose === "me") return holder(t) == null ? "Nobody yet" : "Your turn";
    if (whose === "col") return `${firstOf(K, holder(t))}'s turn`;
    if (refusedNow(K.P[t.p])) return "Asked to stop";
    return t.fresh && !c.replies?.length ? "New" : c.status === "done" ? "Done" : "Their turn";
  };
  const saidIn = (K: App, t: Thread) =>
    messagesIn(t.msgs, C(t).replies || [], by => (isMe(by) ? "You" : firstOf(K, by)));
  const last = (K: App, t: Thread) => saidIn(K, t).at(-1);
  const { held, stateLine, toOf, viaOf } = sayings({ CH, entry: C, holder, isMe, nameOf, firstOf, waits });

  /* ---------- the accounts that send ---------- */
  /* an account counts only when a server confirmed it; a sample state never does */
  const accounts = () => {
    const on = (kind: string) => !!O01CONN?.accounts?.().some(a => a.kind === kind && a.live === true);
    return { network: on("linkedin"), email: on("outlook") };
  };
  const readAccounts = () => {
    if (asked || typeof O01CONN?.refresh !== "function") return;
    asked = true;
    window.addEventListener("o01conn", () => here() && APP?.redraw());
    O01CONN.refresh().catch(e => console.info(`[app inbox] connections not read: ${say(e)}`));
  };
  const dry = (ch: string) => {
    const network = CH[ch].kind === "li",
      name = network ? APPSERVICE.networkName : APPSERVICE.emailName;
    return accounts()[network ? "network" : "email"]
      ? `Not sent: dry run. Would go from your ${name} at ${O01CLOCK.todayIn(10)}`
      : `Not sent: dry run. No ${name} account is connected.`;
  };
  const liveReply = (t: Thread) => !!(t.srv && t.mine && APPSERVICE.replies === true && APPSERVICE.live === true);

  /* ---------- the list ---------- */
  const inbox = () => (TH || []).filter(t => !C(t).archived);
  const archived = () => (TH || []).filter(t => C(t).archived);
  const threadsOf = (p: number) => inbox().filter(t => t.p === p);
  /** the one time of a line, which places it and which it shows: the person's last message while they wait, else the last thing
      said in it */
  const lastAt = (t: Thread) => {
    const theirs = t.since || (t.ago != null ? Date.now() - t.ago * 6e4 : 0);
    if (waits(t) && theirs) return theirs;
    const written = (C(t).replies || []).map(r => Date.parse(r.on || "") || 0);
    return Math.max(newest([t]), theirs, ...written);
  };
  const stamp = (t: Thread) => (lastAt(t) ? timeOf(lastAt(t)) : t.time);
  const sequenceOf = (K: App, t: Thread) => {
    try {
      return O01SEQ.of(t.who ?? K.P[t.p].id)[0] ?? null;
    } catch {
      return null;
    }
  };
  /** what their last reply means; a person who wrote first and was not answered applied */
  const meaning = (t: Thread) =>
    meansOf(t) || (t.kind && !t.msgs.some(m => m.by != null && m.by !== "them") ? "Applied" : "");
  const isLate = (t: Thread) => (waited(t) ?? 0) >= 1440;
  const values = (K: App) =>
    valuesOf({
      entry: C,
      needOf,
      holder,
      isMe,
      nameOf: who => nameOf(K, who),
      meaning,
      isLate,
      channel,
      sequence: t => sequenceOf(K, t)?.name
    });
  const channel = (t: Thread) => CH[t.ch].name;
  const says = (K: App, t: Thread) =>
    saysOf(K.P[t.p], needOf(t), [meaning(t), channel(t), ...saidIn(K, t).map(m => m.text)]);
  /** the filter asks for what no tab holds */
  const outside = () => Q.tags.some(x => x.f === "is" && x.v.some(v => v === "Archived" || v === "Snoozed"));
  /** the conversations the words and tags keep, whatever their tab and channel */
  const found = (K: App) => {
    const V = values(K),
      wanted = Q.tags.some(x => x.f === "is" && x.v.includes("Archived"));
    return (wanted ? archived() : inbox()).filter(t => tagsKeep(t, Q.tags, V) && wordsKeep(says(K, t), Q.q));
  };
  const inTab = (t: Thread, turn: string) =>
    outside() || turn === "all" || (tabIn(t) === turn && (turn === "done" || !asleep(C(t), t.since)));
  const listed = (K: App) =>
    found(K)
      .filter(t => inTab(t, Q.turn) && (Q.ch === "all" || t.ch === Q.ch))
      .sort((a, b) => lastAt(b) - lastAt(a));
  /** the list by the day of the last message, the newest first */
  const groups = (K: App) => {
    const by = new Map<string, Thread[]>();
    for (const t of listed(K)) {
      const day = dayLabel(lastAt(t)) || t.time;
      by.set(day, [...(by.get(day) || []), t]);
    }
    return [...by].map(([day, ts]) => ({ day, ts }));
  };
  /** how many stand in a tab, and on a channel of the open tab */
  const inTurn = (turn: string) =>
    inbox().filter(t => turn === "all" || (tabIn(t) === turn && (turn === "done" || !asleep(C(t), t.since)))).length;
  const onChannel = (K: App) => {
    const n: { [ch: string]: number } = {};
    for (const t of found(K)) if (inTab(t, Q.turn)) n[t.ch] = (n[t.ch] || 0) + 1;
    return n;
  };
  const searched = (K: App, facet: Facet | null) =>
    offers([...inbox(), ...archived()], Q.tags, Q.q, facet, values(K), t => K.P[t.p].name);
  const take = (K: App, f: Facet, v: string) => {
    const tags = Q.tags.some(x => x.f === f)
      ? Q.tags.map(x => (x.f === f ? { f, v: [...x.v, v] } : x))
      : [...Q.tags, { f, v: [v] }];
    narrow(K, { tags, q: "" });
  };
  const untag = (K: App, f: Facet) => narrow(K, { tags: Q.tags.filter(x => x.f !== f) });
  const clear = (K: App) => narrow(K, NONE());

  const contacts = (t: Thread) => contactsOf(TH || [], t, isMe, channel);

  /* the open need an application could join */
  const couldFit = (t: Thread) => (!needOf(t) && t.kind && XX.needOpen(XX.open) ? XX.open : null);
  /* which open need an application fits, asked once per conversation */
  const FIT: { [id: string]: Fit } = {};
  const askFit = async (K: App, t: Thread) => {
    if (FIT[t.id]) return;
    FIT[t.id] = { wait: true };
    FIT[t.id] = await askNeed(data(K), t);
    if (here()) K.redraw();
  };
  /* null: the AI still reads the application */
  const fitLine = (t: Thread) => {
    const f = FIT[t.id];
    if (!f || f.wait) return null;
    if (f.fail) return "The AI step was not reached: the reading below is the app's own.";
    const why = f.reason ? ` ${f.reason}` : "";
    return f.need
      ? `The app fits this person to one open need: ${f.need.need}${f.score != null ? `, ${f.score}/10` : ""}.${why}`
      : `The app fits this person to no open need.${why}`;
  };

  /* ---------- the reply ---------- */
  type UiInbox = { lang?: { [id: string]: string } };
  let UI: UiInbox | null = null;
  const ui = () => (UI ??= AppStore.get("ui.inbox", (): UiInbox => ({ lang: {} }), 1));
  const ownLang = (t: Thread) => LANGS.find(([, name]) => name === t.lang)?.[0] || "en";
  /** the language of the next draft: the one the person wrote in until another is picked for this conversation */
  const langOf = (t: Thread) => {
    const l = ui().lang?.[t.id];
    return l && LANGS.some(([id]) => id === l) ? l : ownLang(t);
  };
  const setLang = (K: App, t: Thread, v: string) => {
    const l = (ui().lang ??= {});
    if (v === ownLang(t)) delete l[t.id];
    else l[t.id] = v;
    AppStore.save("ui.inbox");
    K.redraw();
  };
  const textOf = (t: Thread) => Q.text[t.id] ?? (Q.draft && t.draft ? t.draft.t : "");
  const discard = (K: App, t: Thread) => {
    write(t.id, null);
    set(K, { draft: false, ai: null });
  };
  const draft = (K: App, t: Thread, focus: boolean) => {
    if (t.draft) set(K, { draft: true, focus });
    else suggest(K, t, "friendly", focus);
  };
  /** a draft of the AI step "write a message"; what the person does meanwhile wins: a text typed in the box stays, a reply sent closes the draft */
  const suggest = async (K: App, t: Thread, tone: string, focus = false) => {
    /* no AI: the box keeps what it holds and has the focus again; a line says so, and nothing is asked */
    if (notReady("ai-steps")) return set(K, { ai: "none", focus: true });
    const n = needOf(t) || data(K).open,
      had = Q.text[t.id],
      sent = C(t).replies?.length || 0,
      late = () => Q.text[t.id] !== had || (C(t).replies?.length || 0) !== sent;
    set(K, { draft: true, ai: "wait", focus });
    let ai: string | null = "ok",
      text = "";
    try {
      const r = await askReply(K, t, n, CH[t.ch].name, tone, langOf(t));
      /* a sample answer was written for somebody else: none of it goes into the box */
      text = r.sample ? practiceDraft(langOf(t), K.first(K.P[t.p]), needOf(t)?.need) : r.text;
      if (!late()) {
        if (r.sample) Q.smp[t.id] = text;
        else delete Q.smp[t.id];
      }
    } catch {
      ai = "fail";
      text = t.draft?.t || had || "";
    }
    if (late()) ai = null;
    else write(t.id, text);
    if (Q.sel !== t.id) return;
    if (ai || Q.ai === "wait") Q.ai = ai;
    if (ai) Object.assign(Q, { draft: true, focus });
    if (here()) K.redraw();
  };

  const keepDry = (K: App, t: Thread, v: string) => {
    /* the text is kept in the conversation with the signed line; nothing leaves the app */
    (C(t).replies ??= []).push({ t: v, ch: t.ch, day: "Today", note: dry(t.ch), on: new Date().toISOString(), by: ME });
    saveNow();
    if (textOf(t).trim() === v) discard(K, t);
  };
  /** a real answer: it joins the conversation at once; the server's own dry run is kept as one here; after a refusal the text stays in the box */
  const sendLive = async (K: App, t: Thread, v: string) => {
    Q.sending.add(t.id);
    K.redraw();
    const r = await postReply(t.id, v);
    let said = "";
    if ("refused" in r) said = r.refused;
    else if (r.went === "dry") keepDry(K, t, v);
    else {
      const it = SRV.items.find(x => x.threadId === t.id);
      if (it) (it.sent ??= []).push({ text: v, at: new Date().toISOString() });
      settle(t, "answered");
      save();
      TH = null;
      DD = null;
      all(K);
      /* what was typed while the answer was on its way stays */
      if (textOf(t).trim() === v) {
        write(t.id, null);
        if (Q.sel === t.id) Object.assign(Q, { draft: false, ai: null });
      }
      said = `Sent from your ${APPSERVICE.networkName}. They leave any sequence they were in: you answer them yourself now.`;
    }
    Q.sending.delete(t.id);
    K.redraw();
    if (said) K.toast(said);
  };
  const send = (K: App, t: Thread) => {
    const v = textOf(t).trim();
    /* one answer of a conversation at a time; another conversation sends on its own */
    if (Q.sending.has(t.id)) return false;
    /* asked again here: Ctrl Enter sends without the button */
    if (notReady("messaging") || stopOf(K, K.P[t.p], byMail(t.ch))) return false;
    if (!v) K.toast("Write a message first");
    else if (Q.smp[t.id] === v && Q.sure !== t.id) {
      /* a sample draft that nobody changed: asked once */
      set(K, { sure: t.id });
      return false;
    } else if (liveReply(t)) sendLive(K, t, v);
    else keepDry(K, t, v);
    return !!v;
  };

  /* ---------- what is done to a conversation ---------- */
  /** the conversation that stands where one stood, when that one left the list it was open in */
  const after = (K: App, t: Thread, at: number) => {
    const list = listed(K);
    if (Q.sel !== t.id || at < 0 || list.some(x => x.id === t.id)) return;
    Object.assign(Q, { sel: list[Math.min(at, list.length - 1)]?.id ?? "", auto: false, draft: false, ai: null });
  };
  const change = (K: App, t: Thread, o: Partial<Entry>, said: string, close = false, undo?: () => void, at = -1) => {
    Object.assign(C(t), o);
    save();
    if (close) Object.assign(Q, { sel: "", draft: false, prof: false });
    /* drawn once, the next one already chosen: the ground glides to it */
    after(K, t, at);
    K.redraw();
    K.toast(`${K.P[t.p].short}: ${said}`, undo);
  };
  /** takes a change back and opens the conversation again */
  const back = (K: App, t: Thread, was: Partial<Entry>) => () => {
    Object.assign(C(t), was);
    Q.done.delete(t.id);
    save();
    set(K, { sel: t.id, auto: false, turn: tabIn(t), draft: false, ai: null });
  };
  const handOver = async (K: App, t: Thread, id: string) => {
    const who = folk(K).find(([x]) => String(x) === id)?.[0];
    if (who == null || who === holder(t)) return;
    const refused = t.srv ? await postHand(SRV.items, t.id, String(who), isMe(who)) : null,
      then = t.srv && t.mine ? "Answers still go from your account" : "Nothing was sent";
    if (refused) return K.toast(refused);
    if (t.srv) relist(() => all(K));
    change(K, t, { own: who }, isMe(who) ? "assigned to you." : `handed over to ${nameOf(K, who)}. ${then}.`);
  };
  const snooze = (K: App, t: Thread, until?: { at: string; said: string }) => {
    if (!until && asleep(C(t), t.since)) return change(K, t, { snooze: null }, "back on your list.");
    const at = listed(K).findIndex(x => x.id === t.id),
      was = { snooze: C(t).snooze, snoozedAt: C(t).snoozedAt };
    change(
      K,
      t,
      { snooze: until?.at ?? tomorrowAt9(), snoozedAt: Date.now() },
      `snoozed until ${until?.said ?? "tomorrow 09:00"}, or a new message.`,
      false,
      back(K, t, was),
      at
    );
  };
  const archive = (K: App, t: Thread) => {
    const was = !!C(t).archived;
    if (was && archived().length === 1) Q.tags = Q.tags.filter(x => x.f !== "is");
    change(
      K,
      t,
      { archived: !was, since: t.since || 0 },
      was ? "back in the inbox." : "archived, until they write again.",
      true
    );
  };
  const reopen = (K: App, t: Thread) => {
    Q.done.delete(t.id);
    Object.assign(C(t), { status: "waiting" });
    Q.turn = tabIn(t);
    change(K, t, {}, "waiting on you again.");
  };
  /** marks it done and opens the one that takes its place */
  const done = (K: App) => {
    const t = tOf(Q.sel);
    if (!t || !waits(t)) return;
    const at = listed(K).findIndex(x => x.id === t.id),
      was = { status: C(t).status, since: C(t).since };
    settle(t, "done");
    saveNow();
    Q.done.add(t.id);
    after(K, t, at);
    K.redraw();
    K.toast(`${K.P[t.p].short}: done.`, back(K, t, was));
  };

  /* the open need of the page, or the first open one */
  const addTo = (K: App) => {
    const X = data(K);
    set(K, { add: true, pick: X.needOpen(X.open) ? X.open.i : (X.openNeeds()[0]?.n.i ?? null) });
  };
  const add = (K: App, t: Thread) => {
    if (Q.pick == null) return;
    /* an application added to a need is handled: it no longer waits on anyone */
    const c = C(t);
    c.need = Q.pick;
    if (holder(t) == null) c.own = ME;
    if (t.kind && c.status === "waiting") settle(t, "answered");
    const at = joinPeople(K, K.P[t.p]);
    c.person = at.i;
    if (at.isNew) data(K).save("data");
    save();
    const n = data(K).needs[Q.pick];
    set(K, { add: false, pick: null });
    K.toast(`Added to ${n.need}. Nothing was sent.`);
  };

  /* ---------- a new conversation with a person: another channel or another need, held by the reader ---------- */
  const taken = (p: number, ch: string, need: number | null) =>
    threadsOf(p).some(t => t.ch === ch && (needOf(t)?.i ?? null) === need && isMe(holder(t)) && !locked(t));
  const newThread = (K: App, p: number) => {
    const cur = tOf(Q.sel),
      base = cur?.p === p && isMe(holder(cur)) ? cur : threadsOf(p).find(t => isMe(holder(t))),
      need = (base && needOf(base)?.i) ?? data(K).open?.i ?? null;
    /* a new one starts by e-mail when it may, and on a channel that is allowed when it may not */
    const kinds = canEmail(K, K.P[p]) ? ["ol", "rec", "li"] : ["li", "rec"];
    set(K, { nt: { p, ch: kinds.find(ch => !taken(p, ch, need)) ?? kinds[0], need } });
  };
  const startThread = (K: App) => {
    const n = Q.nt;
    if (n?.need == null) return;
    const D = doc(K),
      T = threads(K);
    let id = T.find(t => t.p === n.p && t.ch === n.ch && t.fresh && C(t).need === n.need && isMe(holder(t) ?? ME))?.id;
    if (!id) {
      /* an id no stored conversation holds: one that does not show keeps its id and its state */
      const base = `nt-${n.p}-${n.ch}-${n.need}`,
        used = (x: string) => !!D.made?.some(m => m?.id === x) || Object.hasOwn(D.c, x) || !!tOf(x);
      id = base;
      for (let k = 2; used(id); k++) id = `${base}-${k}`;
      const m: Made = { ...n, id, who: whoOf(K.P[n.p]), mode: data(K).real ? "real" : "sample" },
        t = madeThread(m, n.p);
      place(T, t);
      (D.made ??= []).push(m);
      D.c[id] = entryOf(t, null);
      save();
    }
    const made = tOf(id);
    if (made) reveal(made);
    set(K, { nt: null, sel: id, draft: false, ai: null, focus: true });
  };

  /* ---------- the page ---------- */
  const PHONE = () => typeof matchMedia === "function" && matchMedia("(max-width:760px)").matches;
  if (typeof matchMedia === "function")
    matchMedia("(max-width:760px)").addEventListener("change", () => here() && APP?.redraw());
  /* the AI read a person: an open Inbox shows the score */
  window.addEventListener("app:readings", () => here() && APP?.redraw());

  shared.SCREENS = shared.SCREENS || {};
  const screen: Screen = {
    title: "Inbox",
    icon: "inbox",
    nav: VIEW,
    states: [
      ["loaded", "The reading desk"],
      ["thread", "A conversation with the person beside it"],
      ["application", "An application"],
      ["draft", "The reply drafted by Moonshine"],
      ["filter", "Waiting on you"],
      ["empty", "Nobody waits"],
      ["beside", "A colleague's thread read beside mine"],
      ["newthread", "A new thread with a person"]
    ],
    view: () => import("./inbox/inbox.tsx"),
    esc(K) {
      if (Q.nt) set(K, { nt: null });
      else if (Q.add) set(K, { add: false, pick: null });
      else if (Q.sel && Q.prof) set(K, { prof: false });
      else if (Q.beside) set(K, { beside: null });
      else if (Q.sel && PHONE()) set(K, { sel: "", draft: false });
      else return;
      return true;
    },
    key(k, e, K) {
      if (Q.add || Q.nt || Q.prof) return;
      const focus = (sel: string) => {
        const box = one(document, `#view ${sel}`);
        if (!box) return;
        e.preventDefault();
        box.focus();
        return true;
      };
      if (k === "/") return focus("[data-s-find]");
      if (k === "j" || k === "k" || k === "arrowdown" || k === "arrowup") {
        const ids = groups(K).flatMap(g => g.ts.map(t => t.id)),
          i = ids.indexOf(Q.sel),
          by = k === "j" || k === "arrowdown" ? 1 : -1;
        if (!ids.length) return;
        e.preventDefault();
        go(K, ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? 0 : i + by))]);
        return true;
      }
      const t = tOf(Q.sel);
      if (!t) return;
      if (k === "r") return focus("[data-s-text]");
      if (k === "p") set(K, { prof: !Q.prof });
      else if (k === "e") done(K);
      else if (k === "b") {
        const other = threadsOf(t.p).find(x => x.id !== t.id);
        if (!other) return;
        set(K, { beside: Q.beside ? null : other.id });
      } else if ((k === "u" || k === "d") && (t.draft || t.real) && !locked(t)) {
        e.preventDefault(); /* the key puts the draft in the box; it is not typed into it */
        draft(K, t, true);
      } else if (k === "a" && !needOf(t)) addTo(K);
      else return;
      return true;
    }
  };
  shared.SCREENS[VIEW] = screen;

  return {
    Q,
    CH,
    LANGS,
    tab,
    open,
    set,
    narrow,
    go,
    write,
    data,
    folk,
    nameOf,
    firstOf,
    myName,
    isMe,
    holder,
    locked,
    held,
    needOf,
    waits,
    waited,
    isLate,
    turnOf,
    closed,
    turn,
    last,
    stateLine,
    toOf,
    viaOf,
    contacts,
    meaning,
    sequenceOf,
    accounts,
    readAccounts,
    dry,
    writtenOn: (r: Reply) => dayLabel(Date.parse(r.on || ""), r.day) || "now",
    liveReply,
    groups,
    stamp,
    listed,
    inTurn,
    onChannel,
    searched,
    take,
    untag,
    clear,
    threadsOf,
    couldFit,
    askFit,
    fitLine,
    fitOf: (t: Thread) => FIT[t.id],
    ownLang,
    langOf,
    setLang,
    textOf,
    discard,
    draft,
    suggest,
    send,
    change,
    handOver,
    snooze,
    archive,
    reopen,
    done,
    addTo,
    add,
    taken,
    newThread,
    startThread,
    entry: C,
    thread: tOf,
    shut: (K: App) => set(K, { ...CLOSED, sel: "" }),
    count: () => inbox().filter(t => turnOf(t) === "me"),
    isEmpty: (K: App) => !all(K).length,
    /** "wait" while the app's own conversations are read, "fail" when that read did not answer */
    reading: () => SRV.state,
    readOn,
    readAgain: (K: App) => {
      SRV.state = "";
      relist(() => K.redraw());
    },
    myTurn: (K: App) => all(K).filter(t => turnOf(t) === "me" && !C(t).archived).length,
    waitingIds: (K: App) => all(K).flatMap(t => (owed(t) && !C(t).archived ? [t.id] : [])),
    read(K: App, place: number) {
      for (const t of all(K)) if (t.p === place && t.srv) readMessages(SRV.items, t.id, relist);
    },
    openWith(K: App, place: number) {
      const [t] = all(K)
        .filter(x => x.p === place)
        .sort((a, b) => newest([b]) - newest([a]));
      Object.assign(Q, NONE(), CLOSED, { sel: "", auto: false });
      if (t) reveal(t);
      /* the first visit opens what this tab kept */
      tab.put("sel", Q.sel);
      K.go(VIEW);
    },
    /** what another screen may read of every conversation, the archived ones included; read fresh at each call */
    lines: (K: App): InboxLine[] =>
      all(K).map(t => {
        const c = C(t),
          said = saidIn(K, t),
          l = said.at(-1);
        return {
          id: t.id,
          p: t.p,
          messages: said.map(m => ({ ...m, need: placeOf(t, m.at) })),
          name: K.P[t.p]?.short || K.P[t.p]?.name || "Someone",
          need: needOf(t) ? placeOf(t) : null,
          applied: !!t.kind,
          channel: CH[t.ch].name,
          time: t.time || "",
          last: l?.text || "",
          lastBy: l?.by || "",
          wait: owed(t),
          mine: isMe(holder(t)),
          myTurn: turnOf(t) === "me",
          unread: !!c.unread,
          closed: !!c.archived
        };
      })
  };
}
