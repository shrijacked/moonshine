/* The CRM part: the record of the person with its history, or the record that would be made. */
import { Button } from "@astryxdesign/core/Button";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { isFromFile } from "../copy-ids.ts";
import { isReal, longDay } from "../people/members.ts";
import { Clip, Part } from "../person/parts.tsx";
import { recordFor } from "../person/record.ts";
import { Record } from "../person/tabs.tsx";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { addToCrm, crmFields, crmWriter, inCrm } from "./actions.ts";
import "../person/person.css";
import { Waiting } from "../waiting.tsx";
import { type Did, sampleHistory } from "./talk.ts";

type Of = { K: App; p: Person };

export const Events = ({ xs }: { xs: Did[] }) => (
  <ol className="pe-lines">
    {xs.map((x, i) => (
      // oxlint-disable-next-line react/no-array-index-key -- an event has no id and the list keeps its order
      <li key={i}>
        <Icon name={x.icon} size={16} />
        <div>
          <b>{x.what}</b>
          {x.how ? <Clip text={x.how} lines={4} /> : null}
        </div>
        <time>{x.day}</time>
      </li>
    ))}
  </ol>
);

function NotThere({ K, p }: Of) {
  const { on, named, why } = crmWriter(K),
    f = crmFields(p),
    facts = [
      ["Name", f.name],
      ["Current title", f.title],
      ["Company", f.company],
      ["Location", f.place],
      ["Source", `${APPSERVICE.searchHead}, via ${APPBRAND.name}`]
    ];
  return (
    <Part title="Not in the CRM yet" said={isReal(K) ? null : "sample"}>
      {isFromFile(p.bo?.id) ? <p>Not in the CRM. This person came from a file.</p> : null}
      {named ? (
        <p>You see what the CRM takes, and can leave a field out, before anything is written.</p>
      ) : (
        <>
          <p>{APPBRAND.name} would create this candidate record</p>
          <MetadataList columns="single" label={{ position: "start", width: 112 }}>
            {facts.map(([name, value]) => (
              <MetadataListItem key={name} label={name}>
                {value || <span className="z">Not stated</span>}
              </MetadataListItem>
            ))}
          </MetadataList>
        </>
      )}
      {on ? null : (
        <p>
          <small>
            {why}. A person found in {APPSERVICE.search} stays in {APPBRAND.name} only.
          </small>
        </p>
      )}
      <Button
        size="sm"
        variant="secondary"
        label="Create the record"
        icon={<Icon name="plus" />}
        isDisabled={!on}
        data-pf-crm=""
        onClick={() => addToCrm(K, p)}
      />
    </Part>
  );
}
export function Crm({ K, p }: Of) {
  if (!inCrm(K, p)) return <NotThere K={K} p={p} />;
  const read = recordFor(p),
    past: Did[] = isReal(K)
      ? (read?.history ?? []).map(h => ({
          icon: "history",
          what: h.type?.label ?? "Action",
          how: h.text ?? "",
          day: longDay(h.date)
        }))
      : sampleHistory(K, p);
  return (
    <>
      <Record K={K} p={p} />
      <Part title="History in the CRM" said={past.length || null}>
        {past.length ? <Events xs={past} /> : null}
        {past.length || read?.st === "off" ? null : read?.past === "loading" ? (
          <Waiting label="Reading the history in the CRM" />
        ) : (
          <p className="z">{read?.past === "off" ? read.why : "No history in the CRM for this person"}</p>
        )}
      </Part>
    </>
  );
}
