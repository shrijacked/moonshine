/* The CRM record of a person and the notes of the team. */

import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { TextArea } from "@astryxdesign/core/TextArea";
import { useEffect, useState } from "react";
import type { App, Person } from "../../../../src/screen-types.ts";
import { hueOf } from "../../_kit/mark.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { CopyAge } from "../copying.tsx";
import { recordKey } from "../crm-links.ts";
import { dayTime } from "../last-contact.ts";
import { isReal, longDay, recordNo } from "../people/members.ts";
import { freeOn } from "../people/said.ts";
import { addNote } from "../person-notes.ts";
import { APPSERVICE } from "../words.ts";
import { Failed, Part, Values } from "./parts.tsx";
import { copyOf, LIST, readAgain, recordFor } from "./record.ts";
import { allNotes } from "./talk.ts";

type Of = { K: App; p: Person };

/** the CRM record that could not be read, with "Try again"; nothing when it was read */
export function NotRead({ K, p }: Of) {
  const r = recordFor(p);
  return r?.st === "off" ? (
    <Failed title="The CRM copy did not answer" why={r.why} again={() => readAgain(K, p)} />
  ) : null;
}

/** when the CRM was copied, and "Copy now" */
function Copied() {
  useState(() => LIST.open());
  useEffect(() => LIST.follow());
  return (
    <p className="pe-copied">
      <CopyAge list={LIST} />
    </p>
  );
}

function facts(K: App, p: Person): [name: string, value: string | null | undefined][] {
  const [job] = p.positions ?? [];
  if (!isReal(K))
    return [
      ["Status in the CRM", "Candidate"],
      ["Current title", job?.title],
      ["Company", job?.company],
      ["Location", K.city(p) || p.location],
      ["Availability", "From 2 January"],
      ["Daily rate wished", "650 to 720 EUR"]
    ];
  const { bo } = p,
    id = recordKey(p),
    q = copyOf(id),
    /* a person the app found keeps what it found: the record says its own */
    said = bo?.id ? { title: p.headline || job?.title, place: p.location } : { title: q?.title, place: q?.city };
  /* a number a person can look up in the CRM; an inner key, as the sample's records have, is not shown */
  const no = String(recordNo(id));
  return [
    ...(/^\d+$/.test(no) ? [["Number", no] satisfies [string, string]] : []),
    ["State in the CRM", bo?.state?.label],
    ["Title", said.title],
    ["Location", said.place],
    ["Availability", freeOn(bo?.availability)],
    ["Owner", bo?.owner?.name],
    ["In the CRM since", longDay(bo?.since)],
    ["Needs in the CRM", q?.inNeeds == null ? "" : String(q.inNeeds)],
    ["Email", q?.emails?.[0] || q?.email],
    ["Phone", q?.phones?.[0] || q?.phone]
  ];
}
export function Record({ K, p }: Of) {
  const real = isReal(K);
  if (real && !recordKey(p))
    return (
      <Part title="CRM record">
        <p className="z">Not in the CRM. This person {p.bo?.id ? "came from a file" : "was found outside the CRM"}.</p>
      </Part>
    );
  return (
    <>
      <NotRead K={K} p={p} />
      <Part
        title="CRM record"
        said={real ? null : "sample"}
        end={
          real ? null : (
            <Button
              size="sm"
              variant="secondary"
              label="Open in the CRM"
              icon={<Icon name="external-link" />}
              onClick={() => K.toast("Not connected here: the record shows sample values")}
              data-tip="Not connected here: the record shows sample values"
            />
          )
        }
      >
        <MetadataList columns="single" label={{ position: "start", width: 132 }}>
          {facts(K, p).map(([name, value]) => (
            <MetadataListItem key={name} label={name}>
              {value || <span className="z">Not stated</span>}
            </MetadataListItem>
          ))}
        </MetadataList>
        {real ? <Copied /> : null}
      </Part>
      {real ? null : (
        <Part title="Documents">
          <Values xs={[`CV from ${APPSERVICE.search} (generated)`, "Call notes (2 December)"]} />
        </Part>
      )}
    </>
  );
}

export function Notes({ K, p }: Of) {
  const [text, setText] = useState(""),
    list = allNotes(K, p),
    add = () => {
      if (!text.trim()) return;
      addNote(K, p, isReal(K), text.trim());
      setText("");
      K.toast("Note added for the team");
      K.redraw();
    };
  return (
    <Part title="Notes" said="Your team reads them">
      <div className="pe-write">
        <TextArea
          label="Write a note for the team"
          isLabelHidden
          placeholder="Write a note for the team"
          rows={2}
          value={text}
          onChange={setText}
          data-pn-note=""
          onKeyDown={e => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            add();
          }}
        />
        <Button
          size="sm"
          variant="secondary"
          label="Add note"
          isDisabled={!text.trim()}
          data-tip="Add note  ⌘↵"
          data-pn-addnote=""
          onClick={add}
        />
      </div>
      {list.length ? null : <p className="z">No note yet. Write the first one above.</p>}
      <ol className="pe-lines">
        {list.map(n => (
          <li key={`${n.at}${n.t}`} data-pn-said="">
            <Avatar
              name={n.w.n}
              size={24}
              tooltip={false}
              className={n.w.me ? "ms-me" : ""}
              data-hue={n.w.me ? undefined : hueOf(n.w.n)}
            />
            <div>
              <b>
                {n.w.n}
                {n.w.me && n.w.n !== "You" ? " (you)" : ""}
              </b>
              <p>{n.t}</p>
            </div>
            <time>{dayTime(n.at)}</time>
          </li>
        ))}
      </ol>
    </Part>
  );
}
