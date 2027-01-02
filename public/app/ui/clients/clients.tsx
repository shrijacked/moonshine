/* The Clients page: the same clients as cards or as a table, filtered and sorted alike. list.ts holds the lines and the columns. */

import { EmptyState } from "@astryxdesign/core/EmptyState";
import { useEffect, useState } from "react";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Head } from "../../_kit/react/page.tsx";
import { Menu } from "../../_kit/react/popup.tsx";
import { agoDays } from "../client/days.ts";
import { Level, Mark } from "../client/parts.tsx";
import { copy } from "../client/sync.ts";
import { CopyAge, CopyNotice } from "../copying.tsx";
import { SaidBlock } from "../missing.tsx";
import { Cover, GreyCover, NewTile } from "../needs/cover.tsx";
import { notReady } from "../not-connected.ts";
import { many } from "../people/said.ts";
import { useLines } from "../shape.ts";
import { FilterPill } from "../table/barline.tsx";
import { exportActions, saveCsv } from "../table/files.ts";
import type { Col } from "../table/model.ts";
import { BigTable } from "../table/table.tsx";
import {
  arrive,
  beside,
  type ClientLine,
  enter,
  firstRead,
  LIST,
  needsHere,
  newNeed,
  open,
  openCount,
  ownerName,
  ownOnly,
  reload,
  S,
  said,
  since,
  table,
  withClient
} from "./list.ts";
import { NewClient, useCompany } from "./new.tsx";
import { OWN } from "./own.ts";
import { ClientPanel } from "./panel.tsx";
import "../say/index.ts";
import "../needs/needs.css";
import { WaitingCount, WaitingWord } from "../waiting.tsx";
import "./clients.css";

const about = (r: ClientLine) => [r.sector, r.town].filter(Boolean).join(", ");
const lastSaid = (r: ClientLine) => (since(r) == null ? "" : `Last contact ${agoDays(since(r)).toLowerCase()}`);
const logoOf = (r: ClientLine) => (r.logo ? r.domain : "");

function Card({ K, r }: { K: App; r: ClientLine }) {
  const own = ownOnly();
  return (
    <Cover
      name={r.name}
      sub={about(r)}
      hue={r.name}
      mark={<Mark K={K} name={r.name} id={own ? "" : r.id} domain={logoOf(r)} size="lg" />}
      open={() => open(r)}
      chips={
        r.relationship ? (
          <span className="cls-rel">
            <Level of={r.relationship} />
          </span>
        ) : null
      }
      figures={[
        [openCount(r), "Open needs", "clients:fig-open"],
        [withClient(r), "With the client", "clients:fig-with"],
        [r.placedNow ?? 0, "Placed", "clients:fig-placed"]
      ]}
      footer={
        <>
          <small data-say="clients:card-last">
            {lastSaid(r) || (own ? `${many(r.people ?? 0)} people in its needs` : "No contact noted")}
          </small>
          <Hit label={`Open ${r.name}`} className="ms-btn white sm o01nl-rev" onClick={() => open(r)}>
            Open
            <Icon name="arrow-right" size={13} />
          </Hit>
        </>
      }
    />
  );
}

const Name = ({ K, r }: { K: App; r: ClientLine }) => (
  <span className="o01nl-who">
    <Mark K={K} name={r.name} id={ownOnly() ? "" : r.id} domain={logoOf(r)} size="sm" />
    <span>
      <Hit label={r.name} className="ms-open" data-tip={r.name} onClick={() => open(r)} />
      <small>{about(r)}</small>
    </span>
  </span>
);

function cell(c: Col<ClientLine>, r: ClientLine) {
  switch (c.id) {
    case "rel":
      return <Level of={r.relationship} />;
    case "openreq": {
      const names = needsHere(r).map(n => n.need),
        more = openCount(r) - names.length;
      if (!names.length && !more) return <span className="z">None</span>;
      return (
        <span className="cls-nl">
          {names.map(n => (
            <i key={n} title={n}>
              {n}
            </i>
          ))}
          {more > 0 ? <i>{`${more} in the CRM only`}</i> : null}
        </span>
      );
    }
    case "owner": {
      const owner = ownerName(r);
      return owner ? (
        <span className="cls-own">
          <Face who={{ n: owner, i: "" }} size={20} />
          <span>{owner}</span>
        </span>
      ) : (
        <span className="z">Nobody</span>
      );
    }
    case "last":
      return <span className={since(r) == null ? "z" : ""}>{agoDays(since(r))}</span>;
    case "lastdays":
      return <span className="num">{since(r) ?? ""}</span>;
    case "with":
    case "placed":
    case "contacts": {
      const v = Number(c.v(r));
      return <span className={`num ${v ? "" : "z"}`}>{many(v)}</span>;
    }
  }
  return undefined;
}

/** what stands in place of the whole list: the copy did not answer, or holds no client and why */
function blank() {
  if (S.phase === "off")
    return (
      <EmptyState
        data-cls-off=""
        icon={<Icon name="cloud-off" size={22} />}
        title="The copy of the CRM did not answer"
        description={said()}
        actions={<Button label="Try again" data-cls-retry="" onClick={reload} />}
      />
    );
  const why = S.phase === "empty" && LIST.body(false);
  return why && why !== "reading" ? <SaidBlock said={why} /> : null;
}

const ClientsPage: ScreenView = ({ K, state }) => {
  enter(K, state);
  useState(() => arrive());
  useEffect(() => LIST.follow());
  const own = ownOnly(),
    T = table(),
    logos = copy.st?.logos,
    reading = firstRead(),
    gone = own ? null : blank(),
    company = useCompany(),
    [adding, setAdding] = useState(false),
    [more, setMore] = useState<HTMLElement | null>(null),
    [slot, setSlot] = useState<HTMLDivElement | null>(null),
    total = own ? OWN.rows.length : S.total,
    side = beside(),
    add = company ? () => setAdding(true) : null;
  /* a list that had nobody waits as one line the next time */
  useLines("clients", gone ? 0 : null, 1);
  return (
    <div className="ms-screen o01nl cls">
      <Head
        className="lb-head"
        title="Clients"
        count={
          gone ? null : (
            <small className="o01nl-count" data-cls-total={reading ? undefined : ""}>
              {reading ? <WaitingCount of="clients" /> : many(total)}
            </small>
          )
        }
        said={
          own ? (
            "From your needs"
          ) : S.phase === "part" ? (
            <WaitingWord label="Reading the other clients" />
          ) : S.short ? (
            "Some clients could not be read; reload to try again"
          ) : null
        }
      >
        <div className="lb-slot" ref={setSlot} />
        {own ? null : (
          <CopyAge
            list={LIST}
            rows={S.rows.length}
            tip={
              logos
                ? `Logos from the clients' web addresses: ${many(logos.found)} found, ${many(logos.none)} without one, ${many(logos.unknown)} to read`
                : undefined
            }
          />
        )}
        {exportActions(K, T).length ? (
          <Button
            kind="icon"
            icon="ellipsis"
            label="More"
            aria-haspopup="menu"
            onClick={e => setMore(e.currentTarget)}
          />
        ) : null}
        {add ? <Button kind="dark" icon="plus" label="New client" data-cls-new="" onClick={add} /> : null}
        {!add && notReady("crm") ? <Button kind="dark" icon="plus" label="New need" data-go="o01-newneed" /> : null}
      </Head>
      {more ? <Menu by={more} label="More" items={exportActions(K, T)} onClose={() => setMore(null)} /> : null}
      <div className="ms-page">
        {!own && S.rows.length ? <CopyNotice list={LIST} /> : null}
        {gone ?? (
          <BigTable
            K={K}
            T={T}
            bar={slot}
            open={S.open}
            wait={reading}
            pilled={["owner"]}
            pills={<FilterPill T={T} col="owner" all="All owners" />}
            draw={{ name: r => <Name K={K} r={r} />, cell }}
            bulk={<Button small label="Export CSV" icon="download" onClick={() => saveCsv(K, T, "ticked")} />}
            card={r => <Card K={K} r={r} />}
            soon={<GreyCover />}
            after={
              add ? (
                <NewTile label="New client" onClick={add} />
              ) : (
                <NewTile label="New need" onClick={() => newNeed()} />
              )
            }
          />
        )}
      </div>
      {side ? <ClientPanel key={side.id} K={K} r={side} /> : null}
      {adding ? <NewClient K={K} onClose={() => setAdding(false)} /> : null}
    </div>
  );
};

export default ClientsPage;
