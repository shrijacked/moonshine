/* The chart composer: the data at the left, the chart at the size it takes on Home in the middle, the kinds of chart at
   the right. The pointer on a choice shows it on the chart, a press keeps it, and every change can be undone. A figure or
   a split can also be dragged onto the chart. */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { ask, understood } from "./ask.ts";
import type { Part } from "./chart.tsx";
import { About } from "./explain.tsx";
import type { Facts } from "./facts.ts";
import { PALETTE } from "./facts.ts";
import { FilterBox } from "./filter-box.tsx";
import type { Tile } from "./grid.ts";
import { thumb } from "./paint.ts";
import {
  colourable,
  DIM,
  fits,
  fmt,
  hue,
  KIND_IDS,
  KINDS,
  MS,
  nameOf,
  type Page,
  rowsOf,
  run,
  type Spec,
  set,
  vals
} from "./query.ts";
import { COLUMNS } from "./team-table.tsx";
import { Figure, Svg, tileClass, view } from "./tile.tsx";

const SIZES: [number, string, string][] = [
  [3, "S", "Quarter"],
  [4, "M", "Third"],
  [6, "L", "Half"],
  [8, "XL", "Two thirds"],
  [12, "Full", "Full width"]
];
const GROUPS = ["People", "Answers", "Needs", "Clients"] as const;
const MIN_W: { [k: string]: number } = { flow: 6, dots: 4, table: 4 };
const SAMPLE: { [k: string]: Spec } = {
  flow: { m: "reach", by: "stage", c: "client", k: "flow" },
  steps: { m: "reach", by: "stage", k: "steps" },
  figure: { m: "rev", k: "figure" },
  dots: { m: "score", by: "person", k: "dots" }
};
const lines = (n: number): [number, string | number][] =>
  n > 5
    ? [
        [3, 3],
        [5, 5],
        [0, "All"]
      ]
    : [
        [3, 3],
        [0, "All"]
      ];
const BLANK: Spec = { m: "now", by: "client", k: "cols", f: {} };
const clean = (s: Spec): Spec => {
  const o = structuredClone(s);
  if (o.f) o.f = Object.fromEntries(Object.entries(o.f).filter(([, v]) => v.length));
  for (const [k, v] of Object.entries(o)) if (v === "" || v === undefined) Reflect.deleteProperty(o, k);
  if (!o.goal) delete o.goal;
  if (!o.top) delete o.top;
  return o;
};
const heightOf = (s: Spec, was?: number) =>
  s.k === "figure" ? (was && was <= 3 ? was : 2) : was && was > 4 ? was : s.k === "flow" ? 10 : 8;

type Pick = { by: HTMLElement; k: "m" | "by" | "c" | "f" } | { by: HTMLElement; k: "flt"; d: string };

export function Composer(props: {
  F: Facts;
  page: Page;
  /** the tile being changed; none for a new chart */
  tile?: Tile;
  unit: { u: number; p: number };
  onClose(): void;
  onSave(spec: Spec, w: number, h: number): void;
}) {
  const { F, page, tile } = props;
  const start = useRef({
    s: structuredClone(tile?.s ?? BLANK),
    w: tile?.w ?? 4
  });
  const [hist, setHist] = useState<{ all: { s: Spec; w: number }[]; ix: number }>({ all: [start.current], ix: 0 }),
    [hover, setHover] = useState<{ s?: Spec; w?: number } | null>(null),
    [menu, setMenu] = useState<Pick | null>(null),
    [part, setPart] = useState<Part | null>(null),
    [query, setQuery] = useState(""),
    [typed, setTyped] = useState(""),
    [bad, setBad] = useState(false),
    [leaving, setLeaving] = useState(false),
    [drag, setDrag] = useState<{ k: "m" | "d"; id: string; x: number; y: number; over: string } | null>(null),
    [stage, setStage] = useState({ w: 0, h: 0 }),
    hoverT = useRef(0),
    dlg = useRef<HTMLDivElement>(null),
    frame = useRef<HTMLDivElement>(null);
  const cur = hist.all[hist.ix],
    sp = cur.s,
    m = MS[sp.m],
    live = typed.trim() ? (ask(F, sp, typed) ?? sp) : (hover?.s ?? sp),
    width = hover?.w ?? cur.w,
    dirty = JSON.stringify([sp, cur.w]) !== JSON.stringify([start.current.s, start.current.w]);

  const put = (s: Spec, w = cur.w) => {
    clearTimeout(hoverT.current);
    setHover(null);
    s = clean(s);
    w = Math.max(w, MIN_W[s.k] ?? 0);
    if (JSON.stringify([s, w]) === JSON.stringify([sp, cur.w])) return;
    setHist(h => ({ all: [...h.all.slice(0, h.ix + 1), { s, w }], ix: h.ix + 1 }));
  };
  const step = (d: number) => {
    setHover(null);
    setHist(h => ({ ...h, ix: Math.max(0, Math.min(h.all.length - 1, h.ix + d)) }));
  };
  /* the pointer on a choice tries it on the chart */
  const tries = (s: Spec, w?: number) => ({
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === "touch") return;
      clearTimeout(hoverT.current);
      hoverT.current = window.setTimeout(() => setHover({ s, w }), 130);
    },
    onPointerLeave: () => {
      clearTimeout(hoverT.current);
      hoverT.current = window.setTimeout(() => setHover(null), 90);
    },
    onClick: () => put(s, w)
  });
  const keep = () => props.onSave(clean(sp), cur.w, heightOf(sp, tile?.h));
  const leave = () => (dirty && tile ? setLeaving(true) : props.onClose());

  useEffect(() => {
    const before = document.activeElement;
    dlg.current?.focus({ preventScroll: true });
    return () => {
      clearTimeout(hoverT.current);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const key = (e: React.KeyboardEvent) => {
    const text = e.target instanceof HTMLInputElement;
    e.stopPropagation();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !text) {
      e.preventDefault();
      step(e.shiftKey ? 1 : -1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (menu || part) return;
      if (leaving) setLeaving(false);
      else leave();
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") keep();
    else if (e.key === "Tab" && dlg.current) {
      const all = [...dlg.current.querySelectorAll<HTMLElement>("button:not(:disabled),input")].filter(
          x => x.offsetWidth
        ),
        i = all.findIndex(x => x.isSameNode(document.activeElement));
      if (e.shiftKey ? i <= 0 : i === all.length - 1) {
        e.preventDefault();
        all[e.shiftKey ? all.length - 1 : 0]?.focus();
      }
    }
  };

  /* ---- a figure or a split dragged onto the chart ---- */
  const grab = (k: "m" | "d", id: string, e: React.PointerEvent) => {
    if (e.button) return;
    const x0 = e.clientX,
      y0 = e.clientY;
    let on = false;
    const zone = (x: number, y: number) =>
      document.elementFromPoint(x, y)?.closest("[data-drop]")?.getAttribute("data-drop") ?? "";
    const move = (ev: PointerEvent) => {
      if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      on = true;
      setHover(null);
      setDrag({ k, id, x: ev.clientX, y: ev.clientY, over: zone(ev.clientX, ev.clientY) });
    };
    const off = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", cancel);
    };
    const cancel = () => {
      off();
      setDrag(null);
    };
    const up = (ev: PointerEvent) => {
      off();
      if (!on) return;
      setDrag(null);
      const z = zone(ev.clientX, ev.clientY);
      if (k === "m" && z === "m") put(set(sp, { m: id }));
      else if (k === "d" && z === "by") put(set(sp, { by: id }));
      else if (k === "d" && z === "c") put(set(sp, { c: id }));
      else if (k === "d" && z === "f") {
        const b = dlg.current?.querySelector<HTMLElement>('[data-hm-pick="f"]');
        if (b) setMenu({ by: b, k: "flt", d: id });
      }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
  };
  const zone = (id: string, name: string, icon: string): [string, string, string] => [id, name, icon];
  const zones: [string, string, string][] = !drag
    ? []
    : drag.k === "m"
      ? [["m", MS[drag.id].n, MS[drag.id].i]]
      : [
          ...(sp.k !== "dots" && !m.must && m.d.includes(drag.id) ? [zone("by", "Split", "columns-3")] : []),
          ...(colourable(sp.k) &&
          drag.id !== sp.by &&
          m.d.includes(drag.id) &&
          vals(F, drag.id, rowsOf(F, { m: sp.m, by: drag.id }, page)).length <= 6
            ? [zone("c", "Colour", "palette")]
            : []),
          ...(m.d.includes(drag.id) ? [zone("f", "Filter", "filter")] : [])
        ];
  const over = drag?.over
    ? drag.k === "m" && drag.over === "m"
      ? set(sp, { m: drag.id })
      : drag.k === "d" && (drag.over === "by" || drag.over === "c")
        ? set(sp, { [drag.over]: drag.id })
        : null
    : null;
  const shown = over ?? live;

  /* ---- the chart at the size it takes on Home ---- */
  const h = heightOf(shown, tile?.h),
    w0 = width * props.unit.u - 10,
    h0 = h * props.unit.p - 10,
    small = shown.k === "figure" && h <= 3,
    fw = stage.w - 36,
    fh = stage.h - 34,
    z = Math.min(small ? 1.25 : 1.7, fw / w0, small ? 9 : fh / h0),
    W = Math.max(0, Math.min(fw, Math.max(260, w0 * z))),
    H = Math.max(0, Math.min(fh, small ? Math.max(78, h0) : Math.max(fh * 0.8, h0 * z)));
  const preview: Tile = { id: "cx", t: "chart", x: 0, y: 0, w: width, h, s: shown };
  const v = small ? null : view({ F, page, spec: shown, name: "cx", stage: -1, onPart: setPart });

  /* ---- the lists at the left ---- */
  const q = query.toLowerCase(),
    has = (n: string) => !q || n.toLowerCase().includes(q);
  const figures = GROUPS.map(g => {
    const of = Object.entries(MS).filter(([id, x]) => x.g === g && has(x.n) && (id !== "crm" || F.requests.length));
    return of.length ? (
      <div key={g}>
        <h3>{g}</h3>
        {of.map(([id, x]) => (
          <Hit
            key={id}
            className={`dt8 ${id === sp.m ? "on" : ""}`}
            label={x.n}
            aria-pressed={id === sp.m}
            data-hm-figure={id}
            data-x={`m-${id}`}
            {...tries(set(sp, { m: id }))}
            onPointerDown={e => grab("m", id, e)}
          >
            <Icon name={x.i} />
            <span>{x.n}</span>
            <b>{x.must || x.only ? "" : fmt(x, run(F, { m: id, k: "figure", per: 4 }, page).tot)}</b>
          </Hit>
        ))}
      </div>
    ) : null;
  });
  const splits = Object.entries(DIM).filter(([d, x]) => m.d.includes(d) && !x.hidden && has(x.n));
  const toggleColour = (d: string) => set(sp, { c: sp.c === d ? "" : d });

  /* ---- pills ---- */
  const pill = (k: "m" | "by" | "c", name: string, value: string | undefined, icon?: string, cleared?: Spec | null) => (
    <span className={`pi9 ${value ? "" : "em"} ${drag?.over === k ? "hot" : ""}`} data-drop={k}>
      <Hit
        label={`${name}: ${value ?? "None"}`}
        aria-haspopup="menu"
        data-hm-pick={k}
        onClick={e => setMenu({ by: e.currentTarget, k })}
      >
        <small>{name}</small>
        {value && icon ? <Icon name={icon} /> : null}
        <b>{value ?? "None"}</b>
        <Icon name="chevron-down" size={12} />
      </Hit>
      {cleared ? (
        <Hit className="xx" label={`Clear ${name.toLowerCase()}`} {...tries(cleared)}>
          <Icon name="x" size={12} />
        </Hit>
      ) : null}
    </span>
  );

  /* ---- only the settings that change something for this chart ---- */
  const k = sp.k,
    count = run(F, { ...sp, top: 0 }, page).xs.length,
    free = !!sp.by && !DIM[sp.by].ord && k !== "dots";
  const seg = <T extends string | number>(
    name: string,
    x: string,
    list: [T, string | number][],
    on: T,
    make: (v: T) => Spec
  ) => (
    <span key={name} className="ct9">
      <small data-x={x}>{name}</small>
      <span className="sg9">
        {list.map(([val, text]) => (
          <Hit
            key={val}
            className={val === on ? "on" : ""}
            label={`${name}: ${text}`}
            aria-pressed={val === on}
            {...tries(make(val))}
          >
            {text}
          </Hit>
        ))}
      </span>
    </span>
  );
  const tog = (name: string, x: string, on: boolean, s: Spec) => (
    <Hit key={name} className="ct9 tg" label={name} role="switch" aria-checked={on} {...tries(s)}>
      <small data-x={x}>{name}</small>
      <i className="sw" />
    </Hit>
  );
  const settings: ReactNode[] = [];
  /* the team's table: which columns come first, as many as the tile's width holds */
  if (m.only) {
    const on = sp.cols?.length ? sp.cols : COLUMNS.map(c => c.id);
    for (const c of COLUMNS)
      settings.push(
        tog(c.head(), "o-cols", on.includes(c.id), {
          ...sp,
          cols: COLUMNS.map(x => x.id).filter(id => (id === c.id ? !on.includes(id) : on.includes(id)))
        })
      );
  }
  if (m.time)
    settings.push(
      seg(
        "Weeks",
        "o-per",
        [1, 2, 4, 8].filter(n => n > 1 || (k !== "line" && k !== "area")).map(n => [n, n]),
        sp.per || 8,
        n => ({ ...sp, per: n })
      )
    );
  if (m.time && (sp.per || 8) <= 4 && sp.by === "week" && !["ring", "share", "figure"].includes(k))
    settings.push(tog("Weeks before", "o-cmp", !!sp.cmp, { ...sp, cmp: sp.cmp ? 0 : 1 }));
  if (free && k !== "figure")
    settings.push(
      seg(
        "Order",
        "o-ord",
        [
          ["", "Largest"],
          ["small", "Smallest"],
          ["name", "Name"]
        ],
        sp.ord || "",
        n => ({ ...sp, ord: n })
      )
    );
  if (free && count > 3 && k !== "figure")
    settings.push(seg("Lines", "o-top", lines(count), sp.top || 0, n => ({ ...sp, top: n })));
  if (["cols", "bars", "tiles", "line", "area"].includes(k))
    settings.push(tog("Numbers", "o-val", sp.val !== 0, { ...sp, val: sp.val === 0 ? 1 : 0 }));
  if (k === "line" || k === "area")
    settings.push(tog("Smooth", "o-sm", sp.sm !== 0, { ...sp, sm: sp.sm === 0 ? 1 : 0 }));
  if (m.time && sp.by === "week" && ["line", "area", "cols"].includes(k))
    settings.push(tog("Running total", "o-run", !!sp.run, { ...sp, run: sp.run ? 0 : 1 }));
  if (["cols", "bars", "line", "area"].includes(k) || (k === "figure" && m.count))
    settings.push(
      <span key="goal" className="ct9">
        <small data-x="o-goal">Target</small>
        <input
          className="gl9"
          inputMode="numeric"
          maxLength={4}
          value={sp.goal || ""}
          placeholder="None"
          aria-label="Target"
          onChange={e => put({ ...sp, goal: Number(e.target.value.replace(/\D/g, "")) || 0 })}
        />
      </span>
    );

  /* ---- menus ---- */
  const menuOf = (): { label: string; items: { label: string; icon?: string; end?: string; run: () => void }[] } => {
    if (!menu || menu.k === "flt") return { label: "", items: [] };
    if (menu.k === "m")
      return {
        label: "Figure",
        items: Object.entries(MS)
          .filter(([id]) => id !== "crm" || F.requests.length)
          .map(([id, x]) => ({
            label: x.n,
            icon: id === sp.m ? "check" : x.i,
            end: x.must || x.only ? "" : fmt(x, run(F, { m: id, k: "figure", per: 4 }, page).tot),
            run: () => put(set(sp, { m: id }))
          }))
      };
    const dims = m.d
      .filter(d => !DIM[d].hidden)
      .map(d => ({ d, n: vals(F, d, rowsOf(F, { m: sp.m, by: d }, page)).length }));
    if (menu.k === "by")
      return {
        label: "Split",
        items: [
          ...(m.must ? [] : [{ label: "None", icon: "minus", run: () => put(set(sp, { by: "", k: "figure" })) }]),
          ...dims
            .filter(x => !m.must || x.d === m.must)
            .map(x => ({
              label: DIM[x.d].n,
              icon: sp.by === x.d ? "check" : DIM[x.d].i,
              end: String(x.n),
              run: () => put(set(sp, { by: x.d }))
            }))
        ]
      };
    if (menu.k === "c")
      return {
        label: "Colour",
        items: [
          { label: "None", icon: "minus", run: () => put(set(sp, { c: "" })) },
          ...dims
            .filter(x => x.d !== sp.by && x.n <= 6)
            .map(x => ({
              label: DIM[x.d].n,
              icon: sp.c === x.d ? "check" : DIM[x.d].i,
              end: String(x.n),
              run: () => put(set(sp, { c: x.d }))
            }))
        ]
      };
    return {
      label: "Filter",
      items: m.d
        .filter(d => !DIM[d].hidden)
        .map(d => ({
          label: DIM[d].n,
          icon: DIM[d].i,
          run: () => setTimeout(() => setMenu({ by: menu.by, k: "flt", d }), 0)
        }))
    };
  };
  /* a press on a part of the chart: keep it, or leave it out */
  const partItems = () => {
    if (!part?.v || part.d === "week" || part.v === "Other" || !m.d.includes(part.d)) return [];
    const d = part.d,
      all = vals(F, d, rowsOf(F, { ...sp, f: { ...sp.f, [d]: [] } }, page)),
      on = sp.f?.[d]?.length ? sp.f[d] : all,
      rest = on.filter(x => x !== part.v),
      make = (list: string[]) => () => put({ ...sp, f: { ...sp.f, [d]: list } });
    return [
      ...(on.length > 1 ? [{ label: "Only this", icon: "focus", run: make([part.v]) }] : []),
      ...(rest.length ? [{ label: "Leave out", icon: "eye-off", run: make(rest) }] : []),
      ...(sp.f?.[d]?.length ? [{ label: "Show all", icon: "undo-2", run: make([]) }] : [])
    ];
  };
  const read = typed.trim() ? ask(F, sp, typed) : null;
  const request = () => {
    if (!typed.trim()) return;
    if (read) {
      put(read);
      setTyped("");
      setBad(false);
    } else setBad(true);
  };
  const colour = !sp.c && !["ring", "share", "table", "figure"].includes(k);

  return createPortal(
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- a press on the veil closes, as Escape and Cancel do
    <div
      className="o01hm-all vl9"
      onPointerDown={e => {
        if (e.target === e.currentTarget) leave();
      }}
      onKeyDown={key}
    >
      <div
        ref={dlg}
        className={`cx9 ${drag ? "dragging" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Chart"
        tabIndex={-1}
        data-hm-composer=""
      >
        <div className="hd9">
          <input
            className="nm9"
            aria-label="Name"
            maxLength={40}
            value={sp.n ?? ""}
            placeholder={nameOf({ ...sp, n: "" })}
            onChange={e =>
              setHist(h => ({
                ...h,
                all: h.all.map((x, i) => (i === h.ix ? { ...x, s: { ...x.s, n: e.target.value } } : x))
              }))
            }
          />
          <span className="sp" />
          <span className="un9">
            <Hit label="Undo" data-x="undo" isDisabled={!hist.ix} onClick={() => step(-1)}>
              <Icon name="undo-2" />
            </Hit>
            <Hit label="Redo" data-x="undo" isDisabled={hist.ix >= hist.all.length - 1} onClick={() => step(1)}>
              <Icon name="redo-2" />
            </Hit>
          </span>
          {leaving ? (
            <span className="ask9">
              <b>Keep the changes?</b>
              <Button label="Discard" onClick={props.onClose} />
            </span>
          ) : (
            <Button label="Cancel" data-hm-cancel="" onClick={props.onClose} />
          )}
          <Button kind="dark" label={tile ? "Save" : "Add to Home"} data-hm-keep="" onClick={keep} />
        </div>
        <div className="bd9">
          <div className="cd9">
            <label className="find9">
              <Icon name="search" />
              <input
                placeholder="Search data"
                aria-label="Search data"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>
            <div className="dl9 f">{figures}</div>
            {splits.length ? (
              <div className="dl9 s">
                <h3>Split by</h3>
                {splits.map(([d, x]) => {
                  const r = run(F, { m: sp.m, by: d, k: "cols", per: sp.per }, page),
                    n = r.xs.length,
                    mx = Math.max(...r.W, 1);
                  return (
                    <div key={d} className={`dt8 sp8 ${sp.by === d ? "on" : sp.c === d ? "on2" : ""}`}>
                      <Hit
                        label={`Split by ${x.n}`}
                        aria-pressed={sp.by === d}
                        data-hm-split={d}
                        data-x={`d-${d}`}
                        {...tries(set(sp, { by: d }))}
                        onPointerDown={e => grab("d", d, e)}
                      >
                        <Icon name={x.i} />
                        <span>{x.n}</span>
                        <i className="ms9">
                          {r.W.slice(0, 9).map((val, i) => (
                            <u
                              key={r.xs[i].v}
                              style={{
                                height: `${Math.max(12, (val / mx) * 100)}%`,
                                background: r.m.add && n < 7 && d !== "week" ? hue(F, d, r.xs[i].v, i) : "#9db3f7"
                              }}
                            />
                          ))}
                        </i>
                        <b>{n}</b>
                      </Hit>
                      <span className="mk9">
                        {d !== sp.by && n <= 6 && colourable(k) ? (
                          <Hit label={`Colour by ${x.n}`} data-x="o-c" {...tries(toggleColour(d))}>
                            <Icon name="palette" size={13} />
                          </Hit>
                        ) : null}
                        <Hit
                          label={`Filter ${x.n}`}
                          data-x="o-f"
                          onClick={e => setMenu({ by: e.currentTarget, k: "flt", d })}
                        >
                          <Icon name="filter" size={13} />
                        </Hit>
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
          <div className="ce9">
            <div className={`pl9 ${drag ? `dp ${drag.k}` : ""}`}>
              {pill("m", "Figure", m.n, m.i)}
              {k === "dots"
                ? null
                : pill(
                    "by",
                    "Split",
                    sp.by ? DIM[sp.by].n : undefined,
                    sp.by ? DIM[sp.by].i : undefined,
                    sp.by && !m.must ? set(sp, { by: "", k: "figure" }) : null
                  )}
              {colourable(k)
                ? pill(
                    "c",
                    "Colour",
                    sp.c ? DIM[sp.c].n : undefined,
                    sp.c ? DIM[sp.c].i : undefined,
                    sp.c ? set(sp, { c: "" }) : null
                  )
                : null}
              {Object.entries(sp.f ?? {})
                .filter(([, val]) => val.length)
                .map(([d, val]) => (
                  <span key={d} className="pi9 fl">
                    <Hit label={`Filter ${DIM[d].n}`} onClick={e => setMenu({ by: e.currentTarget, k: "flt", d })}>
                      <small>{DIM[d].n}</small>
                      <b>
                        {val[0]}
                        {val.length > 1 ? ` +${val.length - 1}` : ""}
                      </b>
                    </Hit>
                    <Hit
                      className="xx"
                      label={`Clear filter ${DIM[d].n}`}
                      onClick={() => put({ ...sp, f: { ...sp.f, [d]: [] } })}
                    >
                      <Icon name="x" size={12} />
                    </Hit>
                  </span>
                ))}
              <Hit
                className="pi9 ad"
                label="Filter"
                aria-haspopup="menu"
                data-hm-pick="f"
                data-drop="f"
                onClick={e => setMenu({ by: e.currentTarget, k: "f" })}
              >
                <Icon name="filter" />
                <span>Filter</span>
              </Hit>
            </div>
            <div ref={frame} className={`fr9 ${hover || typed.trim() ? "try" : ""}`}>
              {stage.w ? (
                <section className={tileClass(preview)} style={{ width: W, height: H }} data-hm-preview="">
                  {v ? (
                    <>
                      <div className="th">
                        <h2>{nameOf(shown)}</h2>
                        <div className="end">{v.end}</div>
                      </div>
                      <div className="body">{v.body}</div>
                    </>
                  ) : (
                    <Figure F={F} page={page} tile={preview} />
                  )}
                </section>
              ) : null}
              {zones.length ? (
                <div className="dz9">
                  {zones.map(([id, name, icon]) => (
                    <div key={id} data-drop={id} className={drag?.over === id ? "hot" : ""}>
                      <Icon name={icon} size={15} />
                      <b>{name}</b>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="st9x">{settings}</div>
            <form
              className={`rq9 ${bad ? "er" : ""}`}
              onSubmit={e => {
                e.preventDefault();
                request();
              }}
            >
              <Icon name="sparkles" />
              <input
                placeholder="Replies by channel as a ring"
                aria-label="Describe the chart"
                value={typed}
                onChange={e => {
                  setTyped(e.target.value);
                  setBad(false);
                }}
              />
              <span className="ok9">{read ? understood(read).map(x => <b key={x}>{x}</b>) : null}</span>
              <Hit label="Draw" className="go" onClick={request}>
                <Icon name="arrow-up" />
              </Hit>
            </form>
          </div>
          <div className="cr9">
            <div className="ks9">
              <h3>Chart</h3>
              <div className="kd9">
                {KIND_IDS.map(id => {
                  const f = fits(sp, id),
                    to = f.no ? SAMPLE[id] : set(sp, { k: id });
                  return (
                    <Hit
                      key={id}
                      className={`${sp.k === id ? "on" : ""} ${f.no ? "no" : ""}`}
                      label={KINDS[id][0]}
                      aria-pressed={sp.k === id}
                      aria-disabled={!!f.no}
                      data-hm-kind={id}
                      data-k={id}
                      data-why={f.no ?? (f.sw ? `Splits by ${DIM[f.sw].n.toLowerCase()}` : "")}
                      {...(f.no ? {} : tries(to ?? sp))}
                    >
                      {to ? (
                        <Svg className="th9" html={thumb(F, page, to, 58, 32)} />
                      ) : (
                        <Icon name={KINDS[id][1]} size={18} />
                      )}
                      <span>{KINDS[id][0]}</span>
                      {f.sw ? <small>by {DIM[f.sw].n.toLowerCase()}</small> : null}
                    </Hit>
                  );
                })}
              </div>
              {colour ? (
                <>
                  <h3 data-x="o-col">Colour</h3>
                  <div className="co9">
                    {PALETTE.slice(0, 5).map((c, i) => (
                      <Hit
                        key={c}
                        className={(sp.col || PALETTE[0]) === c ? "on" : ""}
                        style={{ "--c": c }}
                        label={["Blue", "Ink", "Sky", "Violet", "Teal"][i]}
                        aria-pressed={(sp.col || PALETTE[0]) === c}
                        {...tries({ ...sp, col: i ? c : "" })}
                      >
                        <i />
                      </Hit>
                    ))}
                  </div>
                </>
              ) : null}
              <h3 data-x="o-size">Width on Home</h3>
              <div className="sz9">
                {SIZES.filter(([n]) => n > 3 || !MIN_W[sp.k]).map(([n, short, long]) => (
                  <Hit
                    key={n}
                    className={cur.w === n ? "on" : ""}
                    label={long}
                    aria-pressed={cur.w === n}
                    {...tries(sp, n)}
                  >
                    <i>
                      <u style={{ width: `${(n / 12) * 100}%` }} />
                    </i>
                    {short}
                  </Hit>
                ))}
              </div>
            </div>
            <About F={F} page={page} spec={sp} />
          </div>
        </div>
      </div>
      {drag ? (
        <div className="fd9" style={{ left: drag.x + 10, top: drag.y + 8 }}>
          <Icon name={drag.k === "m" ? MS[drag.id].i : DIM[drag.id].i} />
          {drag.k === "m" ? MS[drag.id].n : DIM[drag.id].n}
        </div>
      ) : null}
      {menu && menu.k !== "flt" ? <Menu by={menu.by} {...menuOf()} onClose={() => setMenu(null)} /> : null}
      {menu?.k === "flt" ? (
        <FilterBox F={F} page={page} spec={sp} dim={menu.d} by={menu.by} put={put} onClose={() => setMenu(null)} />
      ) : null}
      {part && partItems().length ? (
        <Menu by={part.at} label={part.v} items={partItems()} onClose={() => setPart(null)} />
      ) : null}
    </div>,
    document.body
  );
}
