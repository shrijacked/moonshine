/* The window of the viewer: what the file is, the ways to the next one, download, close. */
import { useEffect, useRef, useState } from "react";
import { isMediaLink, typing } from "../html.ts";
import { fmtSize, KIND } from "../kinds.ts";
import type { DocNote, ViewItem, ViewPlace } from "../types.ts";
import { Body } from "./body.tsx";
import type { Given } from "./mount.tsx";
import { download, FileMark, Tool } from "./parts.tsx";

export function itemOf(key: string, files: Given["files"], note?: DocNote): ViewItem | null {
  if (!key.startsWith("note:")) {
    const f = files.find(x => x.id === key);
    return f ? { file: f, name: f.name, kind: f.kind, size: f.size } : null;
  }
  if (!note) return null;
  const link = note.link || "",
    title = note.title || "Recording",
    film = /\.(mp4|webm|mov)/i.test(link) ? "video" : "audio";
  return { name: title, kind: isMediaLink(link) ? film : "link", size: null, link, pseudo: true };
}

type Props = Given & {
  shown: string;
  place: (key: string) => ViewPlace;
  open: (key: string) => void;
  close: () => void;
};

export function Shell(props: Props) {
  const { id, shown, files, note, open, close } = props,
    item = itemOf(shown, files, note),
    keys = note ? [] : files.map(f => f.id),
    at = keys.indexOf(shown),
    [ready, setReady] = useState<{ key: string; cannot?: boolean } | null>(null),
    [sound, setSound] = useState(false),
    step = (dir: number) => {
      const next = keys[at + dir];
      if (next) open(next);
    };
  /* a modal dialog, so the page behind takes no key and no press; the focus goes back where it was */
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = modal.current,
      from = document.activeElement;
    if (!el) return;
    el.showModal();
    return () => {
      el.close();
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true });
    };
  }, []);
  const heard = useRef((_: KeyboardEvent) => {});
  heard.current = e => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (typing(e) || e.metaKey || e.ctrlKey || sound) return;
    if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => heard.current(e);
    document.addEventListener("keydown", on, true);
    return () => document.removeEventListener("keydown", on, true);
  }, []);
  if (!item) return null;
  const done = ready?.key === shown ? ready : null;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- Escape and the cross close it from the keyboard
    <dialog
      ref={modal}
      className="ned-window"
      aria-label="File viewer"
      onCancel={e => e.preventDefault()}
      onClick={e => e.target === e.currentTarget && close()}
    >
      <aside className="ned-v ned-vin" data-ready={done ? "1" : undefined} data-cannot={done?.cannot ? "1" : undefined}>
        <header className="ned-vh">
          <FileMark kind={item.kind} />
          <span className="ned-vt">
            <b>{item.name}</b>
            <small>{item.file ? `${KIND[item.kind]} · ${fmtSize(item.size ?? 0)}` : "Recording"}</small>
          </span>
          <span className="sp" />
          <Tool label="Previous file" icon="chevron-left" data-vp="" isDisabled={at <= 0} onClick={() => step(-1)} />
          <Tool
            label="Next file"
            icon="chevron-right"
            data-vn=""
            isDisabled={at < 0 || at >= keys.length - 1}
            onClick={() => step(1)}
          />
          <Tool label="Download" icon="download" data-vd="" onClick={() => download(id, item)} />
          <Tool label="Close" icon="x" data-vc="" onClick={close} />
        </header>
        <div className="ned-vb" key={shown}>
          <Body
            id={id}
            item={item}
            note={note}
            onTick={props.onTick}
            place={props.place(shown)}
            ready={cannot => setReady({ key: shown, cannot })}
            onSound={setSound}
          />
        </div>
      </aside>
    </dialog>
  );
}
