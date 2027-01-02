/* The side panel of a person, the one every page opens: give it the person and how to close it. It grows into the full page.
   docs/PANEL.md says how to use it. */
import "../say/index.ts";
import { mayAct } from "../table/letters.ts";
import "../../_kit/react/parts.css";
import "./view.css";
import "./move.css";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { App, Person } from "../../../../src/screen-types.ts";
import { useBack } from "../../_kit/react/back.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { judged, walkOrder } from "../need/walk.ts";
import { nextToJudge } from "../need-people.ts";
import { openAdd } from "../people/actions.ts";
import { Q } from "../people/members.ts";
import { AddToNeed } from "../people/windows.tsx";
import { O01NEEDPAGE } from "../screen-need.ts";
import { answers, listen } from "./live.ts";
import { grow } from "./move.ts";
import { changeStep } from "./view/act.ts";

import { Activity, itemsOf } from "./view/activity.tsx";
import { Career } from "./view/career.tsx";

import { byKey, Decide } from "./view/decide.tsx";
import { Actions, Marks, Who } from "./view/head.tsx";
import { OUT, PANEL } from "./view/kept.ts";
import { Match } from "./view/match.tsx";
import { ask, viewOf } from "./view/model.ts";
import { More } from "./view/more.tsx";
import { NeedLine } from "./view/need-row.tsx";
import { Picture, StepPick } from "./view/parts.tsx";
import { Skipped } from "./view/skipped.tsx";
import { madeOf } from "./view/stand.ts";

import { Notes } from "./view/notes.tsx";
import { Overview, type TabId } from "./view/tabs.tsx";

/** `acts`: how much the Activity tab holds */
export function tabsOf(v: ReturnType<typeof viewOf>, acts: number): [TabId, string, string][] {
  const met = v.criteria.filter(x => !x.r.pending && x.r.status === "met").length;
  return [
    ["overview", "Overview", ""],
    ["match", "Match", v.criteria.length ? `${met}/${v.criteria.length}` : ""],
    ["career", "Career", v.shown.jobs.length ? String(v.shown.jobs.length) : ""],
    ["activity", "Activity", acts ? String(acts) : ""],
    ["notes", "Notes", v.notes.length ? String(v.notes.length) : ""]
  ];
}

export type PersonPanelProps = {
  K: App;
  /** the person: their id (p.id), or the person themself */
  person: Person | string;
  onClose: () => void;
  /** where this person stands in the list the panel was opened from, and the way to the one before and after */
  nav?: { at: number; of: number; by: (step: number) => void };
  /** the place of the need the panel is about; their first open need without it */
  need?: number | null;
};

export function PersonPanel({ K, person, onClose, nav, need = null }: PersonPanelProps) {
  const p = typeof person === "string" ? K.P.find(x => String(x.id) === person) : person,
    box = useRef<HTMLDivElement>(null),
    [leaving, setLeaving] = useState(false),
    [tab, setTab] = useState<TabId>(PANEL.tab),
    [at, setAt] = useState(need),
    back = useRef<Element | null>(null);
  useSyncExternalStore(listen, answers);
  if (p) ask(K, p);
  const to = (t: TabId) => {
    PANEL.tab = t;
    setTab(t);
  };
  useLayoutEffect(() => {
    back.current = document.activeElement;
    box.current?.showPopover();
    box.current?.querySelector<HTMLElement>("aside")?.focus({ preventScroll: true });
    return () => {
      if (back.current instanceof HTMLElement && back.current.isConnected) back.current.focus({ preventScroll: true });
    };
  }, []);
  /* the code of the full page is read while the panel is open: it can grow into it without waiting */
  useEffect(() => {
    void import("./person.tsx");
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const done = setTimeout(onClose, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : OUT);
    return () => clearTimeout(done);
  }, [leaving, onClose]);
  const close = () => setLeaving(true);
  useBack(close, true);
  if (!p) return null;
  /* once decided, the next person of the list opens; on a need the person may leave the list, so the next one is named first */
  const moved = () => {
    if (!nav || nav.at < 0) return;
    if (K.S.view === "o01-need") {
      const P = O01NEEDPAGE,
        me = K.idx(p),
        ids = walkOrder();
      if (!ids.includes(me)) return;
      const go = (id: number | null) => {
        P.Q.person = id;
        P.again(K);
      };
      /* the verdict is in by now, so the list is judged as it stands; the panel moves once what was said is up */
      const next = nextToJudge(ids, me, judged);
      if (next === undefined) PANEL.done = true;
      queueMicrotask(() => {
        if (next === undefined) P.Q.walk = null;
        go(next ?? null);
      });
      return () => {
        P.Q.walk = ids;
        go(me);
      };
    }
    if (nav.at >= nav.of - 1) return;
    nav.by(1);
    return () => nav.by(-1);
  };
  const add = () => openAdd(K, [p]),
    v = viewOf(K, p, at),
    full = () => grow(K, p),
    part = { K, p, v, to },
    row = v.cur,
    decisions = !!row && !row.closed;
  return (
    <div ref={box} popover="manual" className={`ms-over pr-over ${leaving ? "out" : ""}`}>
      {/* the keyboard has Escape and the button Close */}
      <div className="ms-over-veil" role="presentation" onClick={close} />
      <aside
        className="ms-panel pr-panel pp-side"
        aria-label={v.name}
        tabIndex={-1}
        onKeyDown={e => {
          if (e.defaultPrevented || (e.target instanceof HTMLElement && e.target.closest("input,textarea"))) return;
          const k = e.key.toLowerCase();
          /* a letter typed in words is not a key (table/letters.ts) */
          if (!mayAct(e.nativeEvent)) return;
          if (k === "escape") close();
          else if (nav && (k === "j" || k === "k")) nav.by(k === "j" ? 1 : -1);
          else if (!(decisions && row && byKey(K, p, row, k, moved))) return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <div className="pr-cover">
          <span className="pr-top">
            {nav && nav.at >= 0 ? (
              <>
                <small data-ms-place="">
                  {(nav.at + 1).toLocaleString("en-GB")} of {nav.of.toLocaleString("en-GB")}
                </small>
                <Button
                  kind="icon"
                  small
                  icon="chevron-up"
                  label="Previous"
                  data-ms-walk="-1"
                  isDisabled={nav.at === 0}
                  onClick={() => nav.by(-1)}
                />
                <Button
                  kind="icon"
                  small
                  icon="chevron-down"
                  label="Next"
                  data-ms-walk="1"
                  isDisabled={nav.at >= nav.of - 1}
                  onClick={() => nav.by(1)}
                />
              </>
            ) : null}
            <More K={K} p={p} v={v} />
            <Button kind="icon" small icon="maximize-2" label="Full profile" data-pp-full="" onClick={full} />
            <Button kind="icon" small icon="x" label="Close" data-ms-close="" data-tip="Close (Esc)" onClick={close} />
          </span>
        </div>
        <div className="pr-id">
          <Picture K={K} p={p} size={76} />
          {row ? <StepPick v={row.step} off={row.closed} onPick={s => changeStep(K, p, row, s)} /> : null}
        </div>
        <Who K={K} p={p} v={v} />
        <Actions K={K} p={p} v={v} to={to} />
        <div className="pr-tabs" role="tablist" aria-label="Parts of the person">
          {tabsOf(v, itemsOf(K, p, v).length).map(([id, label, n]) => (
            <Hit
              key={id}
              role="tab"
              label={label}
              aria-selected={tab === id}
              data-pn-tab={id}
              data-say={`person:tab-${id}`}
              onClick={() => to(id)}
            >
              {label}
              {n ? <small>{n}</small> : null}
            </Hit>
          ))}
        </div>
        <Skipped K={K} p={p} n={row?.n} />
        <div className="pr-body" role="tabpanel" key={`${tab}${v.id}`}>
          {tab === "match" ? (
            <Match {...part} />
          ) : tab === "career" ? (
            <Career {...part} />
          ) : tab === "activity" ? (
            <Activity {...part} />
          ) : tab === "notes" ? (
            <Notes {...part} />
          ) : (
            <Overview {...part} />
          )}
          {v.needs.length ? (
            <section className="pr-s">
              <h3>
                <span data-say="person:sec-needs">Needs</span>
              </h3>
              {v.needs.map(n => (
                <div key={n.n} className={`pr-nd ${n.n === row?.n ? "on" : ""}`} data-pp-need={n.n}>
                  <NeedLine
                    K={K}
                    n={n}
                    on={n.n === row?.n}
                    said={n.closed || n.step}
                    tip={n.n === row?.n ? madeOf(K, p, v) : undefined}
                    pick={() => setAt(n.n)}
                  />
                </div>
              ))}
            </section>
          ) : null}
          <Marks K={K} p={p} />
        </div>
        <footer className="pr-ft">
          {decisions && row ? (
            <Decide K={K} p={p} row={row} moved={moved} />
          ) : v.needs.length ? (
            <Button label="Open the full profile" data-pp-full="" onClick={full} />
          ) : (
            <Button kind="dark" icon="briefcase" label="Add to a need" data-pp-addone="" onClick={add} />
          )}
        </footer>
      </aside>
      {/* the page of People draws its own windows */}
      {Q.sheet === "add" && K.S.view !== "o01-people" ? <AddToNeed K={K} /> : null}
    </div>
  );
}
