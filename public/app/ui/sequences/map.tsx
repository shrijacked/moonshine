/* The path of one sequence as a map: the people on top, each step under the one before with its wait, and where the replies left.
   Each part is kept by its own key at its own place, so a change moves only what it touches. A step is carried with the pointer. */
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { Popup } from "../../_kit/react/popup.tsx";
import { addressOf } from "../person/address.ts";
import { SEQ } from "../screen-sequences.ts";
import { answered } from "../sequence-figures.ts";
import { APPWORDS } from "../words.ts";
import { CountsLost } from "./counts-lost.tsx";
import { stampOf, useFigures } from "./figures.ts";
import { gone, toneOf } from "./funnel.ts";
import type { Step } from "./ready.ts";
import { Ci } from "./signs.tsx";
import type { Seq } from "./types.ts";
import "../say/index.ts";

const W = 388,
  H0 = 66,
  OPEN = 132,
  GAP = 64,
  TOP = 46,
  FIRST_GAP = 38,
  RX = W + 40;
/** the figure on top counts people; those who answered before any step of ours stand at no step, and the tip says so */
const repliedTip = (all: number, after: number) =>
  all === after ? undefined : `${after} after a step, ${all - after} before`;
const keys = new WeakMap<Step, string>();
let made = 0;
const keyOf = (x: Step) => {
  let k = keys.get(x);
  if (!k) {
    made += 1;
    k = `k${made}`;
    keys.set(x, k);
  }
  return k;
};
const Some = ({ K, who, n }: { K: App; who: Person[]; n: number }) => (
  <span className="sq-avs">
    {who.slice(0, n).map(p => (
      <Html key={p.id ?? p.short} html={K.av(p, 20)} />
    ))}
    {who.length > n ? <em>+{who.length - n}</em> : null}
  </span>
);

const At = ({
  y,
  x = 0,
  h,
  w,
  className,
  children,
  ...rest
}: {
  y: number;
  x?: number;
  h?: number;
  w?: number;
  className: string;
  children?: ReactNode;
  [k: `data-${string}`]: string;
}) => (
  <div
    className={`sq-mp ${className}`}
    style={{ transform: `translate(${x}px, ${y}px)`, height: h, width: w }}
    {...rest}
  >
    {children}
  </div>
);

export function Path({ K, s }: { K: App; s: Seq }) {
  const chosen = SEQ.Q.step,
    people = SEQ.people(K, s),
    who = SEQ.readers(K, s).at(SEQ.Q.who % Math.max(1, SEQ.readers(K, s).length)),
    values = SEQ.valuesFor(K, s, who),
    runs = new Map(people.map(p => [p, SEQ.runOf(K, s, p)])),
    done = (p: Person) => Object.keys(runs.get(p)?.steps ?? {}).length,
    replied = people.filter(p => answered(runs.get(p))),
    waiting = people.filter(p => !runs.get(p)?.stopped),
    read = useFigures(0, stampOf()),
    figures = read?.get(s.id),
    locked = SEQ.locked(s),
    /* the steps up to this one keep their place: sent, or waiting in the queue */
    kept = SEQ.keptUpTo(s),
    canvas = useRef<HTMLDivElement>(null),
    [zoom, setZoom] = useState(() => Number(sessionStorage.getItem("sq-zoom") ?? 1) || 1),
    [drag, setDrag] = useState<{ from: number; to: number; y: number } | null>(null),
    [quiet, setQuiet] = useState(true),
    [list, setList] = useState<{ i: number; by: HTMLElement } | null>(null);
  useEffect(() => {
    /* a canvas narrower than the steps' column, as on a phone, starts with the column in sight between its edges, the words still
       readable; the replies beside it are a swipe away */
    const v = canvas.current,
      room = v ? v.clientWidth - 2 * Number.parseFloat(getComputedStyle(v).paddingLeft) : W;
    if (room < W) setZoom(Math.max(0.55, room / W));
    const f = requestAnimationFrame(() => setQuiet(false));
    return () => cancelAnimationFrame(f);
  }, []);
  const setZ = (z: number) => {
    const v = Math.max(0.55, Math.min(1.3, Math.round(z * 100) / 100));
    sessionStorage.setItem("sq-zoom", String(v));
    setZoom(v);
  };
  const order = s.steps.map((_, i) => i);
  if (drag) order.splice(drag.to, 0, ...order.splice(drag.from, 1));

  function carry(e: PointerEvent<HTMLElement>, from: number) {
    if (e.button || locked || from <= kept || s.steps.length < 2 || innerWidth < 761) return;
    const y0 = e.clientY,
      base = TOP + FIRST_GAP + from * (H0 + GAP);
    let on = false,
      to = from;
    const move = (q: globalThis.PointerEvent) => {
      const dy = (q.clientY - y0) / zoom;
      if (!on && Math.abs(dy) < 6) return;
      on = true;
      to = Math.max(kept + 1, Math.min(s.steps.length - 1, Math.round((base + dy - TOP - FIRST_GAP) / (H0 + GAP))));
      setDrag({ from, to, y: base + dy });
    };
    const off = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", lost);
      removeEventListener("lostpointercapture", lost, true);
    };
    /* the browser took the pointer (a scroll, a system gesture): the step goes back */
    const lost = (q: globalThis.PointerEvent) => {
      if (q.pointerId !== e.pointerId) return;
      off();
      setDrag(null);
    };
    const up = () => {
      off();
      if (!on) return;
      setDrag(null);
      const stop = (c: Event) => {
        c.stopImmediatePropagation();
        c.preventDefault();
      };
      addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", stop, true), 60);
      SEQ.moveStep(K, from, to);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", lost);
    addEventListener("lostpointercapture", lost, true);
  }

  let y = TOP;
  const parts: ReactNode[] = [],
    nodes: ReactNode[] = [],
    exits: number[] = [];
  order.forEach((o, i) => {
    const x = s.steps[o],
      w = s.steps[i],
      gap = i ? GAP : FIRST_GAP,
      on = o === chosen && !drag,
      h = on ? OPEN : H0,
      here = waiting.filter(p => done(p) === o),
      { n: sent, practice } = gone(figures?.[o]),
      left = replied.filter(p => done(p) === o + 1),
      text = SEQ.fill(SEQ.gist(x.b), values) || "No note";
    parts.push(
      // oxlint-disable-next-line react/no-array-index-key -- a wait belongs to its place, the steps move past it
      <At key={`l${i}`} y={y} x={W / 2} h={gap} className={`sq-line ${i ? "" : "first"}`}>
        <svg viewBox="0 0 10 7" aria-hidden="true">
          <path d="M1 1l4 4.4L9 1" />
        </svg>
      </At>
    );
    if (i)
      parts.push(
        // oxlint-disable-next-line react/no-array-index-key -- a wait belongs to its place, the steps move past it
        <At key={`w${i}`} y={y + gap / 2 - 16} w={W} className={`sq-wait ${w.cond ? "cd" : ""}`}>
          <span className="sq-chip" data-sq-wait="" data-say="sequences:days">
            <Button
              kind="icon"
              small
              icon="minus"
              label={`One day less before step ${i + 1}`}
              isDisabled={locked || w.d <= 3}
              onClick={() => SEQ.setWait(K, i, w.d - 1)}
            />
            <span>
              <Icon name={w.cond ? "git-branch" : "clock"} size={13} />
              {w.cond ? (
                <>
                  <em>{w.cond.toLowerCase()}</em>
                  then
                </>
              ) : null}
              <b>{w.d} days</b>
            </span>
            <Button
              kind="icon"
              small
              icon="plus"
              label={`One day more before step ${i + 1}`}
              data-sq-days=""
              isDisabled={locked || w.d >= 28}
              onClick={() => SEQ.setWait(K, i, w.d + 1)}
            />
          </span>
          {locked || i <= kept ? null : (
            <Button
              kind="icon"
              small
              className="sq-in"
              icon="plus"
              label={`Add a step before step ${i + 1}`}
              onClick={() => SEQ.insertStep(K, i)}
            />
          )}
        </At>
      );
    y += gap;
    const top = drag && o === drag.from ? drag.y : y;
    nodes.push(
      <li
        key={keyOf(x)}
        data-tip={SEQ.placeWhy(s, o) || undefined}
        className={`sq-mp sq-node ${toneOf(x.ch)} ${on ? "on" : ""} ${drag && o === drag.from ? "dr" : ""}`}
        style={{ transform: `translate(0px, ${top}px)`, height: h, width: W }}
        onPointerDown={e => carry(e, o)}
      >
        <Hit
          label={`${SEQ.CH[x.ch].l}, step ${o + 1}`}
          className="sq-hit"
          data-sq-step={String(o)}
          aria-current={on ? "step" : undefined}
          onClick={() => SEQ.selectStep(K, o)}
        />
        <header>
          <Ci ch={x.ch} plain />
          <span>
            <b>{SEQ.CH[x.ch].l}</b>
            <small>{text}</small>
          </span>
          <span className="sq-at">
            {here.length ? <Some K={K} who={here} n={3} /> : null}
            {on ? null : (
              <small>
                {sent ? `${sent} ${practice ? "practice" : "sent"}` : here.length || !read ? "" : "Not sent"}
              </small>
            )}
          </span>
        </header>
        {on ? (
          <div className="sq-figs">
            {[
              [practice ? "Practice" : "Sent", sent, "sent"],
              ["Wait", here.length, "wait"],
              [APPWORDS.stage(3), left.length, "stepreplied"],
              ["Reply rate", sent ? `${Math.round((left.length / sent) * 100)}%` : "–", "steprate"]
            ].map(([n, v, word]) => (
              <span key={n} className={v ? "" : "z"} data-say={`sequences:${word}`}>
                <b className="num">{v}</b>
                <small>{n}</small>
              </span>
            ))}
          </div>
        ) : null}
      </li>
    );
    if (left.length) {
      exits.push(y + H0 / 2);
      parts.push(
        <At key={`h${keyOf(x)}`} y={y + H0 / 2 - 1} x={W} w={RX - W + 2} className="sq-out" />,
        <At key={`c${keyOf(x)}`} y={y + H0 / 2 - 17} x={RX} className="sq-rc">
          <span data-say="sequences:stepreplied">
            <Hit
              label={`${left.length} replied after step ${o + 1}`}
              className="sq-rcb"
              onClick={e => setList({ i: o, by: e.currentTarget })}
            >
              <Some K={K} who={left} n={3} />
              <b className="num">{left.length}</b>
            </Hit>
          </span>
        </At>
      );
    }
    y += h;
  });
  const total = y + 84,
    width = exits.length ? RX + 118 : W,
    listed = list ? replied.filter(p => done(p) === list.i + 1) : [];
  const fit = () => {
    const v = canvas.current;
    if (v) setZ(Math.min(1, (v.clientHeight - 100) / total, (v.clientWidth - 60) / width));
  };
  return (
    <div className="sq-cvw">
      <CountsLost />
      <div
        ref={canvas}
        className="sq-cv"
        onWheel={e => {
          if (e.ctrlKey || e.metaKey) setZ(zoom * (1 - e.deltaY * 0.004));
        }}
      >
        <div className="sq-mpr" style={{ height: total * zoom, width: width * zoom }}>
          <div className={`sq-mps ${quiet ? "q0" : ""}`} style={{ width, height: total, transform: `scale(${zoom})` }}>
            <At y={0} w={W} className="sq-top">
              <span className="sq-chip" data-say="sequences:count">
                <Icon name="users-round" size={14} />
                <b>{s.people ? `${s.people} ${s.people === 1 ? "person" : "people"}` : "No one yet"}</b>
                {people.length ? <Some K={K} who={people} n={5} /> : null}
                {s.state === "archived" ? null : (
                  <Button
                    kind="icon"
                    small
                    icon="plus"
                    label="Add people"
                    data-sq-add-here=""
                    isDisabled={!!SEQ.needClosed(K, s)}
                    onClick={() => SEQ.askPeople(K)}
                  />
                )}
              </span>
            </At>
            {exits.length ? (
              <>
                <At key="rl" y={40} x={RX + 19} h={exits[exits.length - 1] - 40} className="sq-rail" />
                <At key="rh" y={4} x={RX} className="sq-rh">
                  <Button
                    kind="white"
                    icon="reply"
                    label={`${replied.length} replied`}
                    data-say="sequences:replied"
                    data-say-line={repliedTip(replied.length, replied.filter(p => done(p) > 0).length)}
                    onClick={() => SEQ.pickTab(K, "people")}
                  />
                </At>
              </>
            ) : null}
            {parts}
            <ol className="o01sq-steps">{nodes}</ol>
            <At key="le" y={y} x={W / 2} h={34} className="sq-line end" />
            {locked ? (
              <At key="ad" y={y + 34} w={W} className="sq-add">
                <span className="sq-chip">
                  <Icon name="lock" size={13} />
                  {SEQ.LOCKED}
                </span>
              </At>
            ) : (
              <At key="ad" y={y + 34} w={W} className="sq-add">
                <Button
                  icon="plus"
                  label="Add a step"
                  data-sq-addst=""
                  onClick={() => SEQ.insertStep(K, s.steps.length)}
                />
              </At>
            )}
          </div>
        </div>
      </div>
      <div className="sq-zoom">
        <Button kind="icon" small icon="minus" label="Smaller" onClick={() => setZ(zoom - 0.1)} />
        <b className="num" data-say="sequences:zoom">
          {Math.round(zoom * 100)}%
        </b>
        <Button kind="icon" small icon="plus" label="Larger" onClick={() => setZ(zoom + 0.1)} />
        <Button kind="icon" small icon="maximize" label="Fit to the page" onClick={fit} />
      </div>
      {list ? (
        <Popup
          by={list.by}
          label={`${APPWORDS.stage(3)} after this step`}
          className="sq-who"
          onClose={() => setList(null)}
        >
          <h3>
            {APPWORDS.stage(3)} after this step<span>{listed.length}</span>
          </h3>
          <div>
            {listed.map(p => (
              <Hit key={p.id ?? p.short} label={p.short} className="sq-mi" data-go="o01-person" data-arg={addressOf(p)}>
                <Html html={K.av(p, 24)} />
                <span>
                  {p.short}
                  <small>{p.current}</small>
                </span>
              </Hit>
            ))}
          </div>
        </Popup>
      ) : null}
    </div>
  );
}
