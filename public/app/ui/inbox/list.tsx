/* The list of the Inbox: the turns, the search, the channels, then one row a conversation, by the day of its last message. */

import { Banner } from "@astryxdesign/core/Banner";
import { Button as Plain } from "@astryxdesign/core/Button";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { useGlide } from "../../_kit/react/glide.ts";
import type { App } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Choose } from "../../_kit/react/choose.tsx";
import { Html } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { Tabs } from "../../_kit/react/tabs.tsx";
import { refusedNow } from "../do-not-write.ts";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { Bar, Spot, useLight } from "../waiting.tsx";
import { useLines } from "./move.ts";
import { ChannelSign, Mate, Meaning } from "./parts.tsx";
import { Search } from "./search.tsx";
import { ageOf, asleep } from "./times.ts";
import type { Thread } from "./types.ts";
import "../say/index.ts";

const TURNS = [
  { id: "me", label: "Mine", word: "mine" },
  { id: "col", label: "Team", word: "team" },
  { id: "cand", label: "Waiting", word: "theirs" },
  { id: "done", label: "Done", word: "done" },
  { id: "all", label: "All", word: "all" }
];
const CHANNELS = ["li", "rec", "ol", "web", "job"];
const short = (ch: string) => ({ rec: "Paid", web: "Website", job: "Job post" })[ch] ?? INBOX.CH[ch].name;

/** how long the person has waited; the time of the last message when nobody waits */
function When({ t }: { t: Thread }) {
  const min = INBOX.waited(t);
  if (min == null) {
    const snoozed = asleep(INBOX.entry(t), t.since);
    return <time data-say={snoozed ? "inbox:snoozed" : "inbox:stamp"}>{snoozed ? "Snoozed" : INBOX.stamp(t)}</time>;
  }
  return (
    <time className={INBOX.isLate(t) ? "wr" : ""} data-ib-late="" data-say="inbox:waiting">
      {ageOf(min)}
    </time>
  );
}

function Row({ K, t }: { K: App; t: Thread }) {
  const c = INBOX.entry(t),
    p = K.P[t.p],
    n = INBOX.needOf(t),
    said = INBOX.last(K, t),
    note = t.msgs.at(-1)?.note,
    who = INBOX.holder(t),
    whose = INBOX.turnOf(t),
    on = INBOX.Q.sel === t.id;
  return (
    <Plain
      variant="ghost"
      /* the whole line as a screen reader says it: the button takes its spoken name from here */
      label={[
        p.short,
        n?.need ?? "No need yet",
        c.unread ? "unread" : "",
        INBOX.turn(K, t),
        said ? `last message ${said.by ? `by ${said.by}` : "theirs"}: ${said.text}` : ""
      ]
        .filter(Boolean)
        .join(", ")}
      className={`ms-flat ib-rw ${on ? "on" : ""} ${c.unread ? "un" : ""}`}
      aria-current={on}
      data-s-th={t.id}
      data-selected={on ? "" : undefined}
      /* a mouse chooses as it goes down: the ground is already on its way when the finger lifts */
      onPointerDown={e => {
        if (e.button === 0 && e.pointerType === "mouse") INBOX.go(K, t.id);
      }}
      onClick={() => INBOX.go(K, t.id)}
    >
      <span className="ib-av">
        <Html html={K.av(p, 32)} />
        <ChannelSign ch={t.ch} />
      </span>
      <span className="ib-rb">
        <span className="ib-l1">
          <b>{p.short}</b>
          {c.unread ? <i role="img" aria-label="Unread" data-say="inbox:unread" /> : null}
          <When t={t} />
        </span>
        <em className="ib-prev">
          {note ? (
            <b className="ib-went" data-ib-undelivered="">
              {note}{" "}
            </b>
          ) : null}
          {said?.by ? `${said.by}: ` : ""}
          {said?.text}
        </em>
        <span className="ib-l3">
          {n ? <Logo K={K} n={n} size="xs" /> : null}
          <span
            data-ib-need=""
            data-say={n ? "inbox:need" : "inbox:noneed"}
            data-say-line={n ? `${n.need}, ${n.client}` : undefined}
          >
            {n ? n.need : "No need yet"}
          </span>
          <span
            className="ib-held"
            role="img"
            aria-label={INBOX.held(K, t)}
            data-held={heldAs(who)}
            data-say="inbox:holder"
            data-say-line={INBOX.held(K, t)}
          >
            {who != null && !INBOX.isMe(who) ? <Mate K={K} who={who} size={20} /> : null}
          </span>
          <span className="ib-sr" data-ib-turn={whose}>
            {INBOX.turn(K, t)}
          </span>
          <Meaning said={INBOX.meaning(t)} />
        </span>
      </span>
    </Plain>
  );
}
const heldAs = (who: ReturnType<typeof INBOX.holder>) =>
  who == null ? "nobody" : INBOX.isMe(who) ? "me" : "colleague";

function Channels({ K }: { K: App }) {
  const { Q } = INBOX,
    n = INBOX.onChannel(K),
    box = useRef<HTMLDivElement>(null),
    { mark, under } = useGlide(box, '[aria-selected="true"]', ".ib-ch", "data-s-ch");
  const chip = (id: string, label: string, count: number) => {
    const on = Q.ch === id;
    return (
      <Hit
        key={id}
        label={id === "all" ? label : `${label}, ${count || "no conversation here"}`}
        role="tab"
        aria-selected={on}
        className={`ib-ch ${id} ${on ? "on" : ""} ${id !== "all" && !count ? "z" : ""}`}
        data-s-ch={id}
        data-say={id === "all" ? undefined : `inbox:ch-${id}`}
        data-say-line={count ? `${count} in this tab` : "No conversation here"}
        onClick={() => INBOX.narrow(K, { ch: on ? "all" : id })}
      >
        {id === "all" ? <b data-say="inbox:ch-all">All</b> : <ChannelSign ch={id} />}
        {id !== "all" && on ? <b>{short(id)}</b> : null}
        {id !== "all" && count && (Q.ch === "all" || on) ? <em>{count}</em> : null}
      </Hit>
    );
  };
  return (
    <div ref={box} className="ib-cb" role="tablist" aria-label="Channel" data-on={Q.ch}>
      <span ref={under} className="gl-under" aria-hidden="true" />
      <span ref={mark} className="gl-mark" aria-hidden="true" />
      {chip("all", "All", 0)}
      {CHANNELS.map(id => chip(id, INBOX.CH[id].name, n[id] ?? 0))}
    </div>
  );
}

/** a new message starts with the person: the thread opens empty, held by the reader, and nothing is sent */
function NewMessage({ K }: { K: App }) {
  const [by, setBy] = useState<HTMLElement | null>(null);
  return (
    <>
      <Button
        kind="icon"
        icon="pencil-line"
        label="New message"
        aria-haspopup="dialog"
        data-s-new=""
        onClick={e => setBy(e.currentTarget)}
      />
      {by ? (
        <Choose
          by={by}
          label="Person"
          chosen={[]}
          options={K.P.map((p, i) => ({ p, i }))
            .filter(x => !refusedNow(x.p))
            .map(x => ({ id: String(x.i), label: x.p.name, sub: x.p.current, picture: <Html html={K.av(x.p, 24)} /> }))}
          onChange={([i]) => INBOX.newThread(K, Number(i))}
          onClose={() => setBy(null)}
        />
      ) : null}
    </>
  );
}

/** the chosen line's pale ground and the pointed one's. Keyed by the list it lies in: in another tab or filter it stands where
    it belongs at once, and only inside one list does it glide */
function Ground({ box }: { box: RefObject<HTMLDivElement | null> }) {
  const { mark, under } = useGlide(box, '[data-s-th][aria-current="true"]', ".ib-rw", "data-s-th"),
    [, drawn] = useState(false);
  /* the first time, the list is not yet on the page when this is: once more */
  useLayoutEffect(() => drawn(true), []);
  return (
    <>
      <span ref={under} className="gl-under" aria-hidden="true" />
      <span ref={mark} className="gl-mark" aria-hidden="true" />
    </>
  );
}

/** the lines while they are read, in the boxes of a line */
function Soon({ n }: { n: number }) {
  const light = useLight();
  return (
    <section role="status" aria-label="Reading your conversations" style={light}>
      <h2>
        <Bar width={64} />
      </h2>
      {Array.from({ length: n }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: grey lines, all the same
        <div key={i} className="ib-rw" aria-hidden="true">
          <span className="ib-av">
            <Spot round size={32} />
          </span>
          <span className="ib-rb">
            <span className="ib-l1">
              <b>
                <Bar width={90 + ((i * 37) % 60)} />
              </b>
            </span>
            <em className="ib-prev">
              <Bar i={i + 2} />
            </em>
            <span className="ib-l3">
              <Bar i={i * 3 + 1} />
            </span>
          </span>
        </div>
      ))}
    </section>
  );
}

/** @param soon the conversations are read: how many grey ones stand in the list */
export function Threads({ K, soon }: { K: App; soon?: number }) {
  const { Q } = INBOX,
    groups = INBOX.groups(K),
    box = useRef<HTMLDivElement>(null);
  /* a line that leaves or comes back moves; another tab or filter is another list, which crosses */
  const view = JSON.stringify([Q.turn, Q.ch, Q.q, Q.tags]);
  useLines(box, "data-s-th", view);
  /* the place in the list is the tab's: it comes back after a reload and after another screen */
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = Number(INBOX.tab.get("top")) || 0;
  }, []);
  /* a key moved the selection out of sight */
  // biome-ignore lint/correctness/useExhaustiveDependencies: the open conversation is what starts it
  useLayoutEffect(() => {
    box.current?.querySelector("[data-s-th][data-selected]")?.scrollIntoView({ block: "nearest" });
  }, [Q.sel]);
  return (
    <section className="ib-list" aria-label="Conversations" data-ib-list="" data-n-me={INBOX.count().length}>
      <header className="ib-th">
        <Head title="Inbox">
          <NewMessage K={K} />
        </Head>
        <Tabs
          label="Whose turn"
          className="ib-turns"
          value={Q.turn}
          items={TURNS.map(x => ({
            ...x,
            ...(soon ? {} : { count: INBOX.inTurn(x.id) }),
            hooks: { "data-s-turn": x.id, "data-say": `inbox:${x.word}` }
          }))}
          onChange={turn => INBOX.narrow(K, { turn })}
        />
        <Search K={K} />
        <Channels K={K} />
      </header>
      <div className="ib-il" ref={box} onScroll={e => INBOX.tab.put("top", String(e.currentTarget.scrollTop))}>
        <Ground key={view} box={box} />
        {INBOX.reading() === "fail" ? (
          <Banner
            status="error"
            title="Your replies could not be read"
            endContent={<Plain size="sm" label="Try again" onClick={() => INBOX.readAgain(K)} />}
          />
        ) : null}
        {groups.map(g => (
          <section key={g.day} aria-label={g.day}>
            <h2 data-say="inbox:day" data-say-title={g.day} data-say-line={`${g.ts.length} here`}>
              {g.day}
              <small>{g.ts.length}</small>
            </h2>
            {g.ts.map(t => (
              <Row key={t.id} K={K} t={t} />
            ))}
          </section>
        ))}
        {soon ? <Soon n={soon} /> : groups.length ? null : <p className="ib-none">No conversation</p>}
      </div>
    </section>
  );
}
