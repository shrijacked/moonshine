/* Searches of every need (view o01-every-search): one list on the app's shared table, with each search's need, what it found and its plan.
   A search opens in the Searches tab of its need; what is done to one (run, pause, plan, archive) is in its "..." and on a right click. */
import "../say/index.ts";
import { useMemo, useState } from "react";
import type { App, ScreenView, SearchRec } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { type Action, Menu } from "../../_kit/react/popup.tsx";
import { NoNeed } from "../needs/first.tsx";
import { FilterPill } from "../table/barline.tsx";
import { exportActions } from "../table/files.ts";
import { type Col, type Model, tableModel } from "../table/model.ts";
import type { TFilter, TSaved } from "../table/rules.ts";
import { BigTable } from "../table/table.tsx";
import { data, nameOf, R } from "./base.ts";
import { model } from "./model.ts";
import { pause, restoreAll, runNow } from "./moves.ts";
import { needAsk } from "./need-add.ts";
import { nextOf, rows, stateOf } from "./overview.ts";
import { DAY, timeWords } from "./schedule.ts";
import { ScheduleWindow } from "./schedule.tsx";
import { Window } from "./tab-card.tsx";
import { kindIcon } from "./tab-data.ts";
import "./every.css";

/** a line: a search of the list, by its place in the model */
type Line = { S: SearchRec; i: number };

const page: { K: App | null; T: Model<Line> | null } = { K: null, T: null };
const app = () => {
  if (!page.K) throw new Error("the list of searches is not drawn yet");
  return page.K;
};
/* a search saved with no need belongs to the first one, as its Searches tab has it (visit.ts) */
const needOfLine = (l: Line) => needAsk(app(), l.S) ?? data(app()).needs.find(n => n?.i === 0) ?? null;
const openSearch = (l: Line) => app().go("o01-searches", `s=${l.S.at}`);
/** the page's window that edits a search, kept beside the page state so the row menu and the right click reach it */
const editing: { open: (l: Line) => void } = { open: () => undefined };

/** what a search can have done to it from the list */
const acts = (l: Line): Action[] => {
  const K = app(),
    once = l.S.f.rep === "once";
  return [
    {
      label: "Run now",
      icon: "play",
      off: R.busy.has(l.i),
      run: () => runNow(K, l.i),
      hooks: { "data-sr-runnow": "" }
    },
    {
      label: l.S.paused ? "Resume" : "Pause",
      icon: l.S.paused ? "rotate-cw" : "pause",
      off: once,
      run: () => pause(K, l.S),
      hooks: { "data-sr-pause": "" }
    },
    { label: "Edit", icon: "pencil", run: () => editing.open(l), hooks: { "data-sr-edit": "" } }
  ];
};

const PLAN: { [rep: string]: [string, string] | undefined } = {
  hour: ["Hourly", "hours"],
  day: ["Daily", "days"],
  week: ["Weekly", "weeks"],
  month: ["Monthly", "months"]
};
/** when it runs again, in a few words */
const shortPlan = (l: Line) => {
  const f = l.S.f;
  if (f.rep === "once") return "Once";
  if (f.rep === "week" && f.n === 1 && [...(f.days ?? [])].sort().join() === "0,1,2,3,4") return "Weekdays";
  if (f.rep === "week" && f.n === 1 && f.days?.length === 1) return `${DAY[f.days[0]]}s`;
  const [one, unit] = PLAN[f.rep] ?? ["Once", ""];
  return f.n > 1 ? `Every ${f.n} ${unit}` : one;
};

type Made = Pick<Col<Line>, "icon" | "w" | "t" | "v"> & Partial<Col<Line>>;
/* each head opens its word of say/searches.ts; the state of one line says which it is */
const col = (id: string, l: string, made: Made): Col<Line> => ({
  id,
  l,
  g: "Searches",
  say: `searches:col-${id}`,
  ...made
});
const columns = (): Col<Line>[] => [
  col("need", "Need", { icon: "briefcase", w: 196, t: "enum", group: true, v: l => needOfLine(l)?.need ?? "" }),
  col("client", "Client", { icon: "building-2", w: 160, t: "enum", group: true, v: l => needOfLine(l)?.client ?? "" }),
  col("found", "Found", { icon: "users", w: 96, t: "num", v: l => l.S.found }),
  col("fresh", "New", { icon: "sparkles", w: 88, t: "num", v: l => l.S.fresh }),
  col("sched", "Schedule", { icon: "calendar-clock", w: 132, t: "text", v: shortPlan }),
  col("state", "State", {
    icon: "circle-dot",
    w: 128,
    t: "enum",
    group: true,
    v: l => stateOf(app(), l.S, l.i).label,
    sayCell: l => ({ say: "searches:col-state", line: `This one: ${stateOf(app(), l.S, l.i).label}` })
  }),
  col("last", "Last run", { icon: "clock", w: 168, t: "text", v: l => timeWords(l.S.last) }),
  col("next", "Next run", {
    icon: "calendar",
    w: 148,
    t: "text",
    v: l => (l.S.paused ? "Paused" : nextOf(app(), l.S))
  })
];

const stateView = (id: string, name: string, f: TFilter[]): TSaved => ({
  id,
  name,
  st: { f, sort: [], group: null, hide: ["need", "client"], calc: { found: "sum", fresh: "sum" } }
});
const inState = (label: string): TFilter[] => [{ c: "state", op: "in", v: [label] }];

const table = () =>
  (page.T ??= tableModel<Line>({
    id: "searches",
    title: "Searches",
    file: "searches",
    noun: ["search", "searches"],
    name: { l: "Search", g: "Search", w: 300, say: "searches:col-name", v: l => nameOf(l.S) },
    cols: columns,
    rows: () => rows(app()),
    key: l => l.S.at ?? l.i,
    cells: true,
    views: [
      { ...stateView("all", "All", []), say: "searches:view-all" },
      stateView("running", "Running", inState("Running")),
      stateView("scheduled", "Scheduled", inState("Scheduled")),
      stateView("paused", "Paused", inState("Paused")),
      stateView("fresh", "With new people", [{ c: "fresh", op: "gte", v: "1" }])
    ],
    menu: list => (list.length === 1 ? acts(list[0]).map(a => ({ label: a.label, icon: a.icon, on: a.run })) : []),
    open: id => {
      const l = rows(app()).find(x => (x.S.at ?? x.i) === id);
      if (l) openSearch(l);
    },
    say: words => app().toast(words),
    redraw: () => app().redraw()
  }));

/** the first column: the source of the search, its name, its need, and what can be done to it */
function Name({ l, menu }: { l: Line; menu: (el: HTMLElement, l: Line) => void }) {
  const need = needOfLine(l);
  return (
    <span className="ms-twho sx-ev-name" data-sr-open={l.i}>
      <span className="sx-ev-mark tile" aria-hidden="true">
        <Icon name={kindIcon(app(), l.S)} size={15} />
      </span>
      <span>
        <Hit label={nameOf(l.S)} data-tip={nameOf(l.S)} className="ms-open" onClick={() => openSearch(l)} />
        <small>{need?.need ?? "No need"}</small>
      </span>
      <Button
        kind="icon"
        icon="ellipsis"
        label={`Actions on ${nameOf(l.S)}`}
        aria-haspopup="menu"
        data-sr-acts={l.i}
        className="sx-ev-dots o01nl-dots"
        onClick={e => menu(e.currentTarget, l)}
      />
    </span>
  );
}

const cell = (c: Col<Line>, l: Line) => {
  if (c.id === "state") {
    const st = stateOf(app(), l.S, l.i);
    return (
      <span className="sx-ev-state" data-tone={st.tone} data-sr-state="">
        {st.label}
      </span>
    );
  }
  if (c.id === "fresh" && l.S.fresh) return <b className="sx-ev-new">{l.S.fresh}</b>;
  return undefined;
};

const Searches: ScreenView = ({ K }) => {
  page.K = K;
  const T = useMemo(table, []),
    [slot, setSlot] = useState<HTMLDivElement | null>(null),
    [by, setBy] = useState<{ el: HTMLElement; line: Line } | null>(null),
    [more, setMore] = useState<HTMLElement | null>(null),
    [edit, setEdit] = useState<Line | null>(null),
    M = model(K),
    all = rows(K),
    gone = M.L.filter(S => S.archived).length,
    /* the schedule of the window that edits a search */
    plan = R.sched == null ? null : M.L[R.sched],
    menu = (el: HTMLElement, line: Line) => setBy({ el, line }),
    extra: Action[] = [
      ...(gone
        ? [
            {
              label: `Restore ${gone} archived`,
              icon: "archive-restore",
              run: () => restoreAll(K),
              hooks: { "data-sr-unarch": "", "data-say": "searches:restore" }
            }
          ]
        : []),
      ...exportActions(K, T)
    ];
  editing.open = setEdit;
  return (
    <div className="ms-screen sx-every">
      <Head className="lb-head" title="Searches" count={<span data-say="searches:total">{all.length}</span>}>
        <div className="lb-slot" ref={setSlot} />
        <Button kind="icon" icon="ellipsis" label="More" aria-haspopup="menu" onClick={e => setMore(e.currentTarget)} />
        {data(K).open ? (
          <Button kind="dark" icon="plus" label="New search" data-go="o01-search" data-say="searches:new" />
        ) : null}
      </Head>
      {more ? <Menu by={more} label="More" items={extra} onClose={() => setMore(null)} /> : null}
      <div className="ms-page">
        <BigTable
          K={K}
          T={T}
          bar={slot}
          pilled={["need"]}
          pills={<FilterPill T={T} col="need" all="All needs" />}
          draw={{ name: l => <Name l={l} menu={menu} />, cell }}
          bulk={
            <Button
              kind="white"
              small
              icon="pause"
              label="Pause"
              data-say="searches:pause"
              onClick={() => {
                for (const l of rows(K))
                  if (T.state.tick.has(l.S.at ?? l.i) && !l.S.paused && l.S.f.rep !== "once") pause(K, l.S);
                T.untick();
              }}
            />
          }
          card={l => (
            <article className="sx-ev-card">
              <Name l={l} menu={menu} />
              <small>
                {[`${l.S.found} found`, l.S.fresh ? `${l.S.fresh} new` : "", stateOf(K, l.S, l.i).label]
                  .filter(Boolean)
                  .join(", ")}
              </small>
            </article>
          )}
        />
      </div>
      {by ? (
        <Menu by={by.el} label={`Actions on ${nameOf(by.line.S)}`} items={acts(by.line)} onClose={() => setBy(null)} />
      ) : null}
      {edit ? <Window K={K} S={edit.S} i={edit.i} field="" close={() => setEdit(null)} /> : null}
      {plan ? <ScheduleWindow K={K} S={plan} /> : null}
    </div>
  );
};

/* with no need at all there is nothing to search for: the page says how a search starts, with the ways to start a need */
const Page: ScreenView = props => {
  const X = data(props.K);
  return X.count(X.needs) ? (
    <Searches {...props} />
  ) : (
    <NoNeed
      K={props.K}
      title="No search yet"
      said="A search finds the people for a need, so it starts from one. Start a need here and its searches are listed on this page."
    />
  );
};
export default Page;
