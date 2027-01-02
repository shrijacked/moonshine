/* One file in the frame: its bytes are read first, then the view of its kind draws it. */
import { useEffect, useRef, useState } from "react";
import { Hit } from "../../../_kit/react/button.tsx";
import { bytesAsync, bytesC, bytesOf } from "../bytes.ts";
import { fmtSize, isMedia } from "../kinds.ts";
import { legacyOf, OFFICE_DRAW_MAX } from "../office-safe.ts";
import type { DocFile, DocNote, ViewItem, ViewPlace } from "../types.ts";
import { Word } from "./docx.tsx";
import { Media } from "./media.tsx";
import { Download, Loading, Panel } from "./parts.tsx";
import { Pdf } from "./pdf.tsx";
import { Picture } from "./picture.tsx";
import { Slides } from "./slides.tsx";

export type Drawn = {
  id: string | number;
  file: DocFile;
  place: ViewPlace;
  /** the first of it shows */
  ready: (cannot?: boolean) => void;
};

type Props = {
  id: string | number;
  item: ViewItem;
  note?: DocNote;
  onTick?: () => void;
  place: ViewPlace;
  ready: (cannot?: boolean) => void;
  onSound: (on: boolean) => void;
};

/** a panel says it is ready as soon as it is drawn */
function Said({ ready, ...rest }: Parameters<typeof Panel>[0] & { ready: (cannot?: boolean) => void }) {
  const said = useRef(ready);
  useEffect(() => said.current(true), []);
  return <Panel {...rest} />;
}

/* a PowerPoint or Word file over the size is drawn only when asked: the page may be busy a few seconds */
function Office({ item, ...props }: Drawn & { item: ViewItem }) {
  const [failed, setFailed] = useState(false),
    [asked, setAsked] = useState(false),
    word = item.kind === "slides" ? "PowerPoint" : "Word file",
    old = legacyOf(item.name, item.kind),
    size = Math.max(item.size ?? 0, bytesOf(props.id, props.file)?.length ?? 0);
  if (old || failed)
    return (
      <Said
        item={item}
        ready={props.ready}
        line={
          old
            ? `This older ${old} form cannot be shown here. Download it to read it.`
            : `This ${word} could not be shown here. Download it to read it.`
        }
      >
        <Download id={props.id} item={item} />
      </Said>
    );
  if (size > OFFICE_DRAW_MAX && !asked)
    return (
      <Said
        item={item}
        ready={props.ready}
        line={`This file is large (${fmtSize(size)}). It is drawn here only when you ask: the page may be busy a few seconds.`}
      >
        <Hit className="ned-btn" label="Show it here" data-vshow="" onClick={() => setAsked(true)} />
        <Download id={props.id} item={item} />
      </Said>
    );
  const View = item.kind === "slides" ? Slides : Word;
  return <View {...props} busy={asked ? item.name : undefined} fail={() => setFailed(true)} />;
}

export function Body({ id, item, note, onTick, place, ready, onSound }: Props) {
  const file = item.file,
    [bytes, setBytes] = useState<"wait" | "ok" | "fail">(() => (!file || bytesC.has(file.id) ? "ok" : "wait")),
    [tries, setTries] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another try reads again
  useEffect(() => {
    if (!file || bytesC.has(file.id)) return;
    let on = true;
    bytesAsync(id, file)?.then(
      () => on && setBytes("ok"),
      () => on && setBytes("fail")
    );
    return () => {
      on = false;
    };
  }, [id, file, tries]);
  if (bytes === "wait")
    return (
      <div className="ned-pages">
        <Loading />
      </div>
    );
  if (bytes === "fail")
    return (
      <div className="ned-vm ned-verr">
        <b>This file could not be read. Try again.</b>
        <Hit
          className="ned-btn pri"
          label="Try again"
          data-retry=""
          onClick={() => {
            setBytes("wait");
            setTries(tries + 1);
          }}
        />
      </div>
    );
  if (isMedia(item.kind))
    return <Media id={id} item={item} note={note} onTick={onTick} place={place} ready={ready} onSound={onSound} />;
  if (file) {
    const drawn = { id, file, place, ready };
    if (item.kind === "pdf") return <Pdf {...drawn} item={item} />;
    if (item.kind === "image") return <Picture {...drawn} />;
    if (item.kind === "text") return <Text {...drawn} />;
    if (item.kind === "slides" || item.kind === "doc") return <Office {...drawn} item={item} />;
  }
  const link = item.kind === "link";
  return (
    <Said
      item={item}
      ready={ready}
      line={
        !link
          ? "Preview comes in a later version."
          : item.link
            ? "This link opens in its own page."
            : "The recording is not linked yet."
      }
    >
      {link && !item.link ? null : <Download id={id} item={item} label={link ? "Open the link" : "Download"} />}
    </Said>
  );
}

const MOST_SHOWN = 400000;

function Text({ id, file, ready }: Drawn) {
  const u = bytesOf(id, file) ?? new Uint8Array(0),
    text = new TextDecoder("utf-8").decode(u.subarray(0, MOST_SHOWN)),
    said = useRef(ready);
  useEffect(() => said.current(), []);
  return (
    <pre className="ned-vtxt">
      {text}
      {u.length > MOST_SHOWN ? "\n\n… the rest is not shown. Download the file to read it all." : ""}
    </pre>
  );
}
