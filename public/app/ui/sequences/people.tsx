/* The people of a sequence, each with where they stand; a press opens the person in the app's own panel. */
import { useState } from "react";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Segment } from "../../_kit/react/tabs.tsx";
import { fold } from "../fold.ts";
import { PersonPanel } from "../person/panel.tsx";
import { messagesWith } from "../replies-waiting.ts";
import { O01INBOX } from "../screen-inbox.ts";
import { SEQ } from "../screen-sequences.ts";
import { Pill, Rich } from "./parts.tsx";
import { toSettle } from "./records.ts";
import { Ci } from "./signs.tsx";
import { StopAsk } from "./stop-ask.tsx";
import type { Seq } from "./types.ts";
import "../say/index.ts";
import { whySaid } from "./queue-words.ts";

type Of = { K: App; s: Seq };

/** a step that is never sent again by itself waits for a word: it failed, or it may have gone */
/** the line of one person, opened: each step with its day and state, and the next message as they will get it */
function Steps({ K, s, p }: Of & { p: Person }) {
  const w = SEQ.where(K, s, p),
    run = SEQ.runOf(K, s, p),
    /* also while it waits for an acceptance: what they will get is known before the day is */
    next = !SEQ.stopped(w) && w.done < s.steps.length ? s.steps[w.at] : undefined,
    values = SEQ.valuesFor(K, s, p);
  return (
    <div className="sq-line-more" data-sq-steps="">
      <ol>
        {s.steps.map((x, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
          <li key={i} className={i < w.done ? "done" : i === w.at && !SEQ.stopped(w) ? "now" : ""}>
            <Ci ch={x.ch} small />
            <b>{SEQ.CH[x.ch].l}</b>
            <small>{(!run?.steps?.[i] && SEQ.planned(s, w, i)) || SEQ.sentAt(run?.steps?.[i])}</small>
          </li>
        ))}
      </ol>
      {next ? (
        <div className="sq-nextm" data-sq-nextm="">
          <h4>Next message</h4>
          <div className="o01sq-bubble">
            {next.subj ? (
              <p className="sq-subj">
                <Rich text={next.subj} values={values} />
              </p>
            ) : null}
            <Rich text={next.b} values={values} />
          </div>
          {w.next && w.day ? (
            <small>{SEQ.goesFrom(SEQ.account(SEQ.CH[next.ch].from).name, SEQ.clock(w.next))}</small>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** where a person stands; one the rules of contact keep out is said so, since nothing will leave for them */
function State({ K, s, p, w }: Of & { p: Person; w: ReturnType<typeof SEQ.where> }) {
  const company = SEQ.stopped(w) ? "" : SEQ.keptOf(K, s, p);
  return company ? (
    <span className="sq-tag w" data-tip="The team's rules of contact keep them out: nothing is sent">
      Works at {company}
    </span>
  ) : (
    <Pill of={w} />
  );
}

function Settle({ K, s, p }: Of & { p: Person }) {
  const open = toSettle(SEQ.runOf(K, s, p));
  if (!open) return null;
  return (
    <span className="sq-settle">
      <b>{open.failed ? `Step ${open.i + 1} did not go` : `Did step ${open.i + 1} go?`}</b>
      <small>
        {open.failed
          ? "It is not sent again by itself. Try again once the reason is out of the way."
          : `The messaging service gave no answer, so it is not sent again by itself. Look in the ${SEQ.account(SEQ.CH[s.steps[open.i].ch].from).name} account.`}
      </small>
      {open.failed ? null : <Button label="It went" onClick={() => SEQ.settle(K, p, "went")} />}
      <Button label={open.failed ? "Try again" : "Send it again"} onClick={() => SEQ.settle(K, p, "again")} />
    </span>
  );
}

export function People({ K, s }: Of) {
  const { Q } = SEQ,
    all = SEQ.people(K, s).map(p => ({ p, w: SEQ.where(K, s, p) })),
    [find, setFind] = useState(""),
    [line, setLine] = useState<Person | null>(null),
    [stopping, setStopping] = useState<Person | null>(null),
    words = fold(find).split(/\s+/).filter(Boolean),
    rows = all.filter(
      ({ p, w }) =>
        (Q.filter === "all" || SEQ.FILTERS[Q.filter](w)) &&
        words.every(word => fold(`${p.short} ${p.current ?? ""}`).includes(word))
    ),
    open = K.P[Q.person];
  if (!all.length)
    return (
      <div className="sq-none">
        <b>No one in this sequence yet</b>
        <span>{`Add the selected people of the need.${SEQ.dryRuns() ? " Nothing is sent: dry run." : ""}`}</span>
        {s.state === "archived" ? null : (
          <Button kind="dark" icon="user-plus" label="Add people" onClick={() => SEQ.askPeople(K)} />
        )}
      </div>
    );
  const filters: { id: string; label: string }[] = [
    { id: "all", label: "All" },
    { id: "due", label: "Due today" },
    { id: "wait", label: "Waiting" },
    { id: "stop", label: "Stopped" }
  ];
  return (
    <div className="sq-ppl">
      <div className="sq-ppltop">
        <label className="sq-find">
          <Icon name="search" size={14} />
          <input
            type="search"
            placeholder="Search the people of this sequence"
            aria-label="Search the people of this sequence"
            value={find}
            onChange={e => setFind(e.target.value)}
            data-sq-find=""
          />
        </label>
        <Segment
          label="Which people"
          value={Q.filter}
          items={filters.map(f => ({
            ...f,
            count: all.filter(x => f.id === "all" || SEQ.FILTERS[f.id](x.w)).length,
            hooks: { "data-sq-flt": f.id, "data-say": `sequences:f${f.id}` }
          }))}
          onChange={v => SEQ.pickFilter(K, v)}
        />
      </div>
      <ul>
        {rows.map(({ p, w }) => (
          <li key={p.id ?? p.short} className={line === p ? "on" : ""} data-sq-pp={String(K.idx(p))}>
            <div className="sq-pline">
              <Hit
                label={`Steps of ${p.short}`}
                className="sq-hit"
                aria-expanded={line === p}
                onClick={() => setLine(line === p ? null : p)}
              />
              <Html html={K.av(p, 30)} />
              <span className="sq-who-n">
                <Hit
                  label={p.short}
                  className="sq-person"
                  data-sq-person=""
                  onClick={() => SEQ.pickPerson(K, K.idx(p))}
                >
                  {p.short}
                </Hit>
                <small>{p.current}</small>
              </span>
              <span className="sq-dots">
                {s.steps.map((x, i) => (
                  // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
                  <span key={i} className={i < w.done ? "done" : i === w.at && !SEQ.stopped(w) ? "now" : ""}>
                    <Ci ch={x.ch} small />
                  </span>
                ))}
              </span>
              <span className="sq-state" data-say="sequences:stands" data-say-line={w.st ? whySaid(w.st) : undefined}>
                <State K={K} s={s} p={p} w={w} />
              </span>
              <span className="sq-does">
                {messagesWith(K, K.idx(p)).length ? (
                  <Button
                    kind="icon"
                    small
                    icon="message-circle"
                    label={`Conversation with ${p.short}`}
                    onClick={() => O01INBOX.openWith(K, K.idx(p))}
                  />
                ) : null}
                {SEQ.stopped(w) ? null : (
                  <Button
                    kind="icon"
                    small
                    icon="circle-stop"
                    label={`Stop for ${p.short}`}
                    data-sq-stopp=""
                    onClick={() => setStopping(p)}
                  />
                )}
              </span>
              <Settle K={K} s={s} p={p} />
            </div>
            <div className="sq-fold">
              <div>{line === p ? <Steps K={K} s={s} p={p} /> : null}</div>
            </div>
          </li>
        ))}
      </ul>
      {rows.length ? null : (
        <p className="sq-note">
          {find ? `Nobody here matches “${find}”.` : "Nobody of this sequence stands here now."}
        </p>
      )}
      {stopping ? (
        <StopAsk
          names={[stopping.short]}
          onClose={() => setStopping(null)}
          onStop={() => {
            setStopping(null);
            SEQ.stop(K, stopping);
          }}
        />
      ) : null}
      {open && rows.some(x => x.p === open) ? (
        <PersonPanel
          key={open.id}
          K={K}
          person={open}
          need={s.need}
          nav={{
            at: rows.findIndex(x => x.p === open),
            of: rows.length,
            by: step => {
              const n = rows[rows.findIndex(x => x.p === open) + step];
              if (n) SEQ.pickPerson(K, K.idx(n.p));
            }
          }}
          onClose={() => SEQ.closePerson(K)}
        />
      ) : null}
    </div>
  );
}
