/* "Describe" over a need: one box for a sentence, with what is read in it marked as it is typed; Cmd or Ctrl with Enter runs it. A job
   description is the second choice (ways.tsx). */
import { IconButton } from "@astryxdesign/core/IconButton";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { askable } from "../search-asked.ts";
import { Availability, BoxMenu, FileInBox, pressSource, SOURCES, Words } from "./box.tsx";
import { Marked } from "./marked.tsx";
import { piecesOf } from "./marks.ts";
import { boxKey, openPiece, startFrom, typed } from "./pieces.ts";
import { readText } from "./service.ts";
import { B, data, FILE, forNeed, M, picked, TRY } from "./state.ts";
import { onAnswer } from "./service.ts";
import { TEXT_FILES, takeFile, takePaste } from "./visit.ts";

type Read = Awaited<ReturnType<typeof readText>>;

type Props = {
  K: App;
  run: () => void /** the second choice, at the end of the box's bar */;
  other?: ReactNode;
  under?: ReactNode;
};
export function SayBox({ K, run, other, under }: Props) {
  const [read, setRead] = useState<Read>(null),
    X = data(K),
    chosen = useRef<HTMLInputElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    file = M.file,
    text = M.q,
    /* a file stands beside the sentence: what is taken or removed draws this window again, and starts nothing */
    boxK: App = Object.assign(Object.create(K), {
      state: () => (M.file ? "file" : "loaded"),
      setState: () => K.redraw()
    }),
    narrow = (v: string) => {
      M.fq = v;
      K.redraw();
    };
  useEffect(() => {
    onAnswer(() => K.redraw());
    return () => onAnswer(() => {});
  }, [K]);
  // the sentence is held outside React (state.ts M)
  useEffect(() => {
    /* what is typed is marked as it is read; an answer for an older text is dropped */
    if (!text.trim()) return;
    const stop = new AbortController(),
      wait = setTimeout(async () => {
        const fields = await readText(text, stop.signal);
        if (!stop.signal.aborted) setRead(fields);
      }, 150);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [text]);
  return (
    <div
      className="sw-describe"
      onKeyDownCapture={e => {
        const t = e.target;
        if (file || !(t instanceof Element) || !t.matches("textarea, [data-s-mq], [data-s-mq] input")) return;
        const inText = t === field.current,
          used = boxKey(X, {
            key: e.key,
            mod: e.metaKey || e.ctrlKey || e.altKey,
            shift: e.shiftKey,
            inText
          });
        if (!used) return;
        e.preventDefault();
        e.stopPropagation();
        K.redraw();
        if (e.key === "Escape") field.current?.focus({ preventScroll: true });
      }}
    >
      <div className="sw-composer">
        <div className="sw-sentence">
          <Marked
            field={field}
            value={file ? M.fq : text}
            pieces={file ? [] : piecesOf(text, read)}
            look={(p, i) =>
              `${B.menu?.a === p.a ? "open" : ""} ${B.ring?.includes(p.t.toLowerCase()) ? "hit" : ""} ${B.kf === i ? "kf" : ""}`
            }
            label="Who do you look for"
            hint={file ? "Add a sentence to narrow it" : "Write who you look for in one sentence."}
            hook={{ "data-s-sq": "" }}
            onChange={v => {
              if (file) return narrow(v);
              typed(v);
              K.redraw();
            }}
            onPiece={p => {
              openPiece(p.a);
              K.redraw();
            }}
            onLongPaste={pasted => takePaste(boxK, pasted)}
            onKeyDown={e => {
              if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
              e.preventDefault();
              e.stopPropagation();
              run();
            }}
          />
        </div>
        {file ? (
          <FileInBox K={boxK} narrow={v => narrow([M.fq.replace(/[\s,]+$/, ""), v].filter(Boolean).join(", "))} />
        ) : (
          <Words K={K} />
        )}
        <div className="sw-describe-bar">
          <IconButton
            size="sm"
            variant="ghost"
            label="Add a file"
            data-tip="Add a text file: a need, a job description or a profile"
            icon={<Icon name="paperclip" size={16} />}
            data-s-file=""
            onClick={() => {
              if (X.real) return chosen.current?.click();
              M.file = M.file || FILE;
              K.redraw();
            }}
          />
          <input
            ref={chosen}
            type="file"
            hidden
            accept={TEXT_FILES}
            data-s-fpick=""
            onChange={e => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) takeFile(boxK, f).then(() => K.redraw());
            }}
          />
          <small>Search in</small>
          {SOURCES.filter(s => askable([s.id]).length).map(s => (
            <ToggleButton
              key={s.id}
              size="sm"
              label={s.label()}
              icon={<Icon name={s.icon} />}
              isPressed={M.src.has(s.id)}
              data-s-src={s.id}
              onPressedChange={() => pressSource(K, s.id)}
            >
              {s.label()}
            </ToggleButton>
          ))}
          {picked().includes("CRM") && X.crm.available ? <Availability K={K} /> : null}
          {other ? <span className="sw-other">{other}</span> : null}
        </div>
      </div>
      {forNeed(X) ? (
        <small
          className="sw-first"
          data-tip="Found by an earlier search, or in the CRM when it is searched too: the best 25 join the need"
        >
          <Icon name="history" size={14} />
          People you already know join the need first
        </small>
      ) : null}
      {!file && B.menu ? <BoxMenu K={K} X={X} /> : null}
      {!file && !text.trim() ? (
        <ul className="sw-try" aria-label="Sentences to try">
          {TRY.map(t => (
            <li key={t}>
              <Press
                label={t}
                data-s-try=""
                onClick={() => {
                  startFrom(t);
                  K.redraw();
                  field.current?.focus();
                }}
              >
                <Icon name="corner-down-right" size={15} />
                <span>{t}</span>
              </Press>
            </li>
          ))}
        </ul>
      ) : null}
      {under}
    </div>
  );
}
