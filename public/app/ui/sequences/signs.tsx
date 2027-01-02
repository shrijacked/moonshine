/* The signs of this screen: a step's channel, the path of a sequence on a line of days, and the mark of what it is for. */

import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Logo } from "../need-parts.tsx";
import { SEQ } from "../screen-sequences.ts";
import { toneOf } from "./funnel.ts";
import type { Step } from "./ready.ts";
import type { Seq } from "./types.ts";
import "../say/index.ts";

/** blue LinkedIn, violet paid message, orange email */
/** `plain`: where the channel's name stands beside the mark, so it needs no card */
export const Ci = ({ ch, small, line, plain }: { ch: string; small?: boolean; line?: string; plain?: boolean }) => (
  <i
    className={`sq-ci ${toneOf(ch)} ${small ? "s" : ""}`}
    data-say={plain ? undefined : `sequences:ch-${ch}`}
    data-say-line={line}
    role="img"
    aria-label={SEQ.CH[ch].l}
  >
    {ch === "msg" ? <b>in</b> : <Icon name={SEQ.CH[ch].ic} size={small ? 12 : 15} />}
  </i>
);

/** the steps on a line of days, with the same scale in all lines */
export function Path({ steps, most }: { steps: Step[]; most: number }) {
  const W = 172;
  let x = -99,
    day = 0;
  const at = steps.map((q, i) => {
    day += i ? q.d || 0 : 0;
    x = Math.max(x + 27, (day / most) * (W - 24));
    return { q, x, day };
  });
  return (
    <span className="sq-path" style={{ width: W }}>
      <u style={{ width: at.at(-1)?.x ?? 0 }} />
      {at.map(({ q, x: left, day: d }, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
        <i key={i} className="sq-at" style={{ left }}>
          <Ci ch={q.ch} small line={`Day ${d}`} />
        </i>
      ))}
    </span>
  );
}

/** the client of the need a sequence is for; a pool of consultants has the sign of people */
export function Mark({ K, s, size = 28 }: { K: App; s: Seq; size?: number }) {
  const n = SEQ.needOf(K, s);
  if (n)
    return (
      <span className="sq-mk" style={{ width: size, height: size }}>
        <Logo K={K} n={n} size="sm" />
      </span>
    );
  return (
    <span className="sq-pool" style={{ width: size, height: size }} data-tip="No client: a pool of consultants">
      <Icon name="users" size={size > 24 ? 15 : 12} />
    </span>
  );
}
export const subOf = (K: App, s: Seq) => {
  const n = SEQ.needOf(K, s);
  return n ? `${n.need}, ${n.client}` : "No client, people to keep";
};
