/* The People page: everyone the CRM and the searches hold, in one table. The painting says how many and how fresh the copy of the CRM is; under
   it, how far the people in needs are, then the table. state.ts and the files beside it hold the state and the rules; this page draws them. */

import { Button as Plain } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { type ReactNode, useEffect, useState } from "react";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Button } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { CopyAge, CopyNotice } from "../copying.tsx";
import { LastImportLine } from "../import/last.tsx";
import { SaidBlock } from "../missing.tsx";
import { AddToSequence } from "../sequences/pick.tsx";
import { exportActions, saveCsv } from "../table/files.ts";
import { useLines } from "../shape.ts";
import { FilterPill } from "../table/barline.tsx";
import { BigTable } from "../table/table.tsx";
import { addToCrm, addToSequence, askRemove, openAdd, openNew, ticked, tickedHeld } from "./actions.ts";
import { Average, drawPeople, PersonCard } from "./cells.tsx";
import { all, CP, LIST, only, readView, viewFailed } from "./copy.ts";
import { doublesSaid, pairCount } from "./doubles.ts";
import { crmHere, data, here, mode, Q, type Source, sourceOf, sources, table } from "./members.ts";
import { openRow, PersonPanel } from "./panel.tsx";
import { many } from "./said.ts";
import { arrive, enter, openSheet } from "./state.ts";
import { Windows } from "./windows.tsx";
import "../say/index.ts";
import { WaitingCount } from "../waiting.tsx";
import "./people.css";

/** where the people come from, the empty sources left out */
function sourcesOf(K: App) {
  const own = mode.copy ? only(K) : here(K),
    { candidate = 0, resource = 0, file = 0 } = CP.st?.counts ?? {},
    copied: { [source in Source]?: number } = mode.copy ? { CRM: candidate + resource - file, file } : {},
    of = (s: Source) => (copied[s] ?? 0) + own.filter(p => sourceOf(K, p) === s).length,
    said = (["CRM", "file", "search", "cv", "hand"] as const)
      .filter(of)
      .map(s => `${sources()[s].label} ${many(of(s))}`);
  return said.length ? `Sources: ${said.join(" · ")}` : "No source yet";
}

/** the head of the page: how many people, and what is done to the list */
export function Totals({ K, children }: { K: App; children?: ReactNode }) {
  /* the copy of the CRM has not said yet what it holds: there is no figure to show, not even 0 */
  const unread = mode.copy && !CP.st,
    total = mode.copy ? all(K) : here(K).length;
  return (
    <Head
      className="lb-head pp-head"
      title="People"
      count={
        unread ? (
          <WaitingCount of="people" />
        ) : (
          <span data-pp-total="" data-pp-sources="" data-say="people:total" data-say-line={sourcesOf(K)}>
            {many(total)}
          </span>
        )
      }
    >
      {children}
    </Head>
  );
}

/** what is done to the whole list, behind one button */
function More({ K, gone, bare }: { K: App; gone: number; bare: boolean }) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    /* on a phone the head holds one line: the duplicates stand in this menu */
    narrow = globalThis.matchMedia?.("(max-width: 760px)").matches,
    items = [
      ...(narrow && !bare
        ? [{ label: doublesSaid(K), icon: "copy", run: () => openSheet("dup"), hooks: { "data-pp-open": "dup" } }]
        : []),
      ...(data(K).real ? [] : [{ label: "Import CVs", icon: "upload", run: () => openNew("cv") }]),
      { label: "New search", icon: "search", run: () => K.go("o01-search") },
      ...exportActions(K, table()),
      ...(bare && !gone
        ? []
        : [
            {
              label: gone ? `${many(gone)} removed` : "Removed: none yet",
              icon: "trash-2",
              run: () => openSheet("removed"),
              hooks: { "data-pp-open": "removed" }
            }
          ])
    ];
  return (
    <>
      <Button
        kind="icon"
        icon="ellipsis"
        label="More"
        aria-haspopup="menu"
        data-pp-more=""
        onClick={e => setBy(e.currentTarget)}
      />
      {by ? <Menu by={by} label="More" items={items} onClose={() => setBy(null)} /> : null}
    </>
  );
}

type Does = [id: string, label: string, icon: string, on: () => void];
function Bulk({ K }: { K: App }) {
  const crm: Does[] = crmHere(K) ? [["crm", "Add to the CRM", "database", () => addToCrm(K, ticked(K))]] : [];
  const does: Does[] = [
    ["need", "Add to a need", "briefcase", () => openAdd(K, ticked(K))],
    ...crm,
    ["csv", "Export CSV", "download", () => saveCsv(K, table(), "ticked")],
    ["rm", "Remove", "trash-2", () => askRemove(K, ticked(K))]
  ];
  return (
    <>
      <AddToSequence
        K={K}
        people={tickedHeld(K)}
        onPick={s => addToSequence(K, ticked(K), s)}
        button={{ "data-pp-bulk": "seq" }}
      />
      {does.map(([id, label, icon, on]) => (
        <Plain
          key={id}
          size="sm"
          variant="secondary"
          label={label}
          icon={<Icon name={icon} />}
          data-pp-bulk={id}
          onClick={on}
        />
      ))}
    </>
  );
}

/** nobody to list for a reason that is no filter: the copy does not answer, or nobody is here yet */
function noneFor(K: App) {
  if (mode.copy && CP.fail)
    return (
      <EmptyState
        data-pp-noanswer=""
        icon={<Icon name="cloud-off" size={22} />}
        title="The copy of the CRM did not answer"
        description="Try again, or open the view In a need: those people are kept here."
        actions={<Plain label="Try again" onClick={() => table().ask(true)} />}
      />
    );
  /* before the copy has said how many it holds, nobody is not what is known */
  if (mode.copy ? !CP.st || all(K) : here(K).length) return undefined;
  const said = LIST.body(false);
  return said && said !== "reading" ? <SaidBlock said={said} /> : undefined;
}

const PeoplePage: ScreenView = ({ K, state }) => {
  enter(K, state);
  useState(() => arrive(K));
  useEffect(() => LIST.follow());
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const beside = openRow(K),
    { removedPeople = 0 } = CP.st?.counts ?? {},
    gone = Q.removed.size + (mode.copy ? removedPeople : 0),
    total = mode.copy ? all(K) : here(K).length,
    doubles = pairCount(K),
    none = noneFor(K),
    /* nobody at all: nothing to filter, to sort or to compare */
    bare = !total && !CP.fail && !!none;
  /* a list that had nobody waits as one line the next time */
  useLines("people", bare ? 0 : null, 1);
  return (
    <div className="ms-screen pp">
      <Totals K={K}>
        <div className="lb-slot" ref={setSlot} />
        <CopyAge list={LIST} rows={total} />
        {bare || globalThis.matchMedia?.("(max-width: 760px)").matches ? null : (
          <Button
            kind="quiet"
            icon="copy"
            label={doublesSaid(K)}
            className={doubles ? "w" : ""}
            data-pp-open="dup"
            data-say="people:duplicates"
            onClick={() => openSheet("dup")}
          />
        )}
        <More K={K} gone={gone} bare={bare} />
        <Button kind="dark" icon="plus" label="Add a person" data-pp-new="hand" />
      </Totals>
      <div className="ms-page pp-page">
        {total && (LIST.running() || LIST.above()) ? <CopyNotice list={LIST} /> : <LastImportLine />}
        {viewFailed(table().state.view) ? (
          <p className="pp-failed" role="status" data-pp-viewfail="">
            Could not read the CRM
            <Button kind="quiet" label="Try again" onClick={() => void readView(table().state.view)} />
          </p>
        ) : null}
        {bare ? (
          none
        ) : (
          <BigTable
            K={K}
            T={table()}
            bar={slot}
            pilled={["needs", "status"]}
            pills={
              <>
                <FilterPill T={table()} col="needs" all="All needs" />
                <FilterPill T={table()} col="status" all="All steps" />
              </>
            }
            draw={drawPeople(K)}
            open={Q.open}
            bulk={<Bulk K={K} />}
            roll={rows => <Average K={K} rows={rows} />}
            card={r => <PersonCard K={K} r={r} />}
            none={none}
            wait={!total && !none}
          />
        )}
      </div>
      {beside ? <PersonPanel key={String(beside.id)} K={K} r={beside} /> : null}
      <Windows K={K} />
    </div>
  );
};

export default PeoplePage;
