/* The open conversation: who it is at the top, its channel and sequence, the messages, the box. And another conversation of the
   same person, read beside the open one. */
import type { Thread } from "./types.ts";
import { yearsSaid } from "../years-said.ts";
import { useLayoutEffect, useRef, useState } from "react";
import { useBack } from "../../_kit/react/back.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Panel } from "../../_kit/react/panel.tsx";
import { type Action, Menu } from "../../_kit/react/popup.tsx";
import { refusedNow } from "../do-not-write.ts";
import { askedOf, DoNotWrite, DoNotWriteWindow } from "../do-not-write.tsx";
import { Logo } from "../need-parts.tsx";
import { INBOX } from "../screen-inbox.ts";
import { O01NEED } from "../screen-need.ts";
import { Composer } from "./composer.tsx";
import { useCross } from "./move.ts";
import { Contacts } from "./contacts.tsx";
import { ChannelSign, Letters, Mate, Meaning, type Of } from "./parts.tsx";
import { asleep, inAWeek, mondayAt9, tomorrowAt9 } from "./times.ts";
import "../say/index.ts";

const phone = () => matchMedia("(max-width: 760px)").matches;

/** who of the team holds it: a press takes one that nobody holds, else hands it over */
function HeldBy({ K, t }: Of) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    who = INBOX.holder(t),
    team = INBOX.folk(K),
    said = INBOX.held(K, t),
    me = team.find(([id]) => INBOX.isMe(id))?.[0];
  return (
    <>
      <Hit
        label={said}
        className="ib-pk"
        aria-haspopup={who == null ? undefined : "menu"}
        data-ib-held=""
        data-say="inbox:holder"
        data-say-line={said}
        onClick={e => (who == null && me != null ? void INBOX.handOver(K, t, String(me)) : setBy(e.currentTarget))}
      >
        {who == null ? <Icon name="user-plus" size={13} /> : <Mate K={K} who={who} size={20} />}
        <span className="ib-name">{who == null ? "Take it" : INBOX.isMe(who) ? "You" : INBOX.firstOf(K, who)}</span>
        <span className="ib-sr">{said}</span>
      </Hit>
      {by ? (
        <Menu
          by={by}
          label="Held by"
          onClose={() => setBy(null)}
          items={team.map(([id, m]) => ({
            label: INBOX.isMe(id) ? "You" : m.n,
            end: id === who ? <Icon name="check" size={13} /> : undefined,
            run: () => void INBOX.handOver(K, t, String(id)),
            hooks: { "data-ib-to": String(id) }
          }))}
        />
      ) : null}
    </>
  );
}

function Snooze({ K, t }: Of) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    sleeping = asleep(INBOX.entry(t), t.since);
  const at = (label: string, when: string, said: string): Action => ({
    label,
    run: () => INBOX.snooze(K, t, { at: when, said }),
    hooks: { "data-s-snooze": said }
  });
  return (
    <>
      <Button
        kind="icon"
        icon="alarm-clock"
        label="Snooze"
        aria-haspopup="menu"
        data-tip={sleeping ? "Snoozed" : undefined}
        className={sleeping ? "ib-on" : ""}
        onClick={e => setBy(e.currentTarget)}
      />
      {by ? (
        <Menu
          by={by}
          label="Snooze"
          onClose={() => setBy(null)}
          items={
            sleeping
              ? [{ label: "Wake now", run: () => INBOX.snooze(K, t), hooks: { "data-s-wake": "" } }]
              : [
                  at("Tomorrow 09:00", tomorrowAt9(), "tomorrow 09:00"),
                  at("Monday 09:00", mondayAt9(), "Monday 09:00"),
                  at("In a week", inAWeek(), "next week")
                ]
          }
        />
      ) : null}
    </>
  );
}

function More({ K, t }: Of) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    [asks, setAsks] = useState(false),
    c = INBOX.entry(t),
    p = K.P[t.p],
    stops = t.real && !refusedNow(p) ? askedOf(K, p) : null,
    others = INBOX.threadsOf(t.p).filter(x => x.id !== t.id);
  const items: Action[] = [
    ...(INBOX.needOf(t)
      ? [{ label: "Change the need", icon: "briefcase", run: () => INBOX.addTo(K), hooks: { "data-s-add": "" } }]
      : []),
    {
      label: "Mark as unread",
      icon: "mail",
      run: () => INBOX.change(K, t, { unread: true }, "marked as unread.", true)
    },
    {
      label: c.archived ? "Back to the inbox" : "Archive",
      icon: c.archived ? "archive-restore" : "archive",
      run: () => INBOX.archive(K, t),
      hooks: { "data-s-archive": "" }
    },
    ...(INBOX.couldFit(t) && c.status !== "declined"
      ? [
          {
            label: "Not now",
            icon: "x",
            run: () => INBOX.change(K, t, { status: "declined" }, "not now. Nothing was sent."),
            hooks: { "data-s-decline": "" }
          }
        ]
      : []),
    ...others.map((o, i) => ({
      label: `Read ${INBOX.nameOf(K, INBOX.holder(o)) === INBOX.myName(K) ? "your" : "the other"} thread on ${INBOX.CH[o.ch].name}`,
      icon: "columns-2",
      apart: !i,
      run: () => INBOX.set(K, { beside: o.id }),
      hooks: { "data-ib-with": o.id }
    })),
    ...(stops
      ? [{ label: "They asked us to stop writing", icon: "ban", bad: true, apart: true, run: () => setAsks(true) }]
      : [])
  ];
  return (
    <>
      <Button
        kind="icon"
        icon="ellipsis"
        label="More actions"
        aria-haspopup="menu"
        data-ib-more=""
        onClick={e => setBy(e.currentTarget)}
      />
      {by ? <Menu by={by} label="More actions" items={items} onClose={() => setBy(null)} /> : null}
      {asks && stops ? <DoNotWriteWindow K={K} who={stops} r={null} onClose={() => setAsks(false)} /> : null}
    </>
  );
}

/** what to do next on this conversation; once it waits on the other side, today's step no longer stands */
const nextOf = (t: Thread) =>
  INBOX.turnOf(t) === "cand" && t.next[2] === "Today" && !t.fresh ? ["Nothing to answer", "Answered"] : t.next;

function Top({ K, t }: Of) {
  const p = K.P[t.p],
    n = INBOX.needOf(t),
    facts = [K.city(p), yearsSaid(p.years_total)].filter(Boolean).join(", ");
  return (
    <header className="ib-h" data-ib-top="">
      <Button
        kind="icon"
        icon="arrow-left"
        label="Back to the list"
        className="ib-back"
        data-s-list=""
        onClick={() => INBOX.shut(K)}
      />
      <Hit
        label={`Open ${p.name}`}
        className="ib-p"
        aria-expanded={INBOX.Q.prof}
        data-s-prof=""
        onClick={() => INBOX.set(K, { prof: true })}
      >
        <Html html={K.av(p, 56)} />
        <span className="ib-who">
          <b data-ib-name="">
            <span className="ib-nm">{p.short}</span>
            <Icon name="panel-right-open" className="ib-open" />
          </b>
          <small>{p.current}</small>
          <small className="ib-f">
            {facts ? (
              <>
                <span data-say="inbox:facts">{facts}</span>
                {" · "}
              </>
            ) : null}
            <span data-ib-next="" data-say="inbox:nextstep">
              Next step: {nextOf(t).slice(0, 2).join(", ")}
            </span>
          </small>
        </span>
      </Hit>
      <div className="ib-does">
        <Hit
          label={n ? `${n.need}, ${n.client}` : "Add to a need"}
          className="ib-pk ib-need"
          data-ib-chip={n ? "need" : "none"}
          data-say={n ? "inbox:need" : "inbox:noneed"}
          data-say-line={n ? `${n.need}, ${n.client}` : undefined}
          onClick={() => (n ? void O01NEED.open(n.i) : INBOX.addTo(K))}
        >
          {n ? <Logo K={K} n={n} size="xs" /> : <Icon name="plus" size={13} />}
          <span className="ib-label">{n ? n.need : "Add to a need"}</span>
        </Hit>
        <HeldBy key={`held ${t.id}`} K={K} t={t} />
        <Snooze key={`snooze ${t.id}`} K={K} t={t} />
        {INBOX.closed(t) ? (
          <Button icon="rotate-ccw" label="Reopen" data-s-reopen="" onClick={() => INBOX.reopen(K, t)} />
        ) : (
          <Button
            icon="check"
            label="Done"
            data-tip="Done (E)"
            isDisabled={!INBOX.waits(t)}
            data-s-done=""
            onClick={() => INBOX.done(K)}
          />
        )}
        <More key={`more ${t.id}`} K={K} t={t} />
      </div>
    </header>
  );
}

/** only what nothing else on the page says: a snooze, an archive, a refusal, a message that did not go, a holder who left */
const SAID = /^(Snoozed|Archived|Marked done|Not now|Asked not|The last message here)|nobody holds it now/;
const stands = (line: string) =>
  line
    .split(/(?<=\.) /)
    .filter(x => SAID.test(x))
    .join(" ");

function Bar({ K, t }: Of) {
  const c = INBOX.CH[t.ch],
    seq = INBOX.sequenceOf(K, t),
    said = stands(INBOX.stateLine(K, t));
  return (
    <div className={`ib-c ${t.ch}`} data-ib-bar="" data-ib-facts="">
      <span data-ib-channel="">
        <ChannelSign ch={t.ch} />
      </span>
      <b data-say={`inbox:ch-${t.ch}`}>{c.name}</b>
      {seq ? (
        <Hit
          label={seq.name}
          data-say="inbox:sequence"
          className="ib-seq"
          onClick={() => K.go("o01-sequences", `seq=${seq.id}`)}
        >
          <span className="ib-cut">{seq.name}</span>
          <Icon name="arrow-up-right" size={11} />
        </Hit>
      ) : null}
      {said ? (
        <span className="ib-stands" role="status" data-tip={said}>
          {said}
        </span>
      ) : (
        <span className="ib-sp" />
      )}
      <Contacts K={K} t={t} />
      <Meaning said={INBOX.meaning(t)} />
    </div>
  );
}

export function Conversation({ K, t }: Of) {
  const n = INBOX.needOf(t),
    replies = INBOX.entry(t).replies?.length || 0,
    end = useRef<HTMLDivElement>(null),
    at = useRef(0),
    way = useRef(1),
    place = INBOX.listed(K).findIndex(x => x.id === t.id);
  if (place >= 0 && place !== at.current) {
    way.current = place > at.current ? 1 : -1;
    at.current = place;
  }
  useCross(end, t.id, () => way.current);
  /* on a phone it takes the list's place */
  useBack(() => INBOX.shut(K), phone());
  /* a new message, written or received, is in sight */
  // a new message is what starts it
  useLayoutEffect(() => {
    const el = end.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [t.id, replies, t.msgs.length]);
  return (
    <section className="ib-conv" aria-label={`Thread with ${K.P[t.p].short}`} data-ib-conversation="">
      <Top K={K} t={t} />
      <Bar K={K} t={t} />
      <div className="ib-ms" ref={end}>
        {t.msgs.length || replies ? (
          <Letters K={K} t={t} />
        ) : (
          <p className="ib-new" data-ib-new="">
            <Icon name="mail-plus" size={18} />
            <b>
              A new thread on {INBOX.CH[t.ch].name}
              {n ? ` for ${n.need}` : ""}
            </b>
            <span>Write the first message below.</span>
          </p>
        )}
      </div>
      <DoNotWrite key={t.id} K={K} p={K.P[t.p]} className="ib-stop" />
      {refusedNow(K.P[t.p]) ? null : <Composer K={K} t={t} />}
    </section>
  );
}

/** read-only, never merged with the open one */
export function OtherThread({ K, t }: Of) {
  const who = INBOX.holder(t),
    mine = INBOX.isMe(who),
    title = mine ? "Your other thread" : `${who == null ? "Nobody" : INBOX.nameOf(K, who)}'s thread`;
  return (
    <Panel
      className="ib-beside"
      label={`${title}, read beside`}
      title={title}
      sub={`${INBOX.CH[t.ch].name} · ${INBOX.needOf(t)?.need ?? "No need yet"} · ${INBOX.turn(K, t)}`}
      onClose={() => INBOX.set(K, { beside: null })}
      footer={
        <Button
          icon="arrow-left-right"
          label="Open it"
          data-s-main={t.id}
          onClick={() => {
            INBOX.set(K, { beside: null });
            INBOX.go(K, t.id);
          }}
        />
      }
    >
      {t.msgs.length || INBOX.entry(t).replies?.length ? (
        <Letters K={K} t={t} />
      ) : (
        <p className="ib-new">No message yet in this thread</p>
      )}
    </Panel>
  );
}
