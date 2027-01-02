/* The board: tiles placed on 12 columns at the window's size. In Edit they are moved and resized by hand or with the
   arrows, and figures of the list are dragged onto it; the others give room while the pointer is down. */
import {
  type KeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointer,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import { Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { copy, inOrder, resolve, type Tile } from "./grid.ts";
import { tileClass, tileName } from "./tile.tsx";

const GAP = 10,
  ROWS = 20;
const WIDTH: { [w: number]: string } = {
  2: "Sixth",
  3: "Quarter",
  4: "Third",
  6: "Half",
  8: "Two thirds",
  9: "Three quarters",
  12: "Full width"
};
export const least = (t: Tile): [number, number] =>
  t.t !== "chart" ? [3, 6] : t.s?.k === "figure" ? [2, 2] : t.s?.k === "flow" ? [5, 7] : [2, 5];

export type Drag = { tile: Tile; x: number; y: number } | null;

type Held = {
  id: string;
  kind: "move" | "size";
  dir: string;
  x: number;
  y: number;
  ox: number;
  oy: number;
  from: Tile[];
  on: boolean;
};

export function Board(props: {
  layout: Tile[];
  edit: boolean;
  onLayout(next: Tile[]): void;
  onOpen(t: Tile): void;
  onCopy(t: Tile): void;
  onKill(t: Tile): void;
  /** a figure dragged from the list, at the pointer */
  drag: Drag;
  onDropped(next: Tile[] | null): void;
  body(t: Tile): ReactNode;
}) {
  const { layout, edit, drag } = props,
    box = useRef<HTMLDivElement>(null),
    held = useRef<Held | null>(null),
    [size, setSize] = useState({ w: 0, h: 0, phone: false }),
    [live, setLive] = useState<{ list: Tile[]; id: string; kind: string; at?: { x: number; y: number } } | null>(null),
    [flash, setFlash] = useState("");

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      /* the board takes what the window leaves under everything that stands above it, and its own margin */
      const scroller = el.closest(".scr"),
        top = el.getBoundingClientRect().top + (scroller?.scrollTop ?? scrollY);
      const next = { w: el.clientWidth, h: Math.max(0, innerHeight - top - 16), phone: innerWidth <= 760 };
      setSize(was => (was.w === next.w && was.h === next.h && was.phone === next.phone ? was : next));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    addEventListener("resize", measure);
    return () => {
      seen.disconnect();
      removeEventListener("resize", measure);
    };
  });

  const u = (size.w + GAP) / 12,
    p = Math.max(31.5, (size.h + GAP) / ROWS);
  const geo = useRef({ u, p });
  geo.current = { u, p };

  /* a figure held over the board: the others already give it room */
  const adding = drag && box.current ? placeOf(drag) : null;
  function placeOf(d: NonNullable<Drag>) {
    const r = box.current?.getBoundingClientRect();
    if (!r || d.x < r.left - 10 || d.y < r.top - 20) return null;
    const to = {
      x: Math.max(0, Math.min(12 - d.tile.w, Math.round((d.x - 60 - r.left) / u))),
      y: Math.max(0, Math.round((d.y - 22 - r.top) / p))
    };
    return resolve([...layout, { ...d.tile, y: 99 }], d.tile.id, to);
  }
  const shown = live?.list ?? adding ?? layout;
  const slotId = live?.id ?? (adding ? drag?.tile.id : undefined);
  const high = Math.max(0, ...shown.map(t => t.y + t.h));

  const dropped = useRef(props.onDropped);
  dropped.current = props.onDropped;
  const addingRef = useRef(adding);
  addingRef.current = adding;
  const dragging = !!drag;
  useEffect(() => {
    if (!dragging) return;
    const up = () => dropped.current(addingRef.current),
      cancel = () => dropped.current(null);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    return () => {
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", cancel);
    };
  }, [dragging]);

  const down = (e: ReactPointer, t: Tile) => {
    if (!edit || e.button || size.phone) return;
    const at = e.target instanceof Element ? e.target : null;
    if (!at || at.closest(".tb9")) return;
    const dir = at.getAttribute("data-hz") ?? "",
      r = e.currentTarget.getBoundingClientRect();
    held.current = {
      id: t.id,
      kind: dir ? "size" : "move",
      dir,
      x: e.clientX,
      y: e.clientY,
      ox: e.clientX - r.left,
      oy: e.clientY - r.top,
      from: copy(layout),
      on: false
    };
    e.preventDefault();
    const move = (ev: PointerEvent) => {
      const h = held.current,
        area = box.current?.getBoundingClientRect();
      if (!h || !area) return;
      if (!h.on && Math.hypot(ev.clientX - h.x, ev.clientY - h.y) < 5) return;
      h.on = true;
      const tile = h.from.find(x => x.id === h.id);
      if (!tile) return;
      const { u, p } = geo.current;
      if (h.kind === "size") {
        const [mw, mh] = least(tile),
          to = {
            x: tile.x,
            w:
              h.dir === "s"
                ? tile.w
                : Math.max(mw, Math.min(12 - tile.x, Math.round((ev.clientX - area.left + 5) / u) - tile.x)),
            h: h.dir === "e" ? tile.h : Math.max(mh, Math.round((ev.clientY - area.top + 5) / p) - tile.y)
          };
        setLive({ list: resolve(h.from, h.id, to), id: h.id, kind: "size" });
      } else {
        const left = ev.clientX - h.ox - area.left,
          top = ev.clientY - h.oy - area.top;
        setLive({
          list: resolve(h.from, h.id, {
            x: Math.max(0, Math.min(12 - tile.w, Math.round(left / u))),
            y: Math.max(0, Math.round(top / p))
          }),
          id: h.id,
          kind: "move",
          at: { x: left, y: top }
        });
      }
    };
    const end = (ev: Event) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      removeEventListener("keydown", esc, true);
      const h = held.current;
      held.current = null;
      setLive(was => {
        if (was && h?.on && ev.type === "pointerup" && JSON.stringify(was.list) !== JSON.stringify(h.from))
          queueMicrotask(() => props.onLayout(was.list));
        return null;
      });
      if (h && !h.on && ev.type === "pointerup" && h.kind === "move") props.onOpen(t);
    };
    const esc = (ev: globalThis.KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopImmediatePropagation();
        end(new Event("pointercancel"));
      }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("keydown", esc, true);
  };

  /* on a phone the cards stand in their order: one goes a place up or down by changing places with its neighbour */
  const shift = (t: Tile, d: number) => {
    const line = [...layout].sort((a, b) => a.y - b.y || a.x - b.x),
      other = line[line.findIndex(x => x.id === t.id) + d];
    if (!other) return;
    const at = line.indexOf(other),
      next = line.filter(x => x.id !== t.id);
    next.splice(at, 0, t);
    props.onLayout(inOrder(next));
  };

  const keys = (e: KeyboardEvent<HTMLElement>, t: Tile) => {
    if (!edit || e.target !== e.currentTarget) return;
    const step: { [k: string]: [number, number] } = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    const mv = step[e.key];
    if (mv) {
      e.preventDefault();
      const [a, b] = mv,
        [mw, mh] = least(t);
      let next = layout;
      if (e.shiftKey)
        next = resolve(layout, t.id, {
          x: t.x,
          w: Math.max(mw, Math.min(12 - t.x, t.w + a)),
          h: Math.max(mh, t.h + b)
        });
      else
        for (let d = 1; d < 20; d++) {
          next = resolve(layout, t.id, { x: t.x + a * d, y: t.y + b * d });
          if (JSON.stringify(next) !== JSON.stringify(layout)) break;
        }
      props.onLayout(next);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      props.onKill(t);
    } else if (e.key === "Enter") {
      e.preventDefault();
      props.onOpen(t);
    }
  };

  const place = (t: Tile, i: number) => {
    /* on a phone a list is as tall as its lines; a chart needs a height to draw in; the funnel grows when its clients take a second line */
    if (size.phone) {
      const tall = t.h <= 3 ? 80 : t.t === "chart" ? Math.max(270, t.h * (t.s?.k === "table" ? 36 : 30)) : undefined;
      return { order: i, [t.s?.k === "flow" ? "minHeight" : "height"]: tall };
    }
    return { left: t.x * u, top: t.y * p, width: t.w * u - GAP, height: t.h * p - GAP };
  };
  const order = [...shown].sort((a, b) => a.y - b.y || a.x - b.x).map(t => t.id);

  return (
    <div className={`brd ${edit ? "ed9" : ""}`}>
      <div
        ref={box}
        className={`cv ${edit ? "mv" : ""}`}
        style={size.phone ? undefined : { height: (high + (edit ? 3 : 0)) * p - GAP }}
      >
        {size.w && slotId
          ? shown.filter(t => t.id === slotId).map(t => <i key="slot" className="sl9" style={place(t, 0)} />)
          : null}
        {size.w
          ? shown.map(t => {
              if (drag && t.id === drag.tile.id) return null;
              const lifted = live?.id === t.id && live.kind === "move",
                sizing = live?.id === t.id && live.kind === "size";
              const style = place(t, order.indexOf(t.id));
              return (
                <section
                  key={t.id}
                  data-id={t.id}
                  data-hm-tile={t.id}
                  className={`${tileClass(t)} ${lifted ? "lift" : ""} ${sizing ? "siz" : ""} ${flash === t.id ? "nw" : ""}`}
                  style={lifted && live.at ? { ...style, left: live.at.x, top: live.at.y } : style}
                  tabIndex={edit ? 0 : undefined}
                  aria-label={edit ? tileName(t) : undefined}
                  onPointerDown={e => down(e, t)}
                  onKeyDown={e => keys(e, t)}
                  onAnimationEnd={() => setFlash("")}
                >
                  {edit ? (
                    <span className="gr9">
                      <Icon name="grip-vertical" size={13} />
                    </span>
                  ) : null}
                  {props.body(t)}
                  {edit ? (
                    <>
                      <i className="hz e" data-hz="e" />
                      <i className="hz s" data-hz="s" />
                      <i className="hz se" data-hz="se" />
                      <div className="tb9">
                        <Hit
                          label={t.t === "chart" ? "Edit chart" : "List settings"}
                          data-x="chart"
                          data-hm-tool="edit"
                          onClick={() => props.onOpen(t)}
                        >
                          <Icon name="sliders-horizontal" size={13} />
                        </Hit>
                        {size.phone ? (
                          <>
                            {/* no drag under a finger: a card goes up or down a place */}
                            <Hit label="Move up" data-hm-tool="up" onClick={() => shift(t, -1)}>
                              <Icon name="arrow-up" size={13} />
                            </Hit>
                            <Hit label="Move down" data-hm-tool="down" onClick={() => shift(t, 1)}>
                              <Icon name="arrow-down" size={13} />
                            </Hit>
                          </>
                        ) : null}
                        <Hit label="Duplicate" data-x="copy" data-hm-tool="copy" onClick={() => props.onCopy(t)}>
                          <Icon name="copy" size={13} />
                        </Hit>
                        <Hit label="Remove" data-x="kill" data-hm-tool="kill" onClick={() => props.onKill(t)}>
                          <Icon name="trash-2" size={13} />
                        </Hit>
                      </div>
                      {sizing ? <b className="bg9">{WIDTH[t.w] ?? `${t.w} of 12`}</b> : null}
                    </>
                  ) : size.phone ? null : (
                    <Hit
                      className="pn9"
                      label={`${t.t === "chart" ? "Edit chart" : "List settings"}: ${tileName(t)}`}
                      data-x={t.t === "chart" ? "chart" : "opts"}
                      data-hm-pen={t.id}
                      onClick={() => props.onOpen(t)}
                    >
                      <Icon name="sliders-horizontal" size={13} />
                    </Hit>
                  )}
                </section>
              );
            })
          : null}
      </div>
    </div>
  );
}
