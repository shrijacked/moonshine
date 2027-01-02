/* What the cells of the needs table draw. model.ts holds the columns and views. */
import type { Need } from "../../../../src/screen-types.ts";
import { Faces } from "../../_kit/react/kit.tsx";
import { Logo } from "../need-parts.tsx";
import type { Col } from "../table/model.ts";
import { APPWORDS } from "../words.ts";
import { Weeks } from "./cover.tsx";
import { closesSaid, counts, here, leftOf, owners, stateOf, weeks } from "./model.ts";

/** how many went on at each of the six steps, as six bars */
export function Steps({ n }: { n: Need }) {
  const c = counts(n),
    top = Math.max(1, c[0]);
  return (
    <span className="o01nl-fu" role="img" aria-label={c.map((v, i) => `${APPWORDS.short(i)} ${v}`).join(", ")}>
      {c.map((v, i) => (
        <i
          // oxlint-disable-next-line react/no-array-index-key -- the six steps, always in this order
          key={i}
          data-tip={`${APPWORDS.short(i)} ${v}`}
          style={{ height: `${Math.max(8, (v / top) * 100)}%` }}
        />
      ))}
    </span>
  );
}

export const drawCell = (c: Col<Need>, n: Need) => {
  switch (c.id) {
    case "co":
      return (
        <span className="o01nl-co">
          <Logo K={here().K} n={n} size="xs" />
          <span data-tip={n.client}>{n.client || "No client"}</span>
        </span>
      );
    case "fun":
      return <Steps n={n} />;
    case "rev":
    case "rep":
    case "sub": {
      const v = Number(c.v(n));
      return <span className={`num ${v ? "" : "z"}`}>{v}</span>;
    }
    case "wks": {
      const by = weeks(n),
        now = by.at(-1) ?? 0;
      return (
        <span className="o01nl-ew">
          <Weeks by={by} height={20} />
          {now ? <small>+{now}</small> : null}
        </span>
      );
    }
    case "own":
      return <Faces who={owners(n)} size={20} />;
    case "end": {
      const d = leftOf(n);
      if (!n.closes) return <span />;
      return (
        <span className="o01nl-2">
          {closesSaid(n)}
          <small className={d != null && d <= 10 ? "w" : ""}>
            {d == null ? "Closed" : d < 0 ? `${-d} days late` : `${d} days left`}
          </small>
        </span>
      );
    }
    case "days": {
      const d = leftOf(n);
      return d == null ? <span /> : <span className="num">{d}</span>;
    }
    case "st": {
      const s = stateOf(n);
      return <span className={`ms-tag ${s === "Open" ? "blue" : "grey"}`}>{s}</span>;
    }
  }
  return undefined;
};
