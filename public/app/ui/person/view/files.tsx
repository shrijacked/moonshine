/* The files the app keeps for a person, as the files of a need stand: a card of lines, each opening in the viewer's window. They are the
   CRM's files, loaded into the app: read and downloaded here, not added. */
import "../../need/notes/notes.css";
import "./files.css";
import { useSyncExternalStore } from "react";
import type { Person } from "../../../../../src/screen-types.ts";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { Waiting } from "../../waiting.tsx";
import { busy, download, filesOf, KIND, kindOf, labels, openFile, readAgain } from "../files.ts";
import { answers, listen } from "../live.ts";
import { shortDay, size } from "../text.ts";

export function Files({ p, name }: { p: Person; name: string }) {
  useSyncExternalStore(listen, answers);
  const person = p.bo?.id ? String(p.bo.id) : "",
    slot = person ? filesOf(person) : null;
  if (!slot) return <p className="pr-empty">No file is kept for {name}.</p>;
  const names = labels(slot.files);
  return (
    <section className="nt-card pf-files">
      <header>
        <h2>Files</h2>
        <small>{slot.files.length || ""}</small>
      </header>
      {slot.st === "wait" ? <Waiting label="Reading the files" lines={2} /> : null}
      {slot.st === "fail" ? (
        <p>
          Files could not be read <Button small label="Try again" data-pn-retry="" onClick={() => readAgain(person)} />
        </p>
      ) : null}
      {slot.st === "ok" && !slot.files.length ? <p>No file for this person yet.</p> : null}
      {slot.files.map((f, i) => {
        const kind = KIND[kindOf(f)];
        return (
          <div key={f.id} className="pf-line">
            <Hit
              label={`${names[i]}, ${kind.word}, ${f.name}`}
              className="pf-open"
              data-tip={f.name}
              data-fl-open={f.id}
              data-fl-person={person}
              onClick={() => openFile(person, f.id)}
            >
              <Icon name={kind.icon} />
              <span>
                <strong>{names[i]}</strong>
                <small>{[kind.word, size(f.size), shortDay(f.at)].filter(Boolean).join(" · ")}</small>
              </span>
            </Hit>
            <Button
              kind="icon"
              small
              icon="download"
              label={`Download ${f.name}`}
              data-fl-dl={f.id}
              isDisabled={busy.has(f.id)}
              onClick={() => download(f.id, f.name)}
            />
          </div>
        );
      })}
    </section>
  );
}
