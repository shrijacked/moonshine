/* One message of the queue at the side, as the person gets it, with its place in the sequence. */
import { useEffect } from "react";
import type { QueueItem } from "../../../../src/contracts/sequence-queue.ts";
import type { App } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Html } from "../../_kit/react/kit.tsx";
import { Panel } from "../../_kit/react/panel.tsx";
import { addressOf } from "../person/address.ts";
import { SEQ } from "../screen-sequences.ts";
import { openDuplicates } from "./duplicates.ts";
import { toneOf } from "./funnel.ts";
import { type QueueDoes, senderOf } from "./queue.tsx";
import { keyOf } from "./queue-data.ts";
import { dayName, twinSaid, unsent, whySaid } from "./queue-words.ts";
import { Ci } from "./signs.tsx";

export function MessagePanel(props: {
  K: App;
  item: QueueItem;
  items: QueueItem[];
  today: string;
  does: QueueDoes;
  go(x: QueueItem): void;
  onClose(): void;
}) {
  const { K, item: x, items, does } = props,
    p = SEQ.personOf(K, x.person),
    s = SEQ.Q.seqs?.find(q => q.id === x.seq),
    at = items.findIndex(y => keyOf(y) === keyOf(x)),
    move = (by: number) => {
      const n = items[at + by];
      if (n) props.go(n);
    };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      move(by);
    };
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  });
  const run = p && s ? SEQ.runOf(K, s, p) : undefined,
    day = dayName(x.day, props.today);
  return (
    <Panel
      label="Message"
      className="sq-panel"
      mark={p ? <Html html={K.av(p, 44)} /> : null}
      title={p ? p.short : x.name}
      sub={p?.current ?? ""}
      end={
        <>
          <small className="sq-of num">
            {at + 1} of {items.length}
          </small>
          {p ? (
            <Button
              kind="icon"
              small
              icon="maximize-2"
              label="Open the full profile"
              data-go="o01-person"
              data-arg={addressOf(p)}
            />
          ) : null}
          <Button
            kind="icon"
            small
            icon="chevron-up"
            label="Message before"
            isDisabled={at < 1}
            onClick={() => move(-1)}
          />
          <Button
            kind="icon"
            small
            icon="chevron-down"
            label="Next message"
            isDisabled={at >= items.length - 1}
            onClick={() => move(1)}
          />
        </>
      }
      onClose={props.onClose}
      footer={
        <>
          <Button icon="circle-stop" label="Stop" data-sq-stop="" onClick={() => does.stop([x])} />
          <Button icon="clock" label="Later" data-sq-later="" onClick={() => void does.later([x])} />
          <Button icon="pencil" label="Change" data-sq-change="" onClick={() => does.change(x)} />
          <Button
            kind="dark"
            className="sq-right"
            icon="check"
            label={x.checked ? "Checked" : "Looks right"}
            data-sq-right=""
            onClick={() => {
              void does.check([x], true);
              const next = [...items.slice(at + 1), ...items.slice(0, at)].find(
                y => y.day === props.today && !y.checked
              );
              if (next) props.go(next);
              else {
                props.onClose();
                K.toast("All of today is checked");
              }
            }}
          />
        </>
      }
    >
      <div className={`sq-when ${toneOf(x.ch)}`}>
        <Ci ch={x.ch} />
        <span>
          <b>{SEQ.CH[x.ch].l}</b>
          <small>
            {day}, from {senderOf(K, x)}
          </small>
        </span>
      </div>
      {x.why ? (
        <p className="sq-why">
          {whySaid(x.why).replace(/^./, c => c.toUpperCase())}
          {twinSaid(x.why) ? (
            <Button label="Open duplicates" data-sq-dups="" onClick={() => openDuplicates(K)} />
          ) : null}
          {unsent(x.why) ? <Button label="Open the sequence" data-sq-unsent="" onClick={() => does.change(x)} /> : null}
        </p>
      ) : null}
      <div className="sq-bubble">
        {x.subject ? <b>{x.subject}</b> : null}
        {x.text || (x.ch === "inv" ? "An invitation with no note." : "A value of this person is missing.")}
      </div>
      {s ? (
        <div className="sq-ol">
          <h4>{s.name}</h4>
          <ol>
            {s.steps.map((q, j) => (
              // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
              <li key={j} className={j < x.step ? "done" : j === x.step ? "now" : ""}>
                <Ci ch={q.ch} small />
                <b>{SEQ.CH[q.ch].l}</b>
                <small>
                  {j < x.step
                    ? run?.steps?.[j]?.on
                      ? new Date(run.steps[j].on ?? "").toLocaleDateString("en-GB", { day: "numeric", month: "short" })
                      : "Done"
                    : j === x.step
                      ? day
                      : `${q.d} days later`}
                </small>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </Panel>
  );
}
