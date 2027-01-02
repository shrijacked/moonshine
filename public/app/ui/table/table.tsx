/* The big table of the app: Astryx's Table with what model.ts holds. A page gives its columns and its own parts (the bar of the
   ticked lines, the line over a group, the card of a line on a phone); find, filter, sort, group, columns and files are here. */

import { createPortal } from "react-dom";
import { ExportButton } from "./export.tsx";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import {
  pixel,
  Table,
  type TableColumn,
  type TablePlugin,
  useTableColumnResize,
  useTableGroupedRows,
  useTableSelection,
  useTableSortable,
  useTableStickyColumns
} from "@astryxdesign/core/Table";
import { type ReactNode, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { shapeOf } from "../shape.ts";
import { Bar, Spot, useLight, Waiting } from "../waiting.tsx";
import { Tools, Top } from "./bar.tsx";
import { BulkBar } from "./bulk.tsx";
import { optionsOfCol } from "./change.ts";
import { drawValue } from "./draw.tsx";
import { Grid } from "./grid.tsx";
import type { Col, Id, Model } from "./model.ts";
import "./table.css";

type Line<R> = { id: Id; r: R };
/** how the page draws what the model holds */
export type Draw<R> = {
  name: (r: R, rank: number) => ReactNode;
  /** what stands in a cell; nothing (or left out) draws it from the type of the column */
  cell?: (c: Col<R>, r: R) => ReactNode;
  /** a header that says more than the name of its column */
  head?: (c: Col<R>) => ReactNode;
  /** a value in a menu and over a group */
  value?: (c: Col<R>, v: string) => ReactNode;
};
type Props<R> = {
  K: App;
  T: Model<R>;
  draw: Draw<R>;
  /** the line that is open beside the table */
  open?: Id | null;
  /** what the page adds after the count */
  top?: ReactNode;
  /** what can be done to the ticked lines; it takes the place of the tools while something is ticked */
  bulk: ReactNode;
  /** what a group says after its name and its count */
  roll?: (rows: R[]) => ReactNode;
  /** a line as a card: on a phone, and on a wide screen for a list with `layouts` */
  card: (r: R, rank: number) => ReactNode;
  /** the grey shape of a card while the list is read; without it, a name over its small line */
  soon?: ReactNode;
  /** what stands after the last card, such as a tile that adds one */
  after?: ReactNode;
  /** with cells: the place in the page's head where the controls stand, and the page's filter pills there */
  bar?: HTMLElement | null;
  pills?: ReactNode;
  pilled?: string[];
  fold?: boolean;
  /** with cells: between the views and the search (a strip, limit cards), and at the end of the tools */
  between?: ReactNode;
  tools?: ReactNode;
  lineClass?: (r: R) => string;
  /** what stands in place of the lines when there are none, for a reason of the page's own */
  none?: ReactNode;
  /** the page still reads the lines */
  wait?: boolean;
  /** with cells: lines are on their way; at most how many in all */
  coming?: number;
};

const SMALL = matchMedia("(max-width:760px)");
export const usePhone = () =>
  useSyncExternalStore(
    f => {
      SMALL.addEventListener("change", f);
      return () => SMALL.removeEventListener("change", f);
    },
    () => SMALL.matches
  );

/** more lines come before the person reaches the last one drawn */
const nearEnd = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < 600;

export function BigTable<R>(p: Props<R>) {
  const { K, T } = p,
    now = T.look(),
    wait = now.wait || !!p.wait,
    phone = usePhone(),
    box = useRef<HTMLElement>(null),
    { foc, tick } = T.state;
  useEffect(() => {
    if (foc != null)
      box.current?.querySelector(`[data-t-row="${CSS.escape(String(foc))}"]`)?.scrollIntoView({ block: "nearest" });
  }, [foc]);
  const acted = tick.size ? (
    <>
      <b data-t-nticked={tick.size} data-mt-own="">
        {tick.size} ticked
      </b>
      {p.bulk}
      <span data-mt-own="" />
      {tick.size < now.rows.length ? (
        <Button
          size="sm"
          variant="secondary"
          label={`Tick all ${now.rows.length}`}
          onClick={T.tickShown}
          data-mt-own=""
        />
      ) : null}
    </>
  ) : null;
  /* the cross comes last in the bar, after "..." */
  const cross = (
    <Button
      size="sm"
      variant="secondary"
      isIconOnly
      label="Clear the ticks"
      icon={<Icon name="x" />}
      data-tip="Clear the ticks"
      onClick={T.untick}
      data-t-untick=""
      data-mt-own=""
    />
  );
  return (
    <section ref={box} className="ms-tbox" aria-label={T.spec.title}>
      {T.spec.cells ? null : (
        <Top K={K} T={T} now={now} files={!p.bar}>
          {p.top}
        </Top>
      )}
      {tick.size ? (
        T.spec.cells ? (
          <BulkBar noun={T.spec.noun[1]} list={() => box.current} last={cross}>
            {acted}
          </BulkBar>
        ) : (
          <div className="ms-bulk" role="toolbar" aria-label={`Ticked ${T.spec.noun[1]}`} data-t-bulk="">
            {acted}
            {cross}
          </div>
        )
      ) : T.spec.cells ? null : (
        <Tools K={K} T={T} now={now} value={p.draw.value} />
      )}
      {/* a list with a head line of its own has its Export there, as every list does */}
      {!T.spec.cells && p.bar
        ? createPortal(
            <div className="lb rp-lone">
              <ExportButton K={K} T={T} />
            </div>,
            p.bar
          )
        : null}
      {T.spec.cells ? (
        /* the grid keeps its search and its views over an empty list, and says why it is empty */
        <Grid
          {...p}
          now={now}
          phone={phone}
          cards={
            wait ? <Soon list={T.spec.id} soon={p.soon} wide={!phone} /> : <Cards {...p} now={now} wide={!phone} />
          }
          waiting={wait}
        />
      ) : wait ? (
        <Waiting label="Reading the list" lines={8} height={44} of="person" />
      ) : !now.rows.length ? (
        (p.none ?? (
          <EmptyState
            data-t-none=""
            icon={<Icon name="search-x" size={22} />}
            title={T.spec.noun[0] === "person" ? "No one matches" : `No ${T.spec.noun[0]} matches`}
            description={`${T.state.q ? `Nothing for “${T.state.q}”` : "The filters leave nothing"} in the ${now.total} ${T.spec.noun[1]} of this list.`}
            actions={<Button label="Clear the search and filters" onClick={T.clear} data-t-reset="" />}
          />
        ))
      ) : phone ? (
        <Cards {...p} now={now} />
      ) : (
        <Lines {...p} now={now} />
      )}
    </section>
  );
}

/** the cards while they are read: as many as the last time, as high as they were */
function Soon({ list, soon, wide }: { list: string; soon?: ReactNode; wide: boolean }) {
  const was = shapeOf(list),
    light = useLight();
  return (
    <ul className={wide ? "mt-grid" : "ms-tcards"} aria-hidden="true" style={light}>
      {Array.from({ length: Math.max(1, Math.min(was?.lines ?? 6, 12)) }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: grey cards, all the same
        <li key={i} className={soon ? "" : "mt-plain"} style={{ minHeight: was?.high }}>
          {/* where the box to tick comes */}
          {wide ? null : <Spot size={20} />}
          {soon ?? (
            <span className="wt-line">
              <Spot round />
              <span>
                <Bar i={i} />
                <Bar i={i * 3 + 1} />
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** the card of a column's head */
const word = (say: string | undefined, title: string, line?: string): Record<`data-${string}`, string> =>
  say ? { "data-say": say, "data-say-title": title, ...(line ? { "data-say-line": line } : {}) } : {};
/* a head that sorts has its words and its button apart: both open the card */
const explained = (attrs: Record<`data-${string}`, string>, head: ReactNode) =>
  attrs["data-say"] ? <span {...attrs}>{head}</span> : head;

function Lines<R>({ T, now, draw, open, roll, lineClass }: Props<R> & { now: ReturnType<Model<R>["look"]> }) {
  const S = T.state,
    /* the drawing reads the newest of these; the plugin itself stays the same object, as the table asks */
    live = useRef({ open, lineClass }),
    can = new Set(T.sortable(now.C).map(c => c.id));
  live.current = { open, lineClass };
  const columns: TableColumn<Line<R>>[] = [
    {
      key: "name",
      header: explained(word(T.spec.name.say, T.spec.name.l), T.spec.name.l),
      width: pixel(S.wd.name ?? T.spec.name.w),
      sortable: {
        sortKey: "name",
        buttonDataAttributes: { "data-t-sort": "name", ...word(T.spec.name.say, T.spec.name.l) }
      },
      renderCell: l => draw.name(l.r, now.rank.get(l.id) ?? 0)
    },
    ...now.vis.map(c => ({
      key: c.id,
      header: explained(word(c.say, c.l, c.sayLine), draw.head?.(c) ?? c.l),
      width: pixel(S.wd[c.id] ?? c.w),
      sortable: can.has(c.id)
        ? { sortKey: c.id, buttonDataAttributes: { "data-t-sort": c.id, ...word(c.say, c.l, c.sayLine) } }
        : undefined,
      renderCell: (l: Line<R>) => draw.cell?.(c, l.r) ?? drawValue(c.kind, c.v(l.r), optionsOfCol(c), [])
    }))
  ];

  const sort = S.sort.map(s => ({
      sortKey: s.k,
      direction: s.d < 0 ? ("descending" as const) : ("ascending" as const)
    })),
    sortable = useTableSortable<Line<R>>({
      sort,
      isMultiSortEnabled: T.most > 1,
      /* the header says which column was pressed; which way it sorts first is the model's to say */
      onSortChange: next => {
        const turned = next.find(a => !sort.some(b => b.sortKey === a.sortKey && b.direction === a.direction)),
          /* the third press of a header would clear its sort: here it turns the order round again */
          cleared = sort.find(a => !next.some(b => b.sortKey === a.sortKey));
        if (turned) T.sortBy(turned.sortKey, next.length > 1);
        else if (cleared) T.sortBy(cleared.sortKey, next.length > 0);
      }
    }),
    selection = useTableSelection<Line<R>>({
      getIsItemSelected: l => S.tick.has(l.id),
      onSelectItem: e => T.tick([e.item.id], e.isSelected),
      onSelectAll: e => (e.isAllSelected ? T.tickShown() : T.untick()),
      getIsAllSelected: () => now.rows.length > 0 && now.rows.every(r => S.tick.has(T.spec.key(r))),
      getIsIndeterminate: () => S.tick.size > 0,
      getRowLabel: l => T.spec.name.v(l.r)
    }),
    sticky = useTableStickyColumns<Line<R>>({ startKeys: ["name"] }),
    resize = useTableColumnResize<Line<R>>({
      columnWidths: S.wd,
      minWidth: 64,
      maxWidth: 480,
      onColumnResizeEnd: T.resize
    }),
    page = useMemo<TablePlugin<Line<R>>>(
      () => ({
        rowModel: "flat",
        transformBodyRow: (props, l) => ({
          ...props,
          htmlProps: {
            ...props.htmlProps,
            className: [
              props.htmlProps.className,
              live.current.open === l.id ? "on" : "",
              T.state.foc === l.id ? "fc" : "",
              live.current.lineClass?.(l.r)
            ]
              .filter(Boolean)
              .join(" "),
            ...{ "data-t-row": String(l.id) },
            /* the whole line opens its person; a control in it does its own work */
            onClick: e => {
              if (e.target instanceof Element && e.target.closest("button,a,input,label,[role=listbox]")) return;
              T.state.foc = l.id;
              T.spec.open(l.id);
            }
          }
        }),
        transformScrollWrapper: props => ({
          ...props,
          htmlProps: {
            ...props.htmlProps,
            className: `${props.htmlProps.className ?? ""} ms-tscroll`,
            ...{ "data-t-scroll": "" },
            onScroll: e => nearEnd(e.currentTarget) && T.more()
          }
        })
      }),
      [T]
    );

  const line = (r: R): Line<R> => ({ id: T.spec.key(r), r }),
    /* a folded group sends one line, which its header stands for */
    data = (now.groupCol ? [...now.groups].flatMap(([k, rs]) => (S.coll.has(k) ? rs.slice(0, 1) : rs)) : now.rows)
      .slice(0, S.limit)
      .map(line),
    group = now.groupCol,
    grouped = useTableGroupedRows<Line<R>>({
      data,
      groupBy: l => (group ? String(group.v(l.r)) : ""),
      collapsedGroups: S.coll,
      onToggleGroup: T.fold,
      getRowKey: l => String(l.id),
      groupOrder: [...now.groups.keys()],
      renderGroupHeader: k => {
        const rs = now.groups.get(k) ?? [];
        return (
          <span className="ms-tgroup" data-t-gh={k}>
            {(group && draw.value?.(group, k)) ?? <b>{k}</b>}
            <small>{T.many(now.sizeOf(k))}</small>
            {rs.length ? roll?.(rs) : null}
          </span>
        );
      }
    });
  return (
    <Table<Line<R>>
      className="ms-tgrid"
      density="compact"
      hasHover
      textOverflow="truncate"
      columns={columns}
      data={group ? grouped.data : data}
      idKey={group ? grouped.idKey : l => l.id}
      plugins={{ selection, sortable, sticky, resize, page, ...(group ? { grouped: grouped.plugin } : {}) }}
    />
  );
}

/** the same lines on a phone: one card each, in the same order and groups */
function Cards<R>({
  T,
  now,
  draw,
  card,
  roll,
  lineClass,
  after,
  wide
}: Props<R> & { now: ReturnType<Model<R>["look"]>; wide?: boolean }) {
  const S = T.state,
    end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const seen = new IntersectionObserver(es => es.some(e => e.isIntersecting) && T.more(), { rootMargin: "600px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [T]);
  const one = (r: R) => {
    const id = T.spec.key(r);
    return (
      // biome-ignore lint/a11y/useKeyWithClickEvents: the name in the card is a button and takes the keyboard
      <li
        key={id}
        className={`${S.tick.has(id) ? "on" : ""} ${lineClass?.(r) ?? ""}`}
        data-t-row={String(id)}
        onClick={e => {
          if (e.target instanceof Element && !e.target.closest("button,a,input,label")) T.spec.open(id);
        }}
      >
        {wide ? null : (
          <CheckboxInput
            size="sm"
            isLabelHidden
            label={`Select ${T.spec.name.v(r)}`}
            value={S.tick.has(id)}
            onChange={on => T.tick([id], on)}
          />
        )}
        {card(r, now.rank.get(id) ?? 0)}
      </li>
    );
  };
  return (
    <>
      {now.groupCol ? (
        [...now.groups].map(([k, rs]) => (
          <div key={k}>
            <Press
              label={k}
              className="ms-tgroup"
              aria-expanded={!S.coll.has(k)}
              onClick={() => T.fold(k)}
              data-t-gh={k}
            >
              <Icon name={S.coll.has(k) ? "chevron-right" : "chevron-down"} />
              {(now.groupCol && draw.value?.(now.groupCol, k)) ?? <b>{k}</b>}
              <small>{T.many(now.sizeOf(k))}</small>
              {roll?.(rs)}
            </Press>
            {S.coll.has(k) ? null : <ul className={wide ? "mt-grid" : "ms-tcards"}>{rs.slice(0, S.limit).map(one)}</ul>}
          </div>
        ))
      ) : (
        <ul className={wide ? "mt-grid" : "ms-tcards"}>
          {now.rows.slice(0, S.limit).map(one)}
          {after ? <li className="mt-after">{after}</li> : null}
        </ul>
      )}
      <div ref={end} />
    </>
  );
}
