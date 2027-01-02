/* What the parts of the Sequences screen share: a text with its variables, a step's channel, a state and a list of steps. */

import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import type { ReactNode } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Logo } from "../need-parts.tsx";
import { SEQ } from "../screen-sequences.ts";
import { APPSERVICE } from "../words.ts";
import { whySaid } from "./queue-words.ts";
import type { Step } from "./ready.ts";
import type { Said, Seq } from "./types.ts";
import "../say/index.ts";

/** where the value of a variable is read from */
const fromWhere = (k: string) =>
  k === "title"
    ? "from the need"
    : k === "sector"
      ? "from the client's company in the CRM"
      : k === "me"
        ? "from the account that sends"
        : `from the ${APPSERVICE.networkName} profile`;

/** A message with its variables in blue, or filled for one person: a value the profile does not have is said as missing. */
export const Rich = ({ text, values }: { text: string | undefined; values?: { [variable: string]: string } }) =>
  (text || "").split(/(\{\w+\})/).map((part, i) => {
    const k = part.slice(1, -1),
      name = part.startsWith("{") ? SEQ.VARS[k] : "";
    if (!name) return part;
    return (
      <span
        // oxlint-disable-next-line react/no-array-index-key -- the parts of a text have no other name than their place
        key={i}
        className={values ? (values[k] ? "o01sq-val" : "o01sq-val miss") : "o01sq-var"}
        data-say="sequences:variable"
        data-tip={
          values
            ? values[k]
              ? `${name}, ${fromWhere(k)}`
              : k === "sector"
                ? `${name} is read from the CRM when it goes`
                : `${name} is not on the profile`
            : null
        }
      >
        {values ? values[k] || `${name} missing` : name}
      </span>
    );
  });

const TONE: { [tone: string]: BadgeVariant } = {
  bad: "error",
  good: "success",
  warn: "warning",
  info: "info",
  mute: "neutral"
};
export const Pill = ({ of: { st, tone, ic }, why }: { of: Said; why?: string }) => (
  <Badge
    variant={TONE[tone]}
    label={whySaid(st)}
    icon={ic === "live" ? <i className="live" /> : <Icon name={ic} size={12} />}
    data-tip={why ? whySaid(why) : why}
  />
);
export const State = ({ s }: { s: Seq }) => {
  const said = SEQ.stateOf(s);
  return <Pill of={said} why={said.why} />;
};
/** the need the sequence is for was closed */
export function Closed({ K, s }: { K: App; s: Seq }) {
  const c = SEQ.needClosed(K, s);
  return c ? (
    <Badge className={c.tone === "ink" ? "ms-ink" : ""} label={`Need closed · ${c.text}`} data-sq-closed="" />
  ) : null;
}

export function Mark({ K, s, size }: { K: App; s: Seq; size: "sm" | "lg" | "" }) {
  const n = SEQ.needOf(K, s);
  if (n) return <Logo K={K} n={n} size={size} />;
  return (
    <span className={`tile ${size} t-soft`} data-tip="No client: a pool of consultants">
      <Icon name="users" size={size === "sm" ? 14 : 16} />
    </span>
  );
}
export const forWhom = (K: App, s: Seq, team = false) => {
  const n = SEQ.needOf(K, s);
  return n
    ? [n.need, n.client, team ? n.clientTeam : ""].filter(Boolean).join(" · ")
    : "No client · pool of consultants";
};

export const Channel = ({ ch, size = 14 }: { ch: string; size?: number }) => (
  <span className="o01sq-ch" data-say={`sequences:ch-${ch}`}>
    <Icon name={SEQ.CH[ch].ic} size={size} />
  </span>
);
/** the steps in one line: each channel, and the days between two */
export const Chain = ({ steps }: { steps: Step[] }) => (
  <span className="o01sq-chain">
    {steps.map((x, i) => (
      // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
      <span key={i}>
        {i ? <em className="num">{x.d}d</em> : null}
        <Channel ch={x.ch} />
      </span>
    ))}
  </span>
);
export const length = (of: Pick<Seq, "steps">) =>
  `${of.steps.length} step${of.steps.length === 1 ? "" : "s"} · ${SEQ.dayAt(of)} days`;

/** The steps under each other on a line, each with what `say` gives it. */
export const Line = (props: {
  steps: Step[];
  say: (x: Step, i: number) => { title: string; text: ReactNode; done?: boolean; now?: boolean };
  /** two lines of each text at most */
  short?: boolean;
  children?: ReactNode;
}) => (
  <ol className={`o01sq-line ${props.short ? "short" : ""}`}>
    {props.steps.map((x, i) => {
      const { title, text, done, now } = props.say(x, i);
      return (
        // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
        <li key={i} className={done ? "done" : now ? "now" : ""}>
          <Channel ch={x.ch} />
          <div>
            <b>{title}</b>
            <small>{text}</small>
          </div>
        </li>
      );
    })}
    {props.children}
  </ol>
);
/** the steps with their day and the first line of their text that says something */
export const Outline = ({ of, children }: { of: Pick<Seq, "steps">; children?: ReactNode }) => (
  <Line
    short
    steps={of.steps}
    say={(x, i) => ({ title: `Day ${SEQ.dayAt(of, i)} · ${SEQ.CH[x.ch].l}`, text: <Rich text={SEQ.gist(x.b)} /> })}
  >
    {children}
  </Line>
);
