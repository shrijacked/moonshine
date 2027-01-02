/* One search on the tab of a need: its head, what it looks for, the times it ran and the people it brought. */
import { useCross, useHeight } from "../cross.ts";
import { useEffect, useRef, useState } from "react";
import "../say/index.ts";
import type { App, SearchRec } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { useCut } from "../../_kit/react/tabs.tsx";
import { SaidLine } from "../missing.tsx";
import { keepSaid, madeWith } from "../search/made.ts";
import { everySource } from "../search/state.ts";
import type { SearchValue } from "../search/values.ts";
import { SearchWindow, searchValue } from "../search/window.tsx";
import { Going } from "../need/going.tsx";
import "../need/running.css";
import { blocked, closed, missing, sourceHead } from "../search-asked.ts";
import { AppStore } from "../store.ts";
import { APPSERVICE } from "../words.ts";
import { again, data, itemOf, nameOf, okOf, R } from "./base.ts";
import { Crm, Price } from "./confirm.tsx";
import { wordsOf } from "./crm.ts";
import { fieldsOf, put } from "./keep.ts";
import { lzEmpty, lzStart } from "./loosen.ts";
import { DefaultPlace } from "./default-place.tsx";
import { LooksNotes } from "./looks.tsx";
import { Loosen } from "./loosen.tsx";
import { model } from "./model.ts";
import { whenOf } from "./body.ts";
import { anyPlace } from "./edit.ts";
import { confirmRun, duplicate, openSchedule, pause, runNow, saveValue, stop, WHEN_OPT } from "./moves.ts";
import { needOfS } from "./need-add.ts";
import { nextOf, stateOf } from "./overview.ts";
import { best } from "./own.ts";
import { isRunning, peopleTable } from "./people-table.ts";
import { Results } from "./results.tsx";
import { timing } from "./timer.ts";
import { Miss, Strip } from "./strip.tsx";
import { chipsOf, dayHour, kindIcon, peopleFor, type Run, runsOf, toReview } from "./tab-data.ts";
import { listed, People } from "./tab-people.tsx";
import { Name, similar } from "./top.tsx";
import { isWd } from "./widen.ts";
import { Widen } from "./widen.tsx";

/** the dates of runs that added nobody, asked once of the server */
const SAID = new Map<string, string>();
function useDates(K: App, runs: Run[]) {
  const [, turn] = useState(0),
    ask = runs.filter(r => !r.at && !r.id.startsWith("r") && !r.id.startsWith("w") && !SAID.has(r.id)).map(r => r.id);
  useEffect(() => {
    if (!ask.length || !model(K).real || !AppStore || AppStore.off) return;
    let live = true;
    for (const id of ask) SAID.set(id, "");
    Promise.all(
      ask.map(id =>
        fetch(`/api/v3/people-search/run/${encodeURIComponent(id)}?count=1`)
          .then(r => (r.ok ? r.json() : null))
          .then((j: { at?: string | null } | null) => SAID.set(id, j?.at || ""))
          .catch(() => null)
      )
    ).then(() => live && turn(n => n + 1));
    return () => {
      live = false;
    };
  });
}

/** its state as the pill says it */
function pillOf(K: App, S: SearchRec, i: number): [string, string] {
  const { label } = stateOf(K, S, i),
    rep = S.f.rep !== "once";
  if (label === "Running") return ["Running", "blue"];
  if (label === "Scheduled" && rep) return ["Active", "good"];
  if (label === "Done") return ["Ran once", "grey"];
  if (label === "Scheduled") return ["Ran once", "grey"];
  return [label, label === "No result" || label === "Failed" ? "orange" : "grey"];
}
export function stateWords(K: App, S: SearchRec, i: number) {
  const [said] = pillOf(K, S, i);
  return said === "Active" ? S.sched || said : said;
}

function Head(props: {
  K: App;
  S: SearchRec;
  i: number;
  edit: () => void;
  back: () => void;
  table: boolean;
  setTable: (on: boolean) => void;
}) {
  const { K, S, i, edit, back, table, setTable } = props;
  const [by, setBy] = useState<HTMLElement | null>(null),
    running = isRunning() || !!S.o01skGo,
    [said, tone] = pillOf(K, S, i),
    once = S.f.rep === "once";
  return (
    <header className="sx-hd">
      <Button className="sx-bk" kind="quiet" small icon="arrow-left" label="Searches" data-nsx-list="" onClick={back} />
      <span className="sx-ic">
        <Icon name={kindIcon(K, S)} size={14} />
      </span>
      {R.ren ? (
        <Name K={K} S={S} />
      ) : (
        <h2 className="sx-name" data-tip={nameOf(S)}>
          {nameOf(S)}
        </h2>
      )}
      <span className={`ms-tag ${tone}`} data-sr-state="">
        {said}
      </span>
      {once ? null : (
        <Hit label="Change the schedule" className="sx-when" data-sr-sched={i} onClick={() => openSchedule(K, i)}>
          {S.sched}
        </Hit>
      )}
      <span className="sx-sp" />
      {running ? (
        <Button
          icon="square"
          label="Stop"
          {...{ [isRunning() ? "data-sr-stop" : "data-run-stop"]: "" }}
          onClick={e => stop(K, e.detail)}
        />
      ) : (
        <Button icon="play" label="Run now" data-sr-runnow={i} {...blocked(S)} onClick={() => runNow(K, i)} />
      )}
      <Button icon="pencil" label="Edit" data-sx-edit="" onClick={edit} />
      <Button
        kind="icon"
        icon="ellipsis"
        label={`More for ${nameOf(S)}`}
        aria-haspopup="menu"
        data-sx-more=""
        onClick={e => setBy(e.currentTarget)}
      />
      {by ? (
        <Menu
          by={by}
          label={`More for ${nameOf(S)}`}
          onClose={() => setBy(null)}
          items={[
            {
              label: "Rename",
              icon: "pencil-line",
              hooks: { "data-sr-ren": "" },
              run: () => {
                R.ren = true;
                again(K);
              }
            },
            { label: "Schedule", icon: "calendar-clock", run: () => openSchedule(K, i) },
            ...(once
              ? []
              : [
                  {
                    label: S.paused ? "Resume" : "Pause",
                    icon: S.paused ? "rotate-cw" : "pause",
                    hooks: { "data-sr-pause": "" },
                    run: () => pause(K, S)
                  }
                ]),
            { label: "Duplicate", icon: "copy", hooks: { "data-sr-dup": "" }, run: () => duplicate(K, S) },
            {
              label: table ? "Show the short list" : "Open as a table",
              icon: table ? "list" : "table-2",
              hooks: { "data-nsx-full": "" },
              run: () => setTable(!table)
            },
            {
              label: "Archive",
              icon: "archive",
              apart: true,
              hooks: { "data-sr-arch": "" },
              run: () => {
                S.archived = true;
                put(K, S, ["archived"]);
                back();
                K.toast(`${nameOf(S)}: archived`, () => {
                  S.archived = false;
                  put(K, S, ["archived"]);
                  again(K);
                });
              }
            }
          ]}
        />
      ) : null}
    </header>
  );
}

function Looks({ K, S, edit }: { K: App; S: SearchRec; edit: (field: string) => void }) {
  /* "left out" opens the first field that leaves something out; where it looks has no editor of its own */
  const fieldOf = (key: string) =>
    key === "no" ? (S.crit.find(g => g.exc.length)?.id ?? "") : key === "src" ? "" : key;
  return (
    <div className="sx-sec">
      <h3 data-say="need:looks">Looks for</h3>
      <div>
        {S.sentence && !S.named ? null : S.sentence ? <q className="sx-say">{S.sentence}</q> : null}
        {/* from whom a similar search starts, how deep it goes and how many it takes */}
        <p className="sx-sim-of">{similar(K, S)}</p>
        <div className="sx-chs">
          <DefaultPlace of={S} edit={() => edit("loc")} gone={() => anyPlace(K, S)} />
          {S.crit.some(c => c.id === "lang" && c.inc.length) ? null : (
            <Hit label="Any language" className="sx-ch" data-sx-chip="lang" onClick={() => edit("lang")}>
              <Icon name="languages" size={13} />
              <span>Any language</span>
            </Hit>
          )}
          {chipsOf(S).map(c => (
            <Hit
              key={c.key}
              label={c.full ?? c.text}
              className="sx-ch"
              data-tip={c.full}
              data-sx-chip={c.key}
              onClick={() => edit(fieldOf(c.key))}
            >
              <Icon name={c.icon} size={13} />
              <span>{c.text}</span>
              {c.more ? <b>+{c.more}</b> : null}
            </Hit>
          ))}
        </div>
        <LooksNotes K={K} S={S} />
      </div>
    </div>
  );
}

function Runs({
  K,
  S,
  runs,
  found,
  pick,
  setPick
}: {
  K: App;
  S: SearchRec;
  runs: Run[];
  found: number;
  pick: string;
  setPick: (v: string) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  useCut(row, pick);
  const next = S.paused ? "None" : nextOf(K, S),
    running = isRunning() || !!S.o01skGo,
    tile = (id: string, top: string, hour: string, line: string, live: boolean, none: boolean) => (
      <Hit
        key={id}
        label={`${top} ${hour}, ${line}`}
        role="radio"
        aria-checked={pick === id}
        className={`sx-rt ${pick === id && !running ? "on" : ""} ${none ? "nil" : ""}`}
        isDisabled={!live}
        data-sx-run={id}
        onClick={() => setPick(id)}
      >
        <span className="sx-rtin">
          <b>
            {top}
            {hour ? <i>{hour}</i> : null}
          </b>
          <small>{line}</small>
        </span>
      </Hit>
    );
  return (
    <div className="sx-sec">
      <h3 data-say="need:runs">Runs</h3>
      <div ref={row} className="sx-rs" role="radiogroup" aria-label="Runs">
        {runs.length || found
          ? tile("all", "All runs", "", `${found} ${found === 1 ? "person" : "people"}`, true, false)
          : null}
        {running ? (
          <span className="sx-rt go">
            <b>Now</b>
            <small>Running</small>
          </span>
        ) : null}
        {runs.map(r => {
          const [day, hour] = r.at ? dayHour(r.at) : ["Earlier", ""],
            /* the hour is said only when two runs share a day */
            twice = runs.filter(x => (x.at ? dayHour(x.at)[0] : "Earlier") === day).length > 1,
            line = r.label ?? (r.n == null ? "Ran" : r.n ? `${r.n} new` : "No one new");
          return tile(r.id, day, twice ? hour : "", line, !!r.who, !r.n);
        })}
        {!runs.length && !running && !found ? (
          <span className="sx-rt nil">{S.state === "Failed" ? "Did not run" : "Not run yet"}</span>
        ) : null}
        {next === "None" ? null : (
          <span className="sx-rt nx">
            <b>{next}</b>
            <small>
              <Icon name="clock" size={11} />
              Next run
            </small>
          </span>
        )}
      </div>
    </div>
  );
}

/** a search whose criteria are not confirmed: what it asks, the price and the one button that runs it */
function Confirm({ K, S, i }: { K: App; S: SearchRec; i: number }) {
  const crm = model(K).real && S.src === "CRM";
  return (
    <div className="sx-sec sx-confirm">
      <h3>First run</h3>
      <div>
        {crm ? <Crm K={K} S={S} /> : null}
        <div className="sx-go">
          <Button
            kind="dark"
            icon="play"
            label="Confirm and search"
            isDisabled={R.go != null}
            {...blocked(S)}
            data-c-run=""
            onClick={() => {
              if (crm && !best(K, S)) {
                S.bq = wordsOf(S).replace(/\s+/g, " ").trim();
                put(K, S, ["bq", "bkind"]);
              }
              confirmRun(K, S, i);
            }}
          />
          {closed(S) ? <SaidLine said={missing(S.src)} /> : <Price K={K} S={S} />}
        </div>
      </div>
    </div>
  );
}

/** the window of the criteria of a saved search */
export function Window(props: { K: App; S: SearchRec; i: number; field: string; close: () => void }) {
  const { K, S, i, field, close } = props;
  const X = data(K),
    [made] = useState(() => madeWith(itemOf(K, S), needOfS(K, S))),
    [value] = useState(() => {
      const fields = structuredClone(itemOf(K, S)?.fields ?? fieldsOf(X, S)),
        groups = X.groups.map(g => ({
          ...g,
          inc: [...(fields[g.id]?.inc ?? [])],
          exc: [...(fields[g.id]?.exc ?? [])]
        }));
      /* "when" is the search's own word for the window's option */
      for (const [id, values] of Object.entries(WHEN_OPT))
        if (fields[id]) Object.assign(fields[id], { oi: Math.max(0, values.indexOf(whenOf(S, id))) });
      const all = [...everySource()],
        sources = all.filter(s => String(S.src).includes(s));
      const held: SearchValue["fields"] = { ...fields, ...fieldsOf(X, S) };
      if (made.expr && held.key) held.key = { ...held.key, expr: made.expr };
      return {
        ...searchValue(groups, sources.length ? sources : all.slice(0, 1)),
        fields: held,
        ...made.said
      };
    });
  /* a press on a chip opens the window on its field: the field's own line is pressed once the window stands */
  useEffect(() => {
    if (!field) return;
    const wait = setTimeout(() => {
      const line = document.querySelector(`dialog[open] [data-s-grp="${CSS.escape(field)}"]`);
      if (line instanceof HTMLElement) line.click();
    });
    return () => clearTimeout(wait);
  }, [field]);
  return (
    <SearchWindow
      K={K}
      mode="saved"
      title={nameOf(S)}
      sub="Search criteria"
      value={value}
      way={made.opens}
      onClose={close}
      onSave={v => {
        keepSaid(itemOf(K, S), v);
        saveValue(K, S, v);
      }}
      onRun={() => {
        if (okOf(K, S)) runNow(K, i);
        else confirmRun(K, S, i);
      }}
      head={<Button small icon="calendar-clock" label="Schedule" onClick={() => openSchedule(K, i)} />}
    />
  );
}

/** the two lines of a search that shows nobody */
function emptySaid(S: SearchRec, ran: boolean, failed: boolean): [string, string] {
  if (failed) return [ran ? "The run failed" : "It did not run", "Nobody was added. Run it again once this is solved."];
  if (!ran) return ["Not run yet", "Run it to see who fits."];
  return S.found
    ? ["No one new in this run", "Everyone who fits was already in this need."]
    : ["Nobody found", "Change what it looks for, then run it again."];
}

export function SearchCard(props: {
  K: App;
  S: SearchRec;
  i: number;
  confirm: boolean;
  back: () => void;
  /** the people in the whole table, with its filters, its columns, the export and the ticked */
  table: boolean;
  setTable: (on: boolean) => void;
}) {
  const { K, S, i, confirm, back, table, setTable } = props;
  /* null: shut; else the field it opens on, "" for none */
  const [edit, setEdit] = useState<string | null>(null),
    /* the run picked is one search's: another search starts on all of its runs */
    [picked, setPicked] = useState({ at: S.at, run: "all" }),
    pick = picked.at === S.at ? picked.run : "all",
    setPick = (run: string) => setPicked({ at: S.at, run }),
    box = useRef<HTMLElement>(null),
    running = isRunning() || !!S.o01skGo,
    runs = runsOf(K, S, SAID),
    cur = runs.find(r => r.id === pick),
    rows = listed(K, S, running ? null : (cur?.who ?? null)),
    review = toReview(K, S).length,
    found = peopleFor(K, S).length,
    /* its last run failed and it holds nobody: nobody was looked for, so the criteria are not to blame */
    failed = S.state === "Failed" && !found,
    empty = emptySaid(S, !!runs.length, failed),
    nobody = !running && !found && (S.k === "e" || lzEmpty(S, running));
  useDates(K, runs);
  /* another search: the card stays, its words cross in and its height moves to the new one */
  useCross(
    box,
    S.at,
    ".sx-ic svg, .sx-name, .sx-hd .ms-tag, .sx-when, .sx-ch span, .sx-rt b, .sx-rt small, .sx-says, .sx-ppl > header > *, .sx-p:not(.sx-th) :is(b, small), .sx-p:not(.sx-th) .av, .ms-empty, .sx-confirm > div"
  );
  useHeight(box);
  /* a run that found nobody: what to loosen is counted, which costs nothing */
  if (!confirm && !S.lz && nobody) lzStart(K, data(K), S);
  /* the panel of a person walks the order of the table, which holds the whole search */
  if (R.person != null) peopleTable(K, S);
  return (
    <section ref={box} className="ms-card sx-op" data-sx-card={S.at}>
      <Head K={K} S={S} i={i} edit={() => setEdit("")} back={back} table={table} setTable={setTable} />
      <Looks K={K} S={S} edit={setEdit} />
      {confirm ? (
        <Confirm K={K} S={S} i={i} />
      ) : (
        <>
          <Runs K={K} S={S} runs={runs} found={found} pick={cur ? pick : "all"} setPick={setPick} />
          {!running && isWd(S) && S.at != null ? (
            <div className="sx-wide">
              <Widen K={K} S={S} />
            </div>
          ) : null}
          <div className="sx-ppl">
            <header>
              <h3>People found</h3>
              <small>
                {running
                  ? ""
                  : cur
                    ? dayHour(cur.at || "Earlier").join(" ")
                    : found && runs.length > 1
                      ? "By all runs"
                      : ""}
              </small>
              <span className="sx-sp" />
              {review && !running ? (
                <b className="sx-rv" data-say="need:review" data-say-line={`${review} to review`}>
                  {review} to review
                </b>
              ) : null}
              {found && !running ? (
                <Hit
                  label={table ? "Show the short list" : "Open as a table"}
                  className="sx-lk"
                  data-nsx-full=""
                  onClick={() => setTable(!table)}
                >
                  {table ? "Show the short list" : "Open as a table"}
                  <Icon name={table ? "list" : "arrow-up-right"} size={13} />
                </Hit>
              ) : null}
            </header>
            {running && !table ? (
              <Running S={S} here={rows.length} />
            ) : (
              <div className="sx-strip">
                <Strip K={K} S={S} />
              </div>
            )}
            {table && !nobody ? (
              <Results K={K} S={S} />
            ) : nobody ? (
              <Loosen K={K} S={S} />
            ) : rows.length || running ? (
              <People
                key={S.at}
                K={K}
                S={S}
                rows={rows}
                coming={running ? Math.max(1, runNowOf(S).total - rows.length) : 0}
              />
            ) : (
              <div className="ms-empty">
                <b>{empty[0]}</b>
                <span>{empty[1]}</span>
                {runs.length && !failed ? null : (
                  <Button icon="play" label="Run now" {...blocked(S)} onClick={() => runNow(K, i)} />
                )}
              </div>
            )}
            {table ? null : <Miss K={K} S={S} over={false} />}
          </div>
        </>
      )}
      {edit == null ? null : <Window K={K} S={S} i={i} field={edit} close={() => setEdit(null)} />}
    </section>
  );
}

/** how far the run of this search is: the sample counts its people by the clock; a run asked of the server says who came, of the most it takes */
function runNowOf(S: SearchRec) {
  const out = timing() ? R.run : null,
    held = out?.held ?? 0;
  return out
    ? { taken: out.read - held, total: out.tot - held }
    : { taken: Number(S.runP?.taken) || 0, total: Number(S.runP?.max) || Number(S.max) || 25 };
}
function Running({ S, here }: { S: SearchRec; here: number }) {
  const { taken, total } = runNowOf(S);
  return (
    <Going
      from={(S.src ?? "").split(" and ").map(sourceHead).join(" and ") || APPSERVICE.searchHead}
      here={here}
      of={taken && total ? { taken, total } : undefined}
    />
  );
}
