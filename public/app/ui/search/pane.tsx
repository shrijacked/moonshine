/* The body of the search window: the ways to search at the top left, the way in hand under them, and at the right who it finds. The window
   over a page (window.tsx, ways.tsx) draw the same one. */
import "../say/index.ts";
import { DefaultPlace } from "../searches/default-place.tsx";
import type { ReactNode } from "react";
import type { App, SearchField } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { WaitingWord } from "../waiting.tsx";
import { APPSERVICE } from "../words.ts";
import { type Count, useCount, useCrmCount } from "./count.ts";
import { data, fmt } from "./state.ts";
import "./window.css";

export type Way = "manual" | "say" | "similar" | "boolean";
const WAY: [Way, string, string][] = [
  ["manual", "Criteria", "sliders-horizontal"],
  ["say", "Describe", "message-square-text"],
  ["similar", "Similar people", "users-round"],
  ["boolean", "Boolean", "braces"]
];

export function Ways(props: { way: Way; of: Way[]; pick: (w: Way) => void }) {
  return (
    <div className="sw-ways" role="radiogroup" aria-label="Way to search">
      {WAY.filter(([id]) => props.of.includes(id)).map(([id, label, icon]) => (
        <Hit
          key={id}
          label={label}
          role="radio"
          aria-checked={props.way === id}
          data-s-way={id}
          onClick={() => props.pick(id)}
        >
          <Icon name={icon} size={13} />
          <span data-say={`search:${id}`}>{label}</span>
        </Hit>
      ))}
    </div>
  );
}

/** who this finds: the number, and in the sample how it splits over the sources */
export function Who(props: { K: App; count: Count; sources: Set<string>; crm?: number | null; place?: ReactNode }) {
  const { K, count, sources } = props;
  const X = data(K),
    /* the sources are the CRM and the people search */
    held = sources.has("CRM"),
    web = [...sources].some(s => s !== "CRM"),
    split = !X.real && count.n != null && web && held,
    crm = Math.round((count.n ?? 0) * 0.075),
    share = web ? (held ? 1 : 0.925) : held ? 0.075 : 0,
    n = count.n == null ? null : X.real ? count.n : Math.round(count.n * share);
  return (
    <section className="sw-who">
      <h3 data-say="search:who">Who this finds</h3>
      {props.place}
      {n == null ? (
        <p className="sw-none">
          {count.reading ? <WaitingWord label="Counting" /> : count.said || "Set a field to see how many people fit"}
        </p>
      ) : (
        <p className="sw-n">
          <b className="num" data-s-count="">
            {fmt(n)}
          </b>
          <span className="sw-unit">{n === 1 ? "person" : "people"}</span>
        </p>
      )}
      {props.crm != null && sources.has("CRM") ? (
        <p className="sw-none" data-s-count-crm="">
          {fmt(props.crm)} in your CRM
        </p>
      ) : null}
      {split ? (
        <dl className="sw-split">
          <dt>{APPSERVICE.search}</dt>
          <dd className="num">{fmt((count.n ?? 0) - crm)}</dd>
          <dt>CRM</dt>
          <dd className="num">{fmt(crm)}</dd>
        </dl>
      ) : null}
    </section>
  );
}

export function Counted(props: { K: App; groups: SearchField[]; sources: Set<string> }) {
  const X = data(props.K),
    count = useCount(X, props.groups),
    crm = useCrmCount(X, props.groups);
  return (
    <Who
      K={props.K}
      count={count}
      sources={props.sources}
      crm={crm}
      place={<DefaultPlace of={{ crit: props.groups, needPlace: X.open?.place ?? "" }} />}
    />
  );
}

export const Pane = ({ main, side }: { main: ReactNode; side: ReactNode }) => (
  <div className="sw-body">
    <div className="sw-main">{main}</div>
    <aside className="sw-side" aria-label="Who this finds">
      {side}
    </aside>
  </div>
);
