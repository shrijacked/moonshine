/* A table whose cells are selected and edited (spec.cells). This file draws it, and only what changed is drawn again: a line
   draws again when a value it shows changed, and then only the cell of that value. The selection is painted on the cells
   without a drawing. gestures.ts holds what the hand and the keys do. */
import "../say/index.ts";
import { ExportButton } from "./export.tsx";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { App } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Segment } from "../../_kit/react/tabs.tsx";
import { fold } from "../fold.ts";
import { ViewTabs } from "../views/tabs.tsx";
import { keepShape, type Shape, shapeOf } from "../shape.ts";
import { WaitingCount } from "../waiting.tsx";
import { SearchBox } from "./barline.tsx";
import { Body, firstLines, type Lines } from "./body.tsx";
import { calm } from "./carry.ts";
import { type Editing, Editor } from "./editor.tsx";
import { Find, tagSaid } from "./find.tsx";
import { type Grip, gestures } from "./gestures.ts";
import { isTotal, TOTALS, total } from "./kinds.ts";
import { Menus, type Open } from "./menus.tsx";
import type { Col, Id, Model } from "./model.ts";
import type { Draw } from "./table.tsx";
import { useWidths } from "./widths.ts";
import "./grid.css";

type Look<R> = ReturnType<Model<R>["look"]>;
export type GridProps<R> = {
  K: App;
  T: Model<R>;
  now: Look<R>;
  draw: Draw<R>;
  open?: Id | null;
  roll?: (rows: R[]) => ReactNode;
  lineClass?: (r: R) => string;
  /** what the page adds after the count */
  top?: ReactNode;
  /** what the page puts between the views and the search */
  between?: ReactNode;
  /** what the page adds at the end of the tools */
  tools?: ReactNode;
  /** what stands in place of the lines when there are none, for a reason of the page's own */
  none?: ReactNode;
  /** the place in the page's head: with it the controls stand there on one line, not over the lines */
  bar?: HTMLElement | null;
  /** the columns that have a pill: a filter on one of them does not open the search field */
  pilled?: string[];
  /** the page's filters, as pills after the view */
  pills?: ReactNode;
  /** the search is a button until it is pressed, where the controls stand over the lines */
  fold?: boolean;
  /** the lines are still read */
  waiting?: boolean;
  /** lines are on their way, such as the people of a search that runs: at most how many in all */
  coming?: number;
  /** a narrow screen shows cards in place of the lines */
  phone?: boolean;
  cards?: ReactNode;
};

/** the words the search marks in the cells */
export const wordsOf = (q: string) =>
  fold(q)
    .split(/[\s,]+/)
    .filter(w => w.length > 1);

/** nothing matches: which filter to drop */
/** the narrowest the empty end of a line is: the + stands in it */
const END = 36;

function Empty<R>({ T, now }: { T: Model<R>; now: Look<R> }) {
  const S = T.state,
    [one, many] = T.spec.noun;
  /* nothing but the view itself narrows the list: it says what the view is, never that filters are on */
  if (!S.q && S.f.every(f => T.ofView(f))) {
    const first = T.spec.views[0],
      view = S.saved.find(v => v.id === S.view);
    return (
      <div className="mt-empty" data-t-none="">
        <b>{S.view === first.id || !view ? `No ${one} yet` : `No ${one} in “${view.name}”`}</b>
        {S.view === first.id ? null : (
          <span>
            <Hit label={`Show all ${many}`} className="mt-drop" data-mt-all-views="" onClick={() => T.view(first.id)}>
              Show all {many}
            </Hit>
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="mt-empty" data-t-none="">
      <b>{S.q ? `Nothing for “${S.q}”` : "The filters leave nothing"}</b>
      <p>
        In the {now.total.toLocaleString("en-GB")} {now.total === 1 ? one : many} of this list.
      </p>
      <span>
        {S.f.map((f, i) => {
          if (T.ofView(f)) return null;
          const x = tagSaid(T.cols(), f, T.spec.name.l);
          return (
            <Hit
              key={`${f.c}:${f.op}`}
              label={`Drop ${x.col}: ${x.said}`}
              className="mt-drop"
              data-mt-drop={i}
              onClick={() => T.dropFilter(i)}
            >
              Drop {x.col}: {x.said}
            </Hit>
          );
        })}
        <Hit label="Clear the search and filters" className="mt-drop" data-t-reset="" onClick={T.clear}>
          Clear the search and filters
        </Hit>
      </span>
    </div>
  );
}

export function Grid<R>(p: GridProps<R>) {
  const { T, now, draw } = p,
    S = T.state,
    carded = !!p.phone || T.layout() === "cards",
    box = useRef<HTMLDivElement>(null),
    card = useRef<HTMLDivElement>(null),
    count = useRef<HTMLSpanElement>(null),
    [menu, setMenu] = useState<Open | null>(null),
    [edit, setEdit] = useState<Editing | null>(null),
    [said, setSaid] = useState<{ words: string; n: number } | null>(null),
    [wide, setWide] = useState(0),
    words = wordsOf(S.q),
    /* while it is read, the table stands as it did the last time: its lines, its columns and, in a window as wide, their widths */
    was = p.waiting ? shapeOf(T.spec.id) : null,
    first = p.waiting ? Math.max(1, Math.min(was?.lines ?? 8, firstLines(S.den ? 32 : 44))) : 0,
    had = was?.cols ?? {},
    cols = was?.cols ? now.vis.filter(c => had[c.id]) : now.vis,
    auto = {
      ...(was?.wide === wide ? had : null),
      ...useWidths(box, cols, S.wd, wide, now.rows.length, T.spec.name.w)
    },
    set = [S.wd.name ?? auto.name ?? T.spec.name.w, ...cols.map(c => S.wd[c.id] ?? auto[c.id] ?? c.w)],
    /* the column that grows takes the room that is left, until the person gives it a width */
    grows = cols.findIndex(c => c.grow && S.wd[c.id] === undefined),
    slack = grows < 0 ? 0 : Math.max(0, wide - set.reduce((a, b) => a + b, 0)),
    widths = set.map((w, i) => (i === grows + 1 && grows >= 0 ? w + slack : w)),
    used = widths.reduce((a, b) => a + b, 0),
    /* the empty room after the last column; the + of a new column has its own place beside the lines */
    rest = Math.max(0, wide - used) + END,
    groups = now.groupCol ? [...now.groups] : null,
    flat = groups ? groups.flatMap(([k, rs]) => (S.coll.has(k) ? [] : rs)) : now.rows,
    ids = flat.map(T.spec.key),
    lines = useRef<Lines | null>(null);

  /* what the hand and the keys reach: the newest of everything, through one object that stays */
  const grip = useRef<Grip<R> | null>(null);
  const live = {
    T,
    cols,
    ids,
    all: flat,
    found: now.found,
    lines: () => lines.current,
    box: () => box.current,
    count: () => count.current,
    menu: setMenu,
    edit: setEdit,
    say: (words: string) => setSaid(s => ({ words, n: (s?.n ?? 0) + 1 })),
    tell: (words: string) => p.K.toast(words)
  };
  if (grip.current) Object.assign(grip.current.live, live);
  else grip.current = gestures<R>(live);
  const g = grip.current;

  useEffect(() => (box.current ? g.listen(box.current) : undefined), [g]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    /* less the place of the + at the end of the heads. Once before the first picture, or the columns would move after it */
    const measure = () => setWide(Math.max(0, el.clientWidth - END)),
      seen = new ResizeObserver(measure);
    measure();
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  /* how it looks now, for the next time it is read; a search shows only a part of the list */
  const heads = ["name", ...cols.map(c => c.id)],
    looks: Shape | null =
      p.waiting || p.coming || S.q
        ? null
        : {
            lines: flat.length + (groups?.length ?? 0),
            all: now.found,
            ...(wide && flat.length ? { wide, cols: Object.fromEntries(heads.map((id, i) => [id, widths[i]])) } : null)
          };
  // biome-ignore lint/correctness/useExhaustiveDependencies: kept again when one of its numbers changed
  useEffect(() => {
    if (looks) keepShape(T.spec.id, { ...looks, high: card.current?.querySelector("li")?.offsetHeight });
  }, [JSON.stringify(looks), T]);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), 4200);
    return () => clearTimeout(t);
  }, [said]);
  useLayoutEffect(() => g.paint());
  /* a column that was added opens from nothing */
  const shown = useRef("");
  useLayoutEffect(() => {
    const now = cols.map(c => c.id),
      before = shown.current ? shown.current.split("|") : null,
      fresh = before && !calm() ? now.filter(id => !before.includes(id)) : [];
    shown.current = p.waiting ? "" : now.join("|");
    if (fresh.length === 1) g.open(fresh[0]);
  });

  /* the columns frozen beside the name */
  let left = widths[0],
    css = "";
  for (let i = 0; i < Math.min(S.pin, cols.length); i++) {
    css += `.mt tr>:nth-child(${i + 2}){position:sticky;left:${left}px;z-index:2}.mt thead tr>:nth-child(${i + 2}),.mt tfoot tr>:nth-child(${i + 2}){z-index:5}`;
    left += widths[i + 1];
  }
  css += `.mt tr>:nth-child(${Math.min(S.pin, cols.length) + 1}):after{content:""}`;

  /* a list read from the server sorts by the columns it names; another head offers no sort */
  const sorts = (id: string) => !T.spec.remote || T.spec.remote.sort.includes(id),
    head = (id: string, c?: Col<R>) => {
      const i = S.sort.findIndex(s => s.k === id),
        s = S.sort[i],
        label = c?.l ?? T.spec.name.l,
        all = flat.length > 0 && ids.every(i => S.tick.has(i));
      return (
        <th key={id} data-mt-head={id} aria-sort={s ? (s.d > 0 ? "ascending" : "descending") : "none"}>
          {c ? null : (
            <Hit className="mt-tick all" aria-pressed={all} label="Select all" data-mt-all="" data-say="table:ticks">
              <Icon name="check" size={11} />
            </Hit>
          )}
          <Hit
            data-say={c ? c.say : T.spec.name.say}
            data-say-title={label}
            data-say-line={c?.sayLine}
            className={`mt-hb ${s ? "on" : ""}`}
            {...(sorts(id) ? { "data-t-sort": id, label: `Sort by ${label}` } : { "data-mt-nosort": id, label })}
          >
            {c ? <Icon name={c.icon ?? "type"} size={13} /> : null}
            <span>{label}</span>
            {s ? <Icon name={s.d > 0 ? "arrow-up" : "arrow-down"} size={11} /> : null}
            {s && S.sort.length > 1 ? <b>{i + 1}</b> : null}
          </Hit>
          <Hit className="mt-hm" data-mt-menu={id} label={`More on ${label}`}>
            <Icon name="chevron-down" size={13} />
          </Hit>
          <i className="mt-hr" data-mt-resize={id} />
        </th>
      );
    },
    foot = (c: Col<R>) => {
      const k = S.calc[c.id],
        kind = k && isTotal(k) ? k : null,
        /* a figure over a part of the list says so */
        read = T.spec.remote && now.found > now.rows.length ? ` of ${now.rows.length} read` : "";
      const figure = kind ? total(kind, now.rows.map(c.v)) : "";
      /* the figure stands alone, and its card says what it sums */
      return (
        <td key={c.id} data-mt-foot={c.id}>
          <Hit
            className={kind ? "" : "no"}
            data-mt-total={c.id}
            label={`Total of ${c.l}`}
            data-say={kind ? `table:total-${kind}` : "table:total"}
            data-say-line={kind ? `${TOTALS[kind][0]} of ${c.l}${read}: ${figure}` : undefined}
          >
            {kind ? (
              <b>{figure}</b>
            ) : (
              <>
                <Icon name="sigma" size={12} />
                <span>Total</span>
              </>
            )}
          </Hit>
        </td>
      );
    };

  const inHead = p.bar !== undefined,
    groupedBy = T.cols().find(c => c.id === S.group)?.l,
    sortedBy =
      S.sort.length > 1
        ? `${S.sort.length} columns`
        : S.sort[0]
          ? S.sort[0].k === "name"
            ? T.spec.name.l
            : T.cols().find(c => c.id === S.sort[0].k)?.l
          : "";
  const controls = (
    <>
      {inHead ? (
        <SearchBox
          words={S.q}
          /* a filter no pill shows is told in the field, so the field stands open with it */
          told={S.f.some(f => !T.ofView(f) && !(f.op === "in" && p.pilled?.includes(f.c)))}
          clear={() => T.find("")}
        >
          <Find T={T} C={T.cols()} folded />
        </SearchBox>
      ) : null}
      <div className="mt-head">
        <ViewTabs T={T} C={T.cols()} now={now} pill={p.bar !== undefined} wait={p.waiting} />
        {p.bar === undefined ? null : p.pills}
        <small aria-live="polite">
          {p.waiting ? (
            <WaitingCount of={T.spec.id} />
          ) : (
            <>
              <b data-t-count="">{now.found.toLocaleString("en-GB")}</b>
              {now.found < now.total
                ? ` of ${now.total.toLocaleString("en-GB")}`
                : ` ${T.spec.noun[now.found === 1 ? 0 : 1]}`}
            </>
          )}
        </small>
        {p.top}
      </div>
      {inHead ? null : p.between}
      <div className="mt-tools">
        {inHead ? null : p.fold ? (
          <SearchBox words={S.q} told={S.f.some(f => !T.ofView(f))} clear={() => T.find("")}>
            <Find T={T} C={T.cols()} folded />
          </SearchBox>
        ) : (
          <Find T={T} C={T.cols()} />
        )}
        <Hit
          label={inHead && sortedBy ? `Sort: ${sortedBy}` : "Sort"}
          className="mt-tool"
          data-say="table:sort"
          data-say-line={`Now: ${sortedBy || "My order"}`}
          data-mt-sorts=""
          onClick={e => setMenu({ m: "sorts", by: e.currentTarget })}
        >
          <Icon name="arrow-up-down" />
          Sort
          <b>{sortedBy || (inHead ? null : "My order")}</b>
        </Hit>
        {p.waiting || T.groupable(T.cols()).length ? (
          <Hit
            label={inHead && groupedBy ? `Group: ${groupedBy}` : "Group"}
            className="mt-tool"
            data-say="table:group"
            data-say-line={groupedBy ? `Now by ${groupedBy}` : undefined}
            data-mt-groups=""
            onClick={e => setMenu({ m: "group", by: e.currentTarget })}
          >
            <Icon name="group" />
            Group
            <b>{groupedBy}</b>
          </Hit>
        ) : null}
        {carded ? null : (
          <Hit
            label="Columns"
            className="mt-tool"
            data-say="table:columns"
            data-mt-columns=""
            onClick={e => setMenu({ m: "columns", at: null, by: e.currentTarget })}
          >
            <Icon name="columns-3" />
            Columns
          </Hit>
        )}
        <ExportButton K={p.K} T={T} />
        {T.spec.layouts && !p.phone ? (
          <Segment
            label="Cards or table"
            className="mt-layout"
            value={T.layout()}
            items={[
              { id: "cards", label: "Cards", hooks: { "data-mt-layout": "cards", "data-say": "table:cards" } },
              { id: "table", label: "Table", hooks: { "data-mt-layout": "table", "data-say": "table:table" } }
            ]}
            onChange={T.setLayout}
          />
        ) : null}
        {p.tools}
      </div>
    </>
  );
  return (
    <div className="mt-wrap">
      {p.bar === undefined ? controls : p.bar ? createPortal(<div className="lb">{controls}</div>, p.bar) : null}
      {inHead ? p.between : null}
      <div ref={card} className={`mt-card ${carded ? "bare" : ""}`} aria-busy={p.waiting}>
        {T.spec.note ? <p className="mt-note">{T.spec.note}</p> : null}
        {p.waiting ? <span role="status" aria-label="Reading the list" /> : null}
        {carded && (now.rows.length || p.waiting) ? p.cards : null}
        {now.rows.length || p.coming || p.waiting ? null : (p.none ?? <Empty T={T} now={now} />)}
        <div hidden={carded || !(now.rows.length || p.coming || p.waiting)} className="mt-body">
          <div
            ref={box}
            className="mt-scroll"
            tabIndex={-1}
            data-t-scroll=""
            data-mt-grid=""
            role="application"
            aria-label={T.spec.title}
          >
            <style>{css}</style>
            <table
              className={`mt ${S.den ? "den" : ""} ${S.sort.length ? "" : "free"} ${first ? "first" : ""}`}
              style={{ width: used + rest }}
            >
              <colgroup>
                {heads.map((id, i) => (
                  <col key={id} data-mt-width={id} style={{ width: widths[i] }} />
                ))}
                <col data-mt-width="" style={{ width: rest }} />
              </colgroup>
              <thead>
                <tr>
                  {head("name")}
                  {cols.map(c => head(c.id, c))}
                  {/* the + of a new column: in the empty end of the heads, held at the right edge when the table scrolls */}
                  <td className="mt-z">
                    <Hit
                      data-say="table:add"
                      className="mt-add"
                      data-mt-add-col=""
                      label="Add a column"
                      onClick={e =>
                        setMenu({
                          m: "columns",
                          at: T.cols().filter(c => !S.hide.has(c.id)).length,
                          by: e.currentTarget
                        })
                      }
                    >
                      <Icon name="plus" />
                    </Hit>
                  </td>
                </tr>
              </thead>
              <Body
                T={T}
                now={now}
                draw={draw}
                cols={cols}
                words={words}
                open={p.open}
                roll={p.roll}
                lineClass={p.lineClass}
                box={box}
                lines={lines}
                coming={p.coming}
                first={first}
                drawn={g.paint}
              />
              <tfoot>
                <tr>
                  <td className="mt-nm">
                    <span ref={count} className="mt-count" />
                  </td>
                  {cols.map(foot)}
                  <td className="mt-z" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
      {menu ? (
        <Menus
          act={{
            T,
            open: setMenu,
            fit: g.fit,
            said: live.say,
            cell: g.cell,
            lines: g.lines
          }}
          menu={menu}
        />
      ) : null}
      {edit ? <Editor key={`${edit.col}:${edit.at.top}:${edit.at.left}`} e={edit} {...g.editor} /> : null}
      {said ? (
        <div className="mt-said" role="status" key={said.n}>
          <span>{said.words}</span>
          <Hit
            label="Undo"
            onClick={() => {
              T.undo();
              setSaid(null);
            }}
          >
            Undo
          </Hit>
        </div>
      ) : null}
    </div>
  );
}
