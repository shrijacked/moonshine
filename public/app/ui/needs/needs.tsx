/* The list of needs as cards or as a table, both of the same filtered list, with the open requests of the CRM under the
   cards. table.tsx holds the columns and views, needs-list.ts what is read and what a need can be made of. */
import { useEffect, useState } from "react";
import type { App, Need, Needs, ScreenView } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { Head, Title } from "../../_kit/react/page.tsx";
import { type Action, Menu, Popup } from "../../_kit/react/popup.tsx";
import { SaidLine } from "../missing.tsx";
import { Logo } from "../need-parts.tsx";
import * as list from "../needs-list.ts";
import type { CopyLine } from "../screen-need.ts";
import { O01NEEDLIST as need } from "../screen-need.ts";
import { exportActions, saveCsv } from "../table/files.ts";
import { FilterPill } from "../table/barline.tsx";
import { BigTable } from "../table/table.tsx";
import { APPWORDS } from "../words.ts";
import { useLines } from "../shape.ts";
import { Waiting } from "../waiting.tsx";
import { Cover, NewTile, Weeks } from "./cover.tsx";
import { NoNeed } from "./first.tsx";
import {
  closesSaid,
  counts,
  duplicate,
  idOf,
  leftOf,
  needsAt,
  needTable,
  owners,
  pause,
  review,
  stateOf,
  use,
  weeks
} from "./model.ts";
import { drawCell } from "./table.tsx";
import "../say/index.ts";
import "./needs.css";

function actions(K: App, X: Needs, n: Need): Action[] {
  const shut = need.shut(n),
    paused = n.state === "paused";
  return [
    { label: "Open the need", icon: "arrow-up-right", run: () => list.openNeed(K, X, n) },
    ...(shut
      ? [{ label: "Reopen", icon: "rotate-ccw", run: () => need.reopen(K, [n]) }]
      : [
          {
            label: paused ? "Start again" : "Pause the searches",
            icon: paused ? "play" : "pause",
            run: () => pause([n], !paused)
          }
        ]),
    { label: "Duplicate", icon: "copy", run: () => duplicate(n) },
    ...(shut
      ? []
      : [
          {
            label: "Close the need…",
            icon: "circle-x",
            apart: true,
            run: () => need.close(K, [n], document.activeElement)
          }
        ])
  ];
}

export function Dots({ K, X, n }: { K: App; X: Needs; n: Need }) {
  const [by, setBy] = useState<HTMLElement | null>(null);
  return (
    <>
      <Hit
        label={`Actions on ${n.need}`}
        className="o01nl-dots"
        aria-haspopup="menu"
        onClick={e => {
          e.stopPropagation();
          setBy(e.currentTarget);
        }}
      >
        <Icon name="ellipsis" />
      </Hit>
      {by ? <Menu by={by} label={`Actions on ${n.need}`} items={actions(K, X, n)} onClose={() => setBy(null)} /> : null}
    </>
  );
}

function Chip({ n }: { n: Need }) {
  const d = leftOf(n),
    s = stateOf(n);
  if (need.shut(n) || n.state === "paused")
    return (
      <span className="o01nl-dl p" data-say="needs:state" data-say-title={need.shut(n) ? s : "Paused"}>
        {need.shut(n) ? s : "Paused"}
      </span>
    );
  if (d == null) return null;
  return (
    <span
      className={`o01nl-dl ${d <= 10 ? "w" : ""}`}
      data-say="needs:days"
      data-say-line={n.closes ? `Closes ${closesSaid(n)}` : ""}
    >
      {d < 0 ? `${-d} days late` : `${d} days left`}
    </span>
  );
}

/** one need as a card; `team` names the team alone, when the client is already said above */
export function NeedCard({ K, X, n, team }: { K: App; X: Needs; n: Need; team?: boolean }) {
  const c = counts(n),
    fresh = review(n),
    by = weeks(n),
    added = by.at(-1) ?? 0,
    shut = need.shut(n),
    paused = n.state === "paused";
  return (
    <Cover
      name={n.need}
      sub={(team ? [n.clientTeam] : [n.client, n.clientTeam]).filter(Boolean).join(", ")}
      hue={n.client || n.need}
      quiet={paused || shut}
      mark={<Logo K={K} n={n} size="lg" />}
      open={() => list.openNeed(K, X, n)}
      hooks={{ "data-s-need": String(idOf(n)) }}
      chips={
        <>
          <Chip n={n} />
          <Dots K={K} X={X} n={n} />
        </>
      }
      end={<Faces who={owners(n)} size={20} />}
      figures={[
        [fresh, "To review", "needs:fig-rev"],
        [c[3] ?? 0, APPWORDS.stage(3), "needs:fig-rep"],
        [c[5] ?? 0, APPWORDS.stage(5), "needs:fig-sub"]
      ]}
      footer={
        <>
          <span data-say="needs:weeks" data-say-line={`${added} added this week`}>
            <Weeks by={by} />
          </span>
          <small data-say={shut ? "needs:col-end" : "needs:added"}>
            {shut ? (n.closes ? `Closes ${closesSaid(n)}` : "Closed") : added ? `+${added} this week` : "No new people"}
          </small>
          {shut ? (
            <Button small label="Open again" icon="rotate-ccw" onClick={() => need.reopen(K, [n])} />
          ) : paused ? (
            <Button small label="Start again" icon="play" onClick={() => pause([n], false)} />
          ) : (
            <Hit
              label={fresh ? `Review ${fresh}` : `Open ${n.need}`}
              className="ms-btn white sm o01nl-rev"
              onClick={() => list.openNeed(K, X, n)}
            >
              {fresh ? `Review ${fresh}` : "Open"}
              <Icon name="arrow-right" size={13} />
            </Hit>
          )}
        </>
      }
    />
  );
}

/** the open requests of the CRM that are no need yet, each with the button that makes it one */
function useCrm(K: App, X: Needs, q: string) {
  const old = list.copyOld(X);
  useEffect(() => {
    if (old) list.readCopy(K, X);
  }, [K, X, old]);
  useEffect(() => {
    list.search(K, q);
  }, [K, q]);
  const { rows, total, st, busy } = list.requests(X),
    wait = list.noRequests(K, X),
    reading = wait ? !!wait.reading : st === "wait",
    line = wait
      ? null
      : st === "off"
        ? "The CRM copy did not answer."
        : reading || rows.length
          ? ""
          : q
            ? `No open request in the CRM matches “${q}”.`
            : X.needs.some(n => n.boId)
              ? "Every open request of the CRM is a need already"
              : "No open request in the CRM";
  return { rows, total, st, busy, wait, line, reading };
}

const about = (r: CopyLine) =>
  [r.c || "No client in the CRM", r.team, String(r.d || "").replace(/^Received /, ""), r.ad ? `answer by ${r.ad}` : ""]
    .filter(Boolean)
    .join(", ");

function Request({ K, X, r, i }: { K: App; X: Needs; r: CopyLine; i: number }) {
  return (
    <article data-s-bgrow={String(i)}>
      <Logo K={K} n={{ client: r.c || "?", domain: "", tone: "soft" }} size="" />
      <span>
        <b title={r.t}>{r.t || "Untitled request"}</b>
        <small title={about(r)}>{about(r)}</small>
      </span>
      <Button
        small
        data-say="needs:create"
        label="Create the need"
        aria-label={`Create the need ${r.t}`}
        icon="plus"
        data-s-bgnew={String(i)}
        clickAction={() => list.createNeed(K, X, r)}
      />
    </article>
  );
}

function FromCrm({ K, X, crm }: { K: App; X: Needs; crm: ReturnType<typeof useCrm> }) {
  const { rows, total, st, busy, wait, line, reading } = crm,
    soon = useLines("requests", reading ? null : rows.length, 3);
  return (
    <section className="o01nl-crm">
      <Title
        said={line || (wait || reading ? null : total || null)}
        end={st === "off" && !wait ? <Button small label="Try again" onClick={() => list.readCopy(K, X)} /> : null}
      >
        <span data-say="needs:crm">Requests in the CRM</span>
      </Title>
      {reading ? (
        <Waiting
          label="Reading the open requests of the CRM"
          className="o01nl-rq grey"
          of="company"
          lines={soon}
          height={60}
        />
      ) : (
        <SaidLine said={wait} />
      )}
      {line || wait || reading ? null : (
        <div className="o01nl-rq">
          {rows.map((r, i) => (
            <Request key={r.id ?? r.si} K={K} X={X} r={r} i={i} />
          ))}
        </div>
      )}
      {!line && !wait && total > rows.length ? (
        <Button
          kind="quiet"
          small
          label={`Show more, ${rows.length} of ${total} shown`}
          isLoading={busy}
          onClick={() => list.moreRequests(K, X)}
        />
      ) : null}
    </section>
  );
}

function Page({ K, X, state }: { K: App; X: Needs; state: string }) {
  use(K, X);
  const T = needTable(),
    now = T.look(),
    look = T.layout(),
    crm = useCrm(K, X, T.state.q.trim()),
    [more, setMore] = useState<HTMLElement | null>(null),
    [asked, setAsked] = useState<HTMLElement | null>(null),
    [slot, setSlot] = useState<HTMLDivElement | null>(null),
    open = now.all.filter(n => !need.shut(n)).length,
    /* the count of "Late" is in the colour of a late date, and only when there is one */
    late = T.views(now.C, now.all).find(v => v.id === "late")?.n,
    byClient = T.state.group === "co",
    bulk = needsAt([...T.state.tick]);
  useEffect(() => {
    if (state === "table") T.setLayout("table");
  }, [T, state]);
  return (
    <div className={`ms-screen o01nl ${late ? "has-late" : ""}`}>
      <Head className="lb-head" title="Needs" count={<small className="o01nl-count">{open}</small>}>
        <div className="lb-slot" ref={setSlot} />
        {look === "table" && !crm.line && !crm.wait && !crm.reading ? (
          <Button
            kind="quiet"
            icon="inbox"
            /* a small window keeps the line whole: the number stands alone, and the name is read out and in its card */
            label={globalThis.matchMedia?.("(max-width: 1360px)").matches ? `${crm.total}` : `Requests ${crm.total}`}
            aria-label={`Requests ${crm.total}`}
            aria-haspopup="dialog"
            data-say="needs:tool-requests"
            data-s-requests=""
            onClick={e => setAsked(e.currentTarget)}
          />
        ) : null}
        <Button kind="icon" icon="ellipsis" label="More" aria-haspopup="menu" onClick={e => setMore(e.currentTarget)} />
        <Button kind="dark" icon="plus" label="New need" data-go="o01-newneed" />
      </Head>
      {more ? (
        <Menu
          by={more}
          label="More"
          items={[{ label: "Searches", icon: "search", run: () => K.go("o01-every-search") }, ...exportActions(K, T)]}
          onClose={() => setMore(null)}
        />
      ) : null}
      {asked ? (
        <Popup by={asked} label="Requests in the CRM" onClose={() => setAsked(null)} className="o01nl-asked">
          <div className="o01nl-rq">
            {crm.rows.map((r, i) => (
              <Request key={r.id ?? r.si} K={K} X={X} r={r} i={i} />
            ))}
          </div>
        </Popup>
      ) : null}
      <div className="ms-page">
        <BigTable
          K={K}
          T={T}
          bar={slot}
          pilled={["co", "own"]}
          pills={
            <>
              <FilterPill T={T} col="co" all="All clients" />
              <FilterPill T={T} col="own" all="All recruiters" />
            </>
          }
          draw={{
            name: n => (
              <span className="o01nl-who">
                <Logo K={K} n={n} size="sm" />
                <span>
                  <Hit label={n.need} data-tip={n.need} className="ms-open" onClick={() => list.openNeed(K, X, n)} />
                  <small>
                    {(T.state.hide.has("co") ? [n.client, n.clientTeam] : [n.clientTeam || n.client])
                      .filter(Boolean)
                      .join(", ")}
                  </small>
                </span>
                <Dots K={K} X={X} n={n} />
              </span>
            ),
            cell: drawCell,
            value: (c, v) => (c.id === "co" ? <b>{v}</b> : undefined)
          }}
          bulk={
            <>
              <Button
                small
                label="Pause the searches"
                icon="pause"
                onClick={() => {
                  pause(bulk, true);
                  T.untick();
                }}
              />
              <Button small label="Export" icon="download" onClick={() => saveCsv(K, T, "ticked")} />
              <Button
                small
                label={`Close ${T.many(bulk.length)}…`}
                icon="circle-x"
                onClick={e => need.close(K, bulk, e.currentTarget)}
              />
            </>
          }
          card={n => <NeedCard K={K} X={X} n={n} team={byClient} />}
          after={
            T.state.view === "all" && !T.state.q && !T.state.tick.size ? (
              <NewTile label="New need" onClick={() => K.go("o01-newneed")} />
            ) : undefined
          }
        />
        {look === "cards" ? <FromCrm K={K} X={X} crm={crm} /> : null}
      </div>
    </div>
  );
}

const NeedsList: ScreenView = ({ K, state }) => {
  const X = need.data(K);
  if (!X.count(X.needs)) return <NoNeed K={K} />;
  return <Page K={K} X={X} state={state} />;
};

export default NeedsList;
