/* A picture: drag, wheel and buttons zoom it; where it was is kept while the page lives. */
import { useEffect, useRef, useState } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { blobUrl } from "../bytes.ts";
import { clamp } from "../html.ts";
import type { Drawn } from "./body.tsx";
import { Tool } from "./parts.tsx";

export function Picture({ id, file, place, ready }: Drawn) {
  const box = useRef<HTMLDivElement>(null),
    [natural, setNatural] = useState<{ w: number; h: number; base: number } | null>(null),
    [view, setView] = useState(() => ({
      z: typeof place.zoom === "number" ? place.zoom : 1,
      x: place.tx ?? 0,
      y: place.ty ?? 0
    })),
    from = useRef<{ x: number; y: number } | null>(null);
  place.zoom = view.z;
  place.tx = view.x;
  place.ty = view.y;
  const fit = () => setView({ z: 1, x: 0, y: 0 });
  const zoom = (by: number, cx?: number, cy?: number) =>
    setView(v => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return v;
      const z = clamp(v.z * by, 0.25, 8),
        px = (cx == null ? r.left + r.width / 2 : cx) - r.left - r.width / 2,
        py = (cy == null ? r.top + r.height / 2 : cy) - r.top - r.height / 2;
      return { z, x: px - (px - v.x) * (z / v.z), y: py - (py - v.y) * (z / v.z) };
    });
  const wheel = useRef(zoom);
  wheel.current = zoom;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      e.preventDefault();
      wheel.current(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
    };
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, []);
  return (
    <>
      <div className="ned-vtb">
        <Tool label="Zoom out" icon="zoom-out" onClick={() => zoom(0.8)} />
        <b className="ned-zv">{Math.round(view.z * 100)}%</b>
        <Tool label="Zoom in" icon="zoom-in" onClick={() => zoom(1.25)} />
        <Hit className="ned-btn sm" label="Fit" data-fit="" onClick={fit}>
          <Icon name="move-horizontal" size={13} />
          <span>Fit</span>
        </Hit>
      </div>
      {/* a picture is moved by hand; the zoom buttons do the same by keyboard */}
      <div
        className="ned-vimg"
        ref={box}
        onDoubleClick={e => (view.z > 1.01 ? fit() : zoom(2, e.clientX, e.clientY))}
        onPointerDown={e => {
          if (e.button !== 0) return;
          from.current = { x: e.clientX - view.x, y: e.clientY - view.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const at = from.current;
          if (at) setView(v => ({ z: v.z, x: e.clientX - at.x, y: e.clientY - at.y }));
        }}
        onPointerUp={() => {
          from.current = null;
        }}
      >
        <img
          alt=""
          draggable={false}
          src={blobUrl(id, file)}
          data-ready={natural ? "1" : undefined}
          style={
            natural
              ? {
                  width: natural.w,
                  height: natural.h,
                  transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px)) scale(${view.z * natural.base})`
                }
              : undefined
          }
          onLoad={e => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget,
              r = box.current;
            const base = r ? Math.min((r.clientWidth - 24) / w, (r.clientHeight - 24) / h, 1) || 1 : 1;
            setNatural({ w, h, base });
            ready();
          }}
        />
      </div>
    </>
  );
}
