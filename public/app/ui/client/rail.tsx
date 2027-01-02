/* Left of every tab: the client, the ways to act on it, and what the CRM says of it. */

import { TextInput } from "@astryxdesign/core/TextInput";
import { type ReactNode, useState } from "react";
import { hueOf } from "../../_kit/mark.ts";
import { Button, Hit } from "../../_kit/react/button.tsx";
import { Face, Icon } from "../../_kit/react/kit.tsx";
import { Menu, Popup } from "../../_kit/react/popup.tsx";
import { useLines } from "../shape.ts";
import { LeftCrm } from "../table/cells.tsx";
import { short } from "./days.ts";
import { again, LIST, pickTab } from "./page.ts";
import { Level, Mark } from "./parts.tsx";
import { aboutOf, nameOf, writeAbout } from "./record.ts";
import type { Visit } from "./types.ts";

type Own = "owner" | "since" | "size";
const ASK: { [f in Own]: [ask: string, label: string] } = {
  owner: ["Set an owner", "Owner"],
  since: ["Set a date", "Client since"],
  size: ["Set a size", "Size"]
};

/** the fact a person wrote here, else the CRM's, else the way to write one */
function Fact({ v, field, crm }: { v: Visit; field: Own; crm?: string | null }) {
  const [by, setBy] = useState<HTMLElement | null>(null),
    [ask, label] = ASK[field],
    { id } = v.rec.client,
    kept = aboutOf(id)[field] ?? "",
    [text, setText] = useState(kept),
    keep = (value: string) => {
      writeAbout(id, { [field]: value.trim() });
      setBy(null);
      again();
    },
    shown = (said: string) =>
      field === "owner" ? (
        <span className="cl-own">
          <Face who={{ n: said, i: "" }} size={20} />
          {said}
        </span>
      ) : (
        said
      );
  const said = kept || crm || "";
  return (
    <>
      <Hit
        label={said ? `${label}: ${said}. Change it` : ask}
        className={`cl-set ${said ? "" : "cl-lk"}`}
        data-cl2-set={field}
        onClick={e => {
          setText(said);
          setBy(e.currentTarget);
        }}
      >
        {said ? shown(said) : ask}
      </Hit>
      {by && field === "owner" ? (
        <Menu
          by={by}
          label={ask}
          items={[
            ...v.K.T.members.map(m => ({ label: m.n, run: () => keep(m.n) })),
            ...(kept ? [{ label: crm ? "Use the CRM's" : "Nobody", apart: true, run: () => keep("") }] : [])
          ]}
          onClose={() => setBy(null)}
        />
      ) : null}
      {by && field !== "owner" ? (
        <Popup by={by} label={ask} onClose={() => setBy(null)}>
          <div className="cl-ask">
            <TextInput
              label={label}
              hasAutoFocus
              placeholder={field === "since" ? "2024" : "50 to 200 people"}
              value={text}
              onChange={setText}
              onEnter={() => keep(text)}
            />
            <Button small kind="dark" label="Save" onClick={() => keep(text)} />
          </div>
        </Popup>
      ) : null}
    </>
  );
}

/** the CRM's number of the client and, where the copy can be made again, the one press that does it */
function Crm({ number }: { number?: string | null }) {
  const { words, copy, busy } = LIST.head();
  return (
    <span className="cl-crm" data-copy-age="">
      {number || "In the CRM"}
      {copy ? (
        <Button
          kind="icon"
          small
          icon="refresh-cw"
          label={words ? `Copy now. ${words}` : "Copy now"}
          data-tip={words || "Copy now"}
          data-copy-now=""
          isLoading={busy}
          onClick={copy}
        />
      ) : null}
    </span>
  );
}

export function Rail({ v, team }: { v: Visit; team(): void }) {
  const c = v.rec.client,
    last = c.lastContact,
    [mail, setMail] = useState<HTMLElement | null>(null),
    write = v.rec.contacts.filter(x => !x.removedAt && x.email),
    facts: [string, string, ReactNode][] = [
      [
        "globe",
        "Domain",
        c.domain ? (
          <a key="d" href={`https://${c.domain}`} target="_blank" rel="noopener">
            {c.domain}
          </a>
        ) : null
      ],
      ["layers", "Sector", c.sector],
      ["users-round", "Size", <Fact key="s" v={v} field="size" crm={c.staff} />],
      ["map-pin", "Town", [c.town, c.country].filter(Boolean).join(", ")],
      ["building-2", "Parent", c.parent?.name],
      ["user-check", "Owner", <Fact key="o" v={v} field="owner" crm={c.owner?.name} />],
      ["calendar", "Client since", <Fact key="y" v={v} field="since" crm={/^\d{4}/.exec(c.since ?? "")?.[0]} />],
      ["heart-handshake", "Relation", <Level key="r" of={c.relationship} />],
      [
        "clock",
        "Last contact",
        last?.at ? [short(last.at), last.type?.label?.toLowerCase()].filter(Boolean).join(", ") : ""
      ],
      ["database", "CRM", <Crm key="c" number={c.crmNumber} />]
    ];
  useLines("client-facts", facts.filter(f => f[2]).length, 6);
  return (
    <aside className="cl-id" data-hue={hueOf(c.name)} aria-label="About the client" data-cl2-card="about">
      <div className="cl-co" />
      <div className="cl-who">
        <span className="cl-mk">
          <Mark K={v.K} name={c.name} id={c.id} domain={c.domain} size="lg" />
        </span>
        <h1 data-cl2-name="">{c.name}</h1>
        {c.state?.label ? <span className="ms-tag grey">{c.state.label}</span> : null}
        {c.removedAt ? <LeftCrm /> : null}
      </div>
      <div className="cl-acts">
        <Button
          label="Email"
          icon="mail"
          aria-haspopup="menu"
          isDisabled={!write.length}
          onClick={e => setMail(e.currentTarget)}
        />
        <Button label="Note" icon="notebook-pen" onClick={() => pickTab("notes")} />
        <Button label="Team" icon="users-round" onClick={team} />
      </div>
      {mail ? (
        <Menu
          by={mail}
          label="Write to"
          items={write.map(x => ({
            label: nameOf(x),
            icon: "mail",
            run: () => window.location.assign(`mailto:${x.email}`)
          }))}
          onClose={() => setMail(null)}
        />
      ) : null}
      <dl>
        {facts.map(([icon, name, said]) =>
          said ? (
            <div key={name}>
              <dt data-say={`clients:fact-${icon}`} data-say-title={name}>
                <Icon name={icon} />
                {name}
              </dt>
              <dd>{said}</dd>
            </div>
          ) : null
        )}
      </dl>
    </aside>
  );
}
