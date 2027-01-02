/* One recording of the need, in a window over the page: its link, played here when it is a sound or a film, its title, date, length,
   summary and action points. */
import { useEffect, useReducer, useRef } from "react";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { Window } from "../../../_kit/react/window.tsx";
import { change, newPoint, type Recording, recordings } from "./recordings.ts";

const SOUND = /\.(mp3|wav|m4a|ogg|aac)(\?|#|$)|^blob:/i;
const FILM = /\.(mp4|webm|mov)(\?|#|$)/i;
const web = (link: string) => /^(https?|blob):/i.test(link);

function Fields({ need, r, off, again }: { need: string | number; r: Recording; off: boolean; again: () => void }) {
  const locked = off || r.fromRecorder,
    /* the action point just added takes the keys */
    fresh = useRef(""),
    points = useRef(new Map<string, HTMLInputElement>()),
    put = (next: Parameters<typeof change>[2]) => {
      change(need, r.id, next);
      again();
    },
    addPoint = () => {
      const point = newPoint();
      fresh.current = point.id;
      put({ actions: [...r.actions, point] });
    };
  useEffect(() => {
    points.current.get(fresh.current)?.focus();
    fresh.current = "";
  });
  return (
    <>
      {r.fromRecorder ? <small>From the meeting recorder</small> : null}
      {SOUND.test(r.link) ? (
        // oxlint-disable-next-line jsx-a11y/media-has-caption -- a recording of a meeting comes with no captions
        <audio controls preload="metadata" src={r.link} />
      ) : FILM.test(r.link) ? (
        // oxlint-disable-next-line jsx-a11y/media-has-caption -- a recording of a meeting comes with no captions
        <video controls preload="metadata" src={r.link} />
      ) : null}
      <label>
        Title
        <input value={r.title} readOnly={locked} data-nt-f="title" onChange={e => put({ title: e.target.value })} />
      </label>
      <label>
        Link
        <input value={r.link} readOnly={locked} data-nt-f="link" onChange={e => put({ link: e.target.value })} />
      </label>
      <div className="nt-two">
        <label>
          Date
          <input
            value={r.startedAt}
            readOnly={locked}
            data-nt-f="date"
            onChange={e => put({ startedAt: e.target.value })}
          />
        </label>
        <label>
          Length in minutes
          <input
            inputMode="numeric"
            value={r.durationSec ? Math.round(r.durationSec / 60) : ""}
            readOnly={locked}
            data-nt-f="length"
            onChange={e => put({ durationSec: Math.max(0, Math.round(Number(e.target.value) || 0)) * 60 })}
          />
        </label>
      </div>
      <label>
        Summary
        <textarea
          rows={3}
          value={r.summary}
          readOnly={locked}
          data-nt-f="summary"
          onChange={e => put({ summary: e.target.value })}
        />
      </label>
      <h3>Action points</h3>
      {r.actions.map(a => {
        const set = (next: Partial<typeof a>) =>
          put({ actions: r.actions.map(x => (x === a ? { ...a, ...next } : x)) });
        return (
          <div key={a.id} className={`nt-point ${a.done ? "done" : ""}`}>
            <Hit
              label="Done"
              role="checkbox"
              aria-checked={a.done}
              isDisabled={off}
              className="nt-tickbox"
              onClick={() => set({ done: !a.done })}
            >
              <Icon name="check" size={11} />
            </Hit>
            <input
              ref={el => void (el ? points.current.set(a.id, el) : points.current.delete(a.id))}
              value={a.text}
              readOnly={locked}
              aria-label="Action point"
              placeholder="Action point"
              data-nt-point=""
              onChange={e => set({ text: e.target.value })}
              onKeyDown={e => e.key === "Enter" && !locked && addPoint()}
            />
          </div>
        );
      })}
      {r.actions.length ? null : <p>No action point yet</p>}
      {locked ? null : (
        <Button kind="quiet" small icon="plus" label="Add an action point" data-nt-addpoint="" onClick={addPoint} />
      )}
    </>
  );
}

export function Player(props: {
  need: string | number;
  id: string;
  off: boolean;
  onClose: () => void;
  onChange: () => void;
}) {
  const [, redraw] = useReducer((x: number) => x + 1, 0),
    r = recordings(props.need).find(x => x.id === props.id);
  if (!r) return null;
  return (
    <Window
      title={
        <span className="nt-head">
          <i>
            <Icon name="mic" size={15} />
          </i>
          {r.title || "Recording"}
        </span>
      }
      sub="Recording"
      width={600}
      className="nt-window"
      purpose="form"
      data-nt-player=""
      onClose={props.onClose}
      footer={
        <>
          {web(r.link) ? (
            <a className="nt-out" href={r.link} target="_blank" rel="noopener noreferrer">
              <Icon name="external-link" size={13} />
              Open the link
            </a>
          ) : null}
          <span className="ms-end">
            <Button small label="Done" data-nt-shut="" onClick={props.onClose} />
          </span>
        </>
      }
    >
      <div className="nt-player">
        <Fields
          key={r.id}
          need={props.need}
          r={r}
          off={props.off}
          again={() => {
            redraw();
            props.onChange();
          }}
        />
      </div>
    </Window>
  );
}
