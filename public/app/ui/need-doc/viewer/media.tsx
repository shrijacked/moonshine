/* A recording or a film: play, seek, speed; under it, what a note kept of the call. */
import { useEffect, useRef, useState } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { blobUrl } from "../bytes.ts";
import type { DocNote, ViewItem, ViewPlace } from "../types.ts";

const clock = (s: number) => {
  const n = Math.max(0, s || 0);
  return `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
};

function Said({ note, onTick }: { note: DocNote; onTick?: () => void }) {
  const [, again] = useState(0);
  return (
    <div className="ned-vap" data-ap="">
      {note.text ? (
        <>
          <span className="ned-lab">Summary</span>
          <p>{note.text}</p>
        </>
      ) : null}
      <span className="ned-lab">Action points</span>
      {note.todos?.length ? (
        note.todos.map((t, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- a to-do has no id of its own
          <div key={i} className={`ned-td ${t.c ? "done" : ""}`}>
            <Hit
              className={`ned-ck ${t.c ? "on" : ""}`}
              label="Done"
              role="checkbox"
              aria-checked={!!t.c}
              data-ned-vck={i}
              onClick={() => {
                t.c = !t.c;
                again(x => x + 1);
                onTick?.();
              }}
            >
              <Icon name="check" size={11} />
            </Hit>
            <span>{t.x || "Action point"}</span>
          </div>
        ))
      ) : (
        <p className="ned-hint">No action point yet.</p>
      )}
    </div>
  );
}

type Props = {
  id: string | number;
  item: ViewItem;
  note?: DocNote;
  onTick?: () => void;
  place: ViewPlace;
  ready: () => void;
  onSound: (on: boolean) => void;
};

export function Media({ id, item, note, onTick, place, ready, onSound }: Props) {
  const el = useRef<HTMLVideoElement>(null),
    [playing, setPlaying] = useState(false),
    [at, setAt] = useState(0),
    [length, setLength] = useState<number | null>(null),
    [broken, setBroken] = useState(false),
    [rate, setRate] = useState(place.rate ?? 1),
    film = item.kind === "video",
    src = item.file ? blobUrl(id, item.file) : item.link;
  const said = useRef({ ready, onSound });
  useEffect(() => {
    said.current.onSound(true);
    said.current.ready();
    return () => said.current.onSound(false);
  }, []);
  useEffect(() => {
    if (el.current) el.current.playbackRate = rate;
  }, [rate]);
  return (
    <>
      <div className="ned-vmedia">
        {film ? null : (
          <div className="ned-wave">
            <Icon name="mic" size={28} />
          </div>
        )}
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a file a person attached comes with no captions */}
        <video
          ref={el}
          className={`ned-mv ${film ? "" : "sound"}`}
          preload="metadata"
          playsInline
          src={src}
          onLoadedMetadata={e => setLength(e.currentTarget.duration)}
          onTimeUpdate={e => setAt(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setBroken(true)}
        />
        <div className="ned-pl2">
          <Hit
            className={`ned-play ${playing ? "on" : ""}`}
            label={playing ? "Pause" : "Play"}
            data-play=""
            onClick={() => {
              const m = el.current;
              if (m?.paused) m.play().catch(() => {});
              else m?.pause();
            }}
          >
            <Icon name={playing ? "pause" : "play"} size={15} />
          </Hit>
          <span className="ned-tm">{clock(at)}</span>
          <input
            className="ned-seek"
            type="range"
            min={0}
            max={1000}
            value={length ? Math.round((at / length) * 1000) : 0}
            aria-label="Position"
            onChange={e => {
              const m = el.current;
              if (m && length) m.currentTime = (Number(e.target.value) / 1000) * length;
            }}
          />
          <span className="ned-tm">{broken ? "–" : clock(length ?? 0)}</span>
          <span className="ned-sp">
            {[1, 1.5, 2].map(s => (
              <Hit
                key={s}
                className={`ned-spb ${s === rate ? "on" : ""}`}
                label={`${s}x`}
                onClick={() => {
                  place.rate = s;
                  setRate(s);
                }}
              />
            ))}
          </span>
        </div>
        {broken ? (
          <p className="ned-hint err">
            This recording cannot be played here.{item.link ? " Use the link to open it." : ""}
          </p>
        ) : null}
      </div>
      {note && item.pseudo ? <Said note={note} onTick={onTick} /> : null}
    </>
  );
}
