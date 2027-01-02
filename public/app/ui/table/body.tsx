/* The lines of a table with cells. Only the lines near what is in sight are drawn, between two empty ones that hold the room
   of the others, so a list of a thousand scrolls as a list of fifty. A line draws again only when a value it shows changed. */
import { memo, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { calm, EASE } from "./carry.ts";
import { optionsOfCol } from "./change.ts";
import { Ghosts, useArrivals } from "./coming.tsx";
import { drawValue } from "./draw.tsx";
import type { Col, Id, Model } from "./model.ts";
import type { Draw } from "./table.tsx";

type CellProps = {
  k: string;
  value: string;
  col: string;
  draw(): ReactNode;
  /** the explained word of this cell, with the line's own fact */
  said?: { say: string; line: string } | undefined;
};
/** a cell draws again only when what it shows changed; then it lights up once */
const Cell = memo(
  function Cell({ value, col, draw, said }: CellProps) {
    const box = useRef<HTMLTableCellElement>(null),
      was = useRef(value);
    useLayoutEffect(() => {
      if (was.current === value) return;
      was.current = value;
      if (!calm()) box.current?.animate([{ backgroundColor: "#d9e5ff" }, {}], { duration: 620 });
    }, [value]);
    return (
      <td ref={box} data-mt-cell={col} data-say={said?.say} data-say-line={said?.line}>
        {draw()}
      </td>
    );
  },
  (a, b) => a.k === b.k && a.col === b.col && a.said?.line === b.said?.line && a.said?.say === b.said?.say
);

type RowProps = {
  /** what the line shows, as one text */
  sig: string;
  ticked: boolean;
  cls: string;
  rank: number;
  body(): ReactNode;
};
/** a line draws again only when something it shows changed, and then only the cell of that value */
const Row = memo(
  function Row({ body }: RowProps) {
    return body();
  },
  (a, b) => a.sig === b.sig && a.ticked === b.ticked && a.cls === b.cls && a.rank === b.rank
);

/** how many lines the window can show under the head of the page, and four more; 12 when its height is not known */
export const firstLines = (line: number) => (innerHeight ? Math.max(1, Math.ceil((innerHeight - 224) / line)) + 4 : 12);
/** lines drawn over and under what is in sight, and how near their end a scroll comes before new ones are drawn */
const OVER = 10,
  NEAR = 4;

type Item<R> = { g: string; r?: R };
/** what the table's gestures ask of the lines */
export type Lines = {
  /** how far down the scrolled table a line stands, and how high it is; null when it is not of this list */
  place(id: Id): { top: number; height: number } | null;
  /** draws the lines the scroll is at, at once */
  refresh(): void;
};
type Props<R> = {
  T: Model<R>;
  now: ReturnType<Model<R>["look"]>;
  draw: Draw<R>;
  cols: Col<R>[];
  words: string[];
  open?: Id | null;
  roll?: (rows: R[]) => ReactNode;
  lineClass?: (r: R) => string;
  box: { current: HTMLDivElement | null };
  lines: { current: Lines | null };
  /** lines are on their way: at most how many in all */
  coming?: number;
  /** the table is still read: how many lines it had the last time */
  first?: number;
  /** called after each drawing: the choice is painted again, and new columns open */
  drawn(): void;
};

export function Body<R>({
  T,
  now,
  draw,
  cols,
  words,
  open,
  roll,
  lineClass,
  box,
  lines,
  coming,
  first,
  drawn
}: Props<R>) {
  const S = T.state,
    [high, setHigh] = useState({ line: S.den ? 32 : 44, head: 33 }),
    /* the first picture holds only what the window can show; the lines around it come after it */
    [range, setRange] = useState(() => ({ from: 0, to: firstLines(S.den ? 32 : 44) })),
    painted = useRef(false);
  const logo = !["person", "member"].includes(T.spec.noun[0]);
  const items: Item<R>[] = now.groupCol
    ? [...now.groups].flatMap(([g, rs]) => [{ g }, ...(S.coll.has(g) ? [] : rs.map(r => ({ g, r })))])
    : now.rows.map(r => ({ g: "", r }));
  const tops = [0];
  for (const it of items) tops.push(tops[tops.length - 1] + (it.r === undefined ? high.head : high.line));
  const fresh = useArrivals(
    now.rows.map(r => String(T.spec.key(r))),
    coming !== undefined
  );
  const from = Math.min(range.from, Math.max(0, items.length - 1)),
    to = Math.min(range.to, items.length);

  /** the items a scroll shows */
  const sight = () => {
    const el = box.current;
    if (!el) return { a: 0, b: 30 };
    const at = Math.max(0, el.scrollTop - 34),
      find = (y: number) => {
        let lo = 0,
          hi = items.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (tops[mid + 1] <= y) lo = mid + 1;
          else hi = mid;
        }
        return lo;
      };
    return { a: find(at), b: find(at + (el.clientHeight || 600)) + 1 };
  };
  const newest = useRef({ sight, count: items.length, T, range });
  newest.current = { sight, count: items.length, T, range: { from, to } };
  const follow = useRef(() => {
    if (!painted.current) return;
    const n = newest.current,
      { a, b } = n.sight();
    if (n.T.spec.remote && b > n.count - 2 * OVER) n.T.spec.remote.more();
    if (a - NEAR >= n.range.from && b + NEAR <= n.range.to) return;
    const next = { from: Math.max(0, a - OVER), to: Math.min(n.count, b + OVER) };
    if (next.from !== n.range.from || next.to !== n.range.to) flushSync(() => setRange(next));
  });
  /* after the first picture */
  useEffect(() => {
    let later: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      later = setTimeout(() => {
        painted.current = true;
        follow.current();
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
    };
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const scrolled = () => follow.current();
    el.addEventListener("scroll", scrolled, { passive: true });
    const seen = new ResizeObserver(scrolled);
    seen.observe(el);
    return () => {
      el.removeEventListener("scroll", scrolled);
      seen.disconnect();
    };
  }, [box]);

  lines.current = {
    place(id) {
      const i = items.findIndex(it => it.r !== undefined && T.spec.key(it.r) === id);
      return i < 0 ? null : { top: tops[i] + 34, height: high.line };
    },
    refresh: () => follow.current()
  };

  /* the heights the lines have; lines that changed places glide to the new ones */
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const line = el.querySelector<HTMLElement>("tbody tr[data-mt-line]")?.offsetHeight,
      head = el.querySelector<HTMLElement>("tbody tr[data-mt-group]")?.offsetHeight;
    if ((line && line !== high.line) || (head && head !== high.head))
      setHigh({ line: line || high.line, head: head || high.head });
    const next = new Map<string, number>(),
      still = calm();
    for (const tr of el.querySelectorAll<HTMLElement>("tbody tr[data-mt-line]")) {
      const key = tr.dataset.tRow ?? "",
        y = tr.offsetTop,
        was = places.current.get(key);
      next.set(key, y);
      const seen = y - el.scrollTop > -60 && y - el.scrollTop < el.clientHeight + 60;
      if (!still && seen && was !== undefined && Math.abs(was - y) > 1)
        tr.animate([{ transform: `translateY(${was - y}px)` }, { transform: "none" }], { duration: 300, easing: EASE });
    }
    places.current = next;
    drawn();
  });
  useLayoutEffect(() => follow.current());

  const layout = `${cols.map(c => `${c.id}:${c.l}`).join()}|${S.den}|${words.join()}`,
    line = (r: R, g: string) => {
      const id = T.spec.key(r),
        keys = cols.map(c => `${JSON.stringify(c.v(r) ?? null)}|${words.join()}|${S.den}|${(S.wd[c.id] ?? c.w) > 280}`),
        rank = now.rank.get(id) ?? 0,
        ticked = S.tick.has(id),
        turn = fresh.get(String(id)),
        cls = `${open === id ? "on" : ""} ${lineClass?.(r) ?? ""}${turn === undefined ? "" : " mt-in"}`;
      return (
        <Row
          key={id}
          rank={rank}
          sig={`${g}|${layout}|${keys.join()}|${T.spec.name.v(r)}|${T.spec.name.q?.(r) ?? ""}`}
          ticked={ticked}
          cls={cls}
          body={() => (
            <tr
              className={cls}
              style={turn === undefined ? undefined : { "--turn": turn }}
              data-t-row={String(id)}
              data-mt-line=""
              data-mt-in={g}
            >
              <td className="mt-nm">
                <span>
                  <Hit label="Select the line" className="mt-tick" aria-pressed={ticked} data-mt-tick="">
                    <Icon name="check" size={11} />
                  </Hit>
                  {draw.name(r, rank)}
                  <Hit label="Open" className="mt-open" data-mt-open="" data-tip="Open" tabIndex={-1}>
                    <Icon name="maximize-2" size={13} />
                  </Hit>
                </span>
              </td>
              {cols.map((c, i) => (
                <Cell
                  key={c.id}
                  col={c.id}
                  k={keys[i]}
                  value={JSON.stringify([c.v(r) ?? null, c.sayCell?.(r)])}
                  said={c.sayCell?.(r)}
                  draw={() => draw.cell?.(c, r) ?? drawValue(c.kind, c.v(r), optionsOfCol(c), words)}
                />
              ))}
              <td className="mt-z" />
            </tr>
          )}
        />
      );
    };
  const head = (k: string) => {
    const rs = now.groups.get(k) ?? [],
      folded = S.coll.has(k);
    return (
      <tr key={`g:${k}`} className="mt-group" data-mt-group={k} data-t-gh={k}>
        <td colSpan={cols.length + 2}>
          <span>
            <Hit data-mt-fold={k} aria-expanded={!folded} label={`${folded ? "Open" : "Fold"} the group`}>
              <Icon name={folded ? "chevron-right" : "chevron-down"} />
            </Hit>
            <Hit
              className="mt-tick"
              aria-pressed={rs.length > 0 && rs.every(r => S.tick.has(T.spec.key(r)))}
              label="Select the group"
              data-mt-gsel={k}
            >
              <Icon name="check" size={11} />
            </Hit>
            {(now.groupCol && draw.value?.(now.groupCol, k)) ?? <b>{k || `No ${now.groupCol?.l.toLowerCase()}`}</b>}
            <small>{T.many(now.sizeOf(k))}</small>
            {rs.length ? roll?.(rs) : null}
          </span>
        </td>
      </tr>
    );
  };
  const space = (key: string, height: number) =>
    height > 0 ? (
      <tr key={key} className="mt-space">
        <td colSpan={cols.length + 2} style={{ height }} />
      </tr>
    ) : null;
  /* the head of the group the first drawn line is in stays drawn above the room, so that it stays at the top */
  const above = from > 0 && now.groupCol && items[from]?.r !== undefined ? items[from].g : null,
    over = tops[from] - (above === null ? 0 : high.head);
  /* the cells are one stop of Tab; the arrows move inside them */
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the grid takes the arrows and the typing */}
      <tbody tabIndex={0}>
        {above === null ? null : head(above)}
        {space("over", over)}
        {items.slice(from, to).map(it => (it.r === undefined ? head(it.g) : line(it.r, it.g)))}
        {space("under", tops[items.length] - tops[to])}
      </tbody>
      {first ? (
        <tbody aria-hidden="true">
          <Ghosts cols={cols.length} left={first} first logo={logo} />
        </tbody>
      ) : coming === undefined || now.groupCol ? null : (
        <tbody aria-hidden="true">
          <Ghosts cols={cols.length} left={coming - items.length} logo={logo} />
        </tbody>
      )}
    </>
  );
}
