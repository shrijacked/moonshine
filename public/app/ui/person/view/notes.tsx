/* The team's notes on a person: one writer with names after "@", a criterion of the open need or a topic to start from, and the notes
   with Edit, Move to the top and Remove. */
import "../../need/notes/notes.css";
import "./notes.css";
import { useRef, useState } from "react";
import type { App, Person } from "../../../../../src/screen-types.ts";
import { TEAM } from "../../../_kit/team.ts";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Face, Icon } from "../../../_kit/react/kit.tsx";
import { Menu } from "../../../_kit/react/popup.tsx";
import { dayTime } from "../../last-contact.ts";
import { pieces } from "../../need/notes/text.ts";
import { type Mentionable, Writer, type WriterHandle } from "../../need/notes/writer.tsx";
import { isReal } from "../../people/members.ts";
import { addNote, editNote, type PersonNote, removeNote, topNote } from "../../person-notes.ts";
import type { View } from "./model.ts";

const TOPICS = ["Salary", "Notice period", "Motivation", "Travel"];

function Words({ text, people }: { text: string; people: Mentionable[] }) {
  return pieces(text, people, []).map((x, i) =>
    x.mention ? (
      // oxlint-disable-next-line react/no-array-index-key -- a piece of one text keeps its place
      <span key={i} className="pn-tag">
        {x.mention.name}
      </span>
    ) : (
      x.text
    )
  );
}

function Edit({
  note,
  people,
  done
}: {
  note: PersonNote;
  people: Mentionable[];
  done: (text: string | null) => void;
}) {
  const [text, setText] = useState(note.t),
    handle = useRef<WriterHandle>(null);
  return (
    <div className="pn-write">
      <Writer
        handle={handle}
        value={text}
        onChange={setText}
        people={people}
        label="Edit the note"
        placeholder="Write a note"
        onDone={() => done(text)}
        onCancel={() => done(null)}
        autoFocus
      />
      <footer>
        <Button kind="quiet" small icon="at-sign" label="Mention" onClick={() => handle.current?.mention()} />
        <span className="pn-sp" />
        <Button small label="Cancel" onClick={() => done(null)} />
        <Button kind="dark" small label="Save" isDisabled={!text.trim()} onClick={() => done(text)} />
      </footer>
    </div>
  );
}

export function Notes({ K, p, v }: { K: App; p: Person; v: View }) {
  const [text, setText] = useState(""),
    [crit, setCrit] = useState(""),
    [by, setBy] = useState<HTMLElement | null>(null),
    [menu, setMenu] = useState<{ by: HTMLElement; note: PersonNote } | null>(null),
    [editing, setEditing] = useState(""),
    handle = useRef<WriterHandle>(null),
    real = isReal(K),
    people: Mentionable[] = (TEAM?.members ?? []).map(m => ({
      name: m.n,
      said: m.me ? "You" : (TEAM?.name ?? ""),
      group: "Team",
      initials: m.i
    })),
    key = (n: PersonNote) => `${n.at}${n.t}`,
    topics = TOPICS.filter(t => !v.notes.some(n => n.t.startsWith(t))),
    add = () => {
      if (!text.trim()) return;
      addNote(K, p, real, text.trim(), crit);
      setText("");
      setCrit("");
      K.toast("Note added for the team");
      K.redraw();
    };
  return (
    <div className="pn">
      <div className="pn-write">
        <Writer
          handle={handle}
          value={text}
          onChange={setText}
          people={people}
          label="Write a note for the team"
          placeholder={`Note on ${K.first(p)}`}
          onDone={add}
          hooks={{ "data-pn-note": "" }}
        />
        <footer>
          {v.criteria.length ? (
            <Button
              kind="quiet"
              small
              icon={crit ? "badge-check" : "list-checks"}
              label={crit || "Criterion"}
              aria-haspopup="menu"
              data-pn-crit=""
              onClick={e => setBy(e.currentTarget)}
            />
          ) : null}
          <Button
            kind="icon"
            small
            icon="at-sign"
            label="Mention someone"
            data-tip="Mention"
            onClick={() => handle.current?.mention()}
          />
          <span className="pn-sp" />
          <Button kind="dark" small label="Save" data-pn-addnote="" isDisabled={!text.trim()} onClick={add} />
        </footer>
      </div>
      {text || !topics.length ? null : (
        <div className="pn-topics">
          {topics.map(t => (
            <Hit
              key={t}
              label={t}
              data-pn-topic={t}
              onClick={() => {
                /* focus first: the words written next go after the topic */
                handle.current?.focus();
                setText(`${t}: `);
              }}
            />
          ))}
        </div>
      )}
      {v.notes.length ? null : <p className="pr-empty">No note yet.</p>}
      {v.notes.map(n => (
        <article key={key(n)} className="pn-n" data-pn-said="">
          <Face who={n.w} size={28} />
          <div>
            <header>
              <b>{n.w.n}</b>
              <small>
                {n.w.me && n.w.n !== "You" ? "(you) " : ""}
                {dayTime(n.at)}
              </small>
              {n.top ? <Icon name="pin" size={12} /> : null}
              <span className="pn-sp" />
              {n.own ? (
                <Button
                  kind="icon"
                  small
                  icon="ellipsis"
                  label="Actions on this note"
                  aria-haspopup="menu"
                  className="pn-more"
                  onClick={e => setMenu({ by: e.currentTarget, note: n })}
                />
              ) : null}
            </header>
            {editing === key(n) ? (
              <Edit
                note={n}
                people={people}
                done={next => {
                  setEditing("");
                  if (next == null) return;
                  editNote(K, p, real, n, next);
                  K.redraw();
                }}
              />
            ) : (
              <p>
                <Words text={n.t} people={people} />
              </p>
            )}
            {n.crit ? (
              <span className="pn-crit">
                <Icon name="badge-check" size={12} />
                {n.crit}
              </span>
            ) : null}
          </div>
        </article>
      ))}
      {by ? (
        <Menu
          by={by}
          label="Criterion"
          onClose={() => setBy(null)}
          items={[
            ...v.criteria.map(x => ({ label: x.c.name, run: () => setCrit(x.c.name) })),
            ...(crit ? [{ label: "No criterion", icon: "minus", apart: true, run: () => setCrit("") }] : [])
          ]}
        />
      ) : null}
      {menu ? (
        <Menu
          by={menu.by}
          label="Actions on this note"
          onClose={() => setMenu(null)}
          items={[
            { label: "Edit", icon: "pencil", run: () => setEditing(key(menu.note)), hooks: { "data-pn-act": "edit" } },
            {
              label: "Move to the top",
              icon: "pin",
              run: () => {
                topNote(K, p, real, menu.note);
                K.redraw();
              },
              hooks: { "data-pn-act": "top" }
            },
            {
              label: "Remove",
              icon: "trash-2",
              run: () => {
                const back = removeNote(K, p, real, menu.note);
                K.redraw();
                if (back)
                  K.toast("Note removed", () => {
                    back();
                    K.redraw();
                  });
              },
              hooks: { "data-pn-act": "remove" }
            }
          ]}
        />
      ) : null}
    </div>
  );
}
