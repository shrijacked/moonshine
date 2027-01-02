/* The facts of the need under its title, two columns of them: each one is pressed to be changed where it stands. */
import { useState } from "react";
import { Hit } from "../../_kit/react/button.tsx";
import { Choose } from "../../_kit/react/choose.tsx";
import { DateTime } from "../../_kit/react/date.tsx";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { dayWords } from "../need-dates.ts";
import { newOwner } from "../need-owner.ts";
import { pickTeam } from "./copy.ts";
import { ClientLogo } from "./parts.tsx";
import { S, set, teamsOf } from "./state.ts";
import type { PageFact, StepOf } from "./types.ts";

const CHOICES = {
  contract: ["Permanent", "Fixed term", "Freelance", "Interim"],
  onsite: ["Remote", "1 day a week", "2 days a week", "3 days a week", "4 days a week", "On site"]
};

const Row = ({ id, icon, label, children }: { id: string; icon: string; label: string; children: React.ReactNode }) => (
  <div className="nn-pr" data-nn-pr={id}>
    <span className="nn-pk">
      <Icon name={icon} size={15} />
      {label}
    </span>
    {children}
  </div>
);

export function Props({ K, X, onClient }: StepOf & { onClient: () => void }) {
  const [at, setAt] = useState<{ which: "team" | "closes" | "start" | "contract" | "onsite"; by: HTMLElement } | null>(
      null
    ),
    client = S.pool ? "No client" : S.client,
    who = newOwner(X);
  const fact = (id: PageFact) => S.facts[id] ?? "",
    keep = (id: PageFact, v: string) => set({ facts: { ...S.facts, [id]: v } }),
    typed = (id: PageFact, label: string) => (
      <input
        className="nn-pv"
        aria-label={label}
        placeholder="Empty"
        value={fact(id)}
        onChange={e => keep(id, e.target.value)}
        data-s-fact={id}
      />
    ),
    picked = (id: "contract" | "onsite", label: string) => (
      <Hit
        label={label}
        className={`nn-pv ${fact(id) ? "full" : ""}`}
        data-s-pick={id}
        onClick={e => setAt({ which: id, by: e.currentTarget })}
      >
        <span>{fact(id) || "Empty"}</span>
      </Hit>
    ),
    dated = (id: "start" | "closes", label: string, day: string) => (
      <Hit
        label={label}
        className={`nn-pv ${day ? "full" : ""}`}
        data-s-pick={id}
        onClick={e => setAt({ which: id, by: e.currentTarget })}
      >
        <span>{day ? dayWords(new Date(`${day}T12:00`)) : "Empty"}</span>
      </Hit>
    );
  /* column by column, the left one first: a phone's one column reads as the two columns do */
  return (
    <div className="nn-ps" style={{ "--rows": 6 }}>
      <Row id="client" icon="building-2" label="Client">
        <Hit label="Client" className={`nn-pv ${client ? "full" : "need"}`} data-s-pick="client" onClick={onClient}>
          {client && !S.pool ? <ClientLogo K={K} X={X} name={client} size="xs" /> : null}
          <span className={client ? "" : "nn-need"}>{client || "Choose a client"}</span>
        </Hit>
      </Row>
      <Row id="team" icon="network" label="Team">
        {S.client && !S.pool ? (
          <Hit
            label="Team"
            className={`nn-pv ${S.team ? "full" : ""}`}
            data-s-pick="team"
            onClick={e => setAt({ which: "team", by: e.currentTarget })}
          >
            <span>{S.team || "The whole client"}</span>
          </Hit>
        ) : (
          <span className="nn-pv off">{S.pool ? "No team" : "Pick a client first"}</span>
        )}
      </Row>
      <Row id="contact" icon="user" label="Asked by">
        {typed("contact", "Asked by")}
      </Row>
      <Row id="contract" icon="file-signature" label="Contract">
        {picked("contract", "Contract")}
      </Row>
      <Row id="salary" icon="wallet" label={fact("contract") === "Freelance" ? "Day rate" : "Salary"}>
        {typed("salary", "Salary")}
      </Row>
      <Row id="recruiters" icon="user-check" label="Recruiters">
        <span className="nn-pv full">
          <Faces who={who} size={20} />
          <span>{who.map(w => w.n.split(" ")[0]).join(", ")}</span>
        </span>
      </Row>
      <Row id="place" icon="map-pin" label="Place">
        <input
          className="nn-pv"
          aria-label="Place"
          placeholder="Empty"
          value={S.place ?? ""}
          onChange={e => set({ place: e.target.value || null })}
          data-s-place=""
        />
      </Row>
      <Row id="onsite" icon="building" label="On site">
        {picked("onsite", "On site")}
      </Row>
      <Row id="start" icon="calendar" label="Start">
        {dated("start", "Start", fact("start"))}
      </Row>
      <Row id="closes" icon="calendar-clock" label="Closes">
        {dated("closes", "Closes", S.closes)}
      </Row>
      <Row id="hire" icon="users-round" label="To hire">
        {typed("hire", "To hire")}
      </Row>
      {at?.which === "team" && S.client ? (
        <Choose
          by={at.by}
          label={`Team of ${S.client}`}
          options={[{ id: "", label: "The whole client" }, ...teamsOf(X, S.client).map(t => ({ id: t, label: t }))]}
          chosen={[S.team ?? ""]}
          onNew={t => {
            pickTeam(X, t);
            setAt(null);
          }}
          onChange={([t]) => pickTeam(X, t || null)}
          onClose={() => setAt(null)}
        />
      ) : null}
      {at?.which === "contract" || at?.which === "onsite" ? (
        <Choose
          by={at.by}
          label={at.which === "contract" ? "Contract" : "On site"}
          options={["", ...CHOICES[at.which]].map(v => ({ id: v, label: v || "Empty" }))}
          chosen={[fact(at.which)]}
          onChange={([v]) => keep(at.which === "contract" ? "contract" : "onsite", v)}
          onClose={() => setAt(null)}
        />
      ) : null}
      {at?.which === "closes" || at?.which === "start" ? (
        <DateTime
          by={at.by}
          label={at.which === "closes" ? "Closes" : "Start"}
          day={at.which === "closes" ? S.closes : fact("start")}
          onChange={day => (at.which === "closes" ? set({ closes: day, until: "close" }) : keep("start", day))}
          onClose={() => setAt(null)}
        />
      ) : null}
    </div>
  );
}
