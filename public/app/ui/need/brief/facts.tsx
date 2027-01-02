/* The facts of a need in two columns, in the order of the page of a new need. A value is kept in Moonshine only; a value of the CRM that a
   person typed over says so. */

import { Avatar } from "@astryxdesign/core/Avatar";
import { useEffect, useState } from "react";
import type { Need } from "../../../../../src/screen-types.ts";
import { Hit } from "../../../_kit/react/button.tsx";
import { Choose } from "../../../_kit/react/choose.tsx";
import { DateTime } from "../../../_kit/react/date.tsx";
import { Faces } from "../../../_kit/react/kit.tsx";
import { dayFull } from "../../need-dates.ts";
import { Logo } from "../../need-parts.tsx";
import { teamsOf } from "../../newneed/state.ts";
import { O01NEEDPAGE as P } from "../../screen-need.ts";
import { WaitingWord } from "../../waiting.tsx";
import { NewClient } from "../client.tsx";
import { type Field, factOf, fromCrm, readCrm, saveFact, setClient } from "../facts.ts";
import { noClient, type PartOf } from "../parts.tsx";
import { clientNames } from "../requests.ts";
import { Row, Typed, Value } from "./field.tsx";
import { TeamFaces } from "./team-faces.tsx";

const CHOICES = {
  contract: ["Permanent", "Fixed term", "Freelance", "Interim"],
  onsite: ["Remote", "1 day a week", "2 days a week", "3 days a week", "4 days a week", "On site"]
};
const DAYS = ["start", "closes", "end", "due"] as const;
type At = { which: "client" | "team" | Field; by: HTMLElement };

/** days a week on site, of five */
const daysOf = (said: string) => (said === "On site" ? 5 : Number(/^(\d)/.exec(said)?.[1] ?? 0));

const Empty = () => <span className="nd-br-empty">Empty</span>;

/** a fact as it reads, with the mark of a value typed over the CRM's */
function Said({ n, id, tag }: { n: Need; id: Field; tag?: boolean }) {
  const fact = factOf(n, id);
  if (fact.wait) return <WaitingWord label="Reading the CRM" width={90} />;
  if (!fact.said) return <Empty />;
  return (
    <>
      <span className={tag ? "nd-br-tag" : undefined} data-tip={fact.tip}>
        {fact.said}
      </span>
      {fact.more ? <small>{fact.more}</small> : null}
      {fact.edited ? (
        <small className="nd-br-edited" data-tip={fact.edited}>
          edited
        </small>
      ) : null}
    </>
  );
}

export function Facts({ K, n, bump, shut }: PartOf & { shut: boolean }) {
  const X = P.data(K),
    [at, setAt] = useState<At | null>(null),
    [making, setMaking] = useState<string | null>(null),
    who = (n.own || []).map(o => P.asMe(o)).filter(o => !!o?.n),
    fact = (id: Field) => factOf(n, id);
  useEffect(() => {
    readCrm(X, n, bump);
  }, [X, n, bump]);
  const keep = (id: Field, typed: string) => {
    if (saveFact(X, n, id, typed)) P.again(K);
  };
  const close = () => setAt(null);
  const clients = () => [...new Set([...X.needs.filter(x => x && !noClient(x)).map(x => x.client), ...clientNames(X)])];
  const typed = (id: Field, icon: string, label: string, person?: boolean) => (
    <Row id={id} icon={icon} label={label}>
      <Typed id={id} label={label} value={fact(id).value} off={shut} onKeep={v => keep(id, v)}>
        {person && fact(id).said ? <Avatar name={fact(id).said} size={20} /> : null}
        <Said n={n} id={id} tag={id === "place"} />
      </Typed>
    </Row>
  );
  const picked = (id: "contract" | "onsite", icon: string, label: string) => (
    <Row id={id} icon={icon} label={label}>
      <Value id={id} label={label} full={!!fact(id).said} off={shut} onPress={by => setAt({ which: id, by })}>
        {id === "onsite" && fact(id).said ? (
          <>
            <span className="nd-br-days" aria-hidden="true">
              {[1, 2, 3, 4, 5].map(d => (
                <i key={d} data-on={d <= daysOf(fact(id).said) || undefined} />
              ))}
            </span>
            <span>{fact(id).said.replace(" a week", "")}</span>
          </>
        ) : (
          <Said n={n} id={id} tag={id === "contract"} />
        )}
      </Value>
    </Row>
  );
  const dated = (id: Field, icon: string, label: string) => (
    <Row id={id} icon={icon} label={label}>
      <Value id={id} label={label} full={!!fact(id).said} off={shut} onPress={by => setAt({ which: id, by })}>
        {fact(id).said ? <span>{dayFull(fact(id).value) || fact(id).said}</span> : <Said n={n} id={id} />}
      </Value>
    </Row>
  );
  const none = noClient(n),
    dayId = DAYS.find(d => d === at?.which),
    reference = fromCrm(n) && fact("reference").said;
  /* column by column, the left one first: a phone's one column reads as the two columns do */
  return (
    <div className="nn-ps" data-s-client="" style={{ "--rows": reference ? 8 : 7 }}>
      <Row id="client" icon="building-2" label="Client">
        <span className="nd-br-client">
          <Value id="client" label="Client" full={!none} off={shut} onPress={by => setAt({ which: "client", by })}>
            {none ? (
              <Empty />
            ) : (
              <>
                <Logo K={K} n={n} size="xs" />
                <span data-tip={fromCrm(n) ? "From the CRM" : "Only in Moonshine"}>{n.client}</span>
              </>
            )}
          </Value>
          {none ? null : (
            <Hit
              label="Open the page of the client"
              className="nd-br-open"
              data-go="o01-client"
              data-arg={`client=${encodeURIComponent(n.client)}`}
            >
              Open
            </Hit>
          )}
        </span>
      </Row>
      <Row id="team" icon="network" label="Team">
        {none ? (
          <span className="nn-pv off">Pick a client first</span>
        ) : (
          <Value id="team" label="Team" full={!!n.clientTeam} off={shut} onPress={by => setAt({ which: "team", by })}>
            {n.clientTeam ? (
              <>
                <span>{n.clientTeam}</span>
                <TeamFaces client={n.client} team={n.clientTeam} />
              </>
            ) : (
              <Empty />
            )}
          </Value>
        )}
      </Row>
      {typed("contact", "user", "Asked by", true)}
      {picked("contract", "file-signature", "Contract")}
      {typed("salary", "wallet", fact("contract").said === "Freelance" ? "Day rate" : "Salary")}
      <Row id="owner" icon="user-check" label="Recruiters">
        <span className="nn-pv full">
          {who.length ? (
            <>
              <Faces who={who} size={20} />
              <span>{who.map(w => w.n.split(" ")[0]).join(", ")}</span>
            </>
          ) : (
            <Empty />
          )}
        </span>
      </Row>
      {dated("due", "calendar-clock", "Answer due")}
      {reference ? (
        <Row id="reference" icon="hash" label="Reference">
          <span className="nn-pv full num">{fact("reference").said}</span>
        </Row>
      ) : null}
      {typed("place", "map-pin", "Place")}
      {picked("onsite", "building", "On site")}
      {dated("start", "calendar", "Start")}
      {dated("closes", "calendar-clock", "Closes")}
      {typed("hire", "users-round", "To hire")}
      {dated("end", "calendar-check", "End")}
      {typed("expertise", "graduation-cap", "Expertise")}
      {at?.which === "client" ? (
        <Choose
          by={at.by}
          label="Client"
          options={clients().map(c => ({ id: c, label: c }))}
          chosen={none ? [] : [n.client]}
          onNew={name => {
            close();
            setMaking(name);
          }}
          onChange={([c]) => {
            setClient(X, n, c);
            P.again(K);
          }}
          onClose={close}
        />
      ) : null}
      {at?.which === "team" ? (
        <Choose
          by={at.by}
          label={`Team of ${n.client}`}
          options={[{ id: "", label: "The whole client" }, ...teamsOf(X, n.client).map(t => ({ id: t, label: t }))]}
          chosen={[n.clientTeam || ""]}
          onNew={t => {
            keep("team", t);
            close();
          }}
          onChange={([t]) => keep("team", t)}
          onClose={close}
        />
      ) : null}
      {at?.which === "contract" || at?.which === "onsite" ? (
        <Choose
          by={at.by}
          label={at.which === "contract" ? "Contract" : "On site"}
          options={["", ...CHOICES[at.which]].map(v => ({ id: v, label: v || "Empty" }))}
          chosen={[fact(at.which).value]}
          onChange={([v]) => keep(at.which === "contract" ? "contract" : "onsite", v)}
          onClose={close}
        />
      ) : null}
      {at && dayId ? (
        <DateTime
          by={at.by}
          label={at.which}
          day={fact(dayId).value}
          onChange={day => keep(dayId, day)}
          onClose={close}
        />
      ) : null}
      {making != null ? <NewClient K={K} n={n} first={making} close={() => setMaking(null)} /> : null}
    </div>
  );
}
