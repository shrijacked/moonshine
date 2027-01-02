/* The client beside the list: how the work with it stands, its open needs, who to talk to and what happened last. It is the same side
   panel as a person's: it opens at the right, grows into the page, and walks through the lines of the list. */
import "../../_kit/react/parts.css";
import "../person/view.css";
import "../person/move.css";
import "../client/client.css";
import { List } from "@astryxdesign/core/List";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { hueOf } from "../../_kit/mark.ts";
import { useBack } from "../../_kit/react/back.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { agoDays, short } from "../client/days.ts";
import { needLines } from "../client/needs.ts";
import { ContactFace, Decides, Level, LineItem, LineState, Mark, roleOf, Small } from "../client/parts.tsx";
import { docOf, nameOf, visitOf } from "../client/record.ts";
import { timeline } from "../client/timeline.ts";
import type { ClientFound } from "../client/types.ts";
import { CopyAge } from "../copying.tsx";
import { growTo } from "../person/move.ts";
import { OUT } from "../person/view/kept.ts";
import { O01NEED } from "../screen-need.ts";
import { mayAct } from "../table/letters.ts";
import { Waiting } from "../waiting.tsx";
import { plural } from "../words.ts";
import { type ClientLine, LIST, newNeed, open, order, ownerName, readRecord, S, share, since, walk } from "./list.ts";

const Part = (props: { title: string; said: string; all?: () => void; none: string; children: ReactNode[] }) => (
  <section className="cls-part">
    <Small
      title={props.title}
      said={props.said}
      end={props.all ? <Button kind="quiet" small label="Open all" onClick={props.all} /> : null}
    />
    {props.children.length ? props.children : <p className="z">{props.none}</p>}
  </section>
);

function Read({ K, rec, go }: { K: App; rec: ClientFound; go: (tab: string) => void }) {
  const v = visitOf(K, rec),
    needs = needLines(v).filter(l => l.open),
    contacts = rec.contacts.filter(c => !c.removedAt),
    { decides } = docOf(rec.client.id),
    lines = timeline(v),
    past = lines.filter(l => !l.up);
  return (
    <>
      <Part
        title="Needs"
        said={`${needs.length} open`}
        none="No open need"
        all={rec.needs.length ? () => go("needs") : undefined}
      >
        {needs.slice(0, 4).map(l => {
          const { need } = l,
            at = need ? v.X.needs.indexOf(need) : -1,
            people = need ? O01NEED.count(need) : 0,
            said = [l.team, need ? plural(people, "person", "people") : l.said].filter(Boolean).join(", "),
            inner = (
              <span key="line" className="cls-row">
                <Icon name={need ? "briefcase" : "database"} />
                <span className="cl-grow">
                  <b>{l.title}</b>
                  <small>{said}</small>
                </span>
                <LineState l={l} />
              </span>
            );
          return need ? (
            <Hit
              key={l.key}
              label={`Open ${l.title}`}
              className="cl-go"
              data-cls-need={at}
              onClick={() => O01NEED.open(at)}
            >
              {inner}
            </Hit>
          ) : (
            <div key={l.key}>{inner}</div>
          );
        })}
      </Part>
      <Part
        title="Contacts"
        said={String(contacts.length)}
        none="No contact in the CRM"
        all={contacts.length > 3 ? () => go("contacts") : undefined}
      >
        {contacts.slice(0, 3).map(c => (
          <span key={c.id} className="cls-row">
            <ContactFace of={c} />
            <span className="cl-grow">
              <b>{nameOf(c)}</b>
              <small>{roleOf(c) || "No role stated"}</small>
            </span>
            {decides[c.id] ? <Decides /> : <small>{short(c.lastContact)}</small>}
          </span>
        ))}
      </Part>
      <Part
        title="Latest activity"
        said={String(lines.length)}
        none="No activity in the CRM yet"
        all={lines.length ? () => go("activity") : undefined}
      >
        {past.length
          ? [
              <List key="past" className="cl-whole">
                {past.slice(0, 3).map(l => (
                  <LineItem key={l.key} l={l} />
                ))}
              </List>
            ]
          : []}
      </Part>
    </>
  );
}

export function ClientPanel({ K, r }: { K: App; r: ClientLine }) {
  const rec = S.records.get(r.id),
    ids = order(),
    at = ids.indexOf(r.id),
    accepted = share(r),
    box = useRef<HTMLDivElement>(null),
    back = useRef<Element | null>(null),
    [leaving, setLeaving] = useState(false),
    close = () => setLeaving(true),
    to = (tab = "") => `client=${encodeURIComponent(r.id)}${tab ? `&tab=${tab}` : ""}`,
    go = (tab: string) => K.go("o01-client", to(tab)),
    full = () => growTo(() => K.go("o01-client", to()), "#view .cl-page");
  useLayoutEffect(() => {
    back.current = document.activeElement;
    box.current?.showPopover();
    box.current?.querySelector<HTMLElement>("aside")?.focus({ preventScroll: true });
    return () => {
      if (back.current instanceof HTMLElement && back.current.isConnected) back.current.focus({ preventScroll: true });
    };
  }, []);
  /* the code of the page is read while the panel is open: it can grow into it without waiting */
  useEffect(() => {
    void import("../client/client.tsx");
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const done = setTimeout(() => open(null), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : OUT);
    return () => clearTimeout(done);
  }, [leaving]);
  useBack(close, true);
  const facts: [string, ReactNode][] = [
    ["Relationship", <Level key="l" of={r.relationship} />],
    ["Accepted", accepted == null ? "No proposal yet" : `${accepted}%, ${r.accepted ?? 0} of ${r.sent} sent`],
    ["Last contact", agoDays(since(r))],
    ["Placed now", r.placedNow ?? 0],
    ["Owner", ownerName(r) || "Not assigned"]
  ];
  return (
    <div ref={box} popover="manual" className={`ms-over pr-over ${leaving ? "out" : ""}`}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the keyboard has Escape and the button Close */}
      <div className="ms-over-veil" role="presentation" onClick={close} />
      <aside
        className="ms-panel pr-panel pp-side cls-side"
        aria-label={r.name}
        data-hue={hueOf(r.name)}
        tabIndex={-1}
        onKeyDown={e => {
          if (e.defaultPrevented || (e.target instanceof HTMLElement && e.target.closest("input,textarea"))) return;
          const k = e.key.toLowerCase();
          if (!mayAct(e.nativeEvent)) return;
          if (k === "escape") close();
          else if (k === "j" || k === "k") walk(k === "j" ? 1 : -1);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <div className="pr-cover">
          <span className="pr-top">
            {at >= 0 ? (
              <>
                <small data-ms-place="">
                  {(at + 1).toLocaleString("en-GB")} of {ids.length.toLocaleString("en-GB")}
                </small>
                <Button
                  kind="icon"
                  small
                  icon="chevron-up"
                  label="Previous"
                  data-ms-walk="-1"
                  isDisabled={at === 0}
                  onClick={() => walk(-1)}
                />
                <Button
                  kind="icon"
                  small
                  icon="chevron-down"
                  label="Next"
                  data-ms-walk="1"
                  isDisabled={at >= ids.length - 1}
                  onClick={() => walk(1)}
                />
              </>
            ) : null}
            <Button kind="icon" small icon="maximize-2" label="Full page" data-pp-full="" onClick={full} />
            <Button kind="icon" small icon="x" label="Close" data-ms-close="" data-tip="Close (Esc)" onClick={close} />
          </span>
        </div>
        <div className="pr-id">
          <Mark K={K} name={r.name} id={r.id} domain={r.logo ? r.domain : ""} size="lg" />
        </div>
        <div className="pr-who">
          <h2>{r.name}</h2>
          <p>{[r.sector, r.town].filter(Boolean).join(", ")}</p>
        </div>
        <div className="pr-body cls-body">
          <dl className="cls-facts">
            {facts.map(([term, said]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{said}</dd>
              </div>
            ))}
          </dl>
          <p className="cls-copy">
            <CopyAge list={LIST} />
          </p>
          {!rec ? (
            <Waiting label="Reading the client" of="company" lines={4} height={44} />
          ) : rec.client ? (
            <Read K={K} rec={rec} go={go} />
          ) : (
            <p className="cls-off w">
              <span>This client could not be read. {rec.reason}</span>
              <Button small label="Try again" onClick={() => readRecord(r.id, true)} />
            </p>
          )}
        </div>
        <div className="cls-ft">
          <Button icon="plus" label="New need" data-cls-newneed={r.name} onClick={() => newNeed(r.name)} />
          <Button kind="dark" label="Open the page" data-cls-page="" onClick={() => go("")} />
        </div>
      </aside>
    </div>
  );
}
