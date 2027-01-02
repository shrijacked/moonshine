/* The job under the facts, as one document: blocks written where they stand (need-doc/editor). The words this computer finds in it are
   underlined. An empty document can be filled from a request of the CRM or from a file. */
import { useEffect, useReducer, useRef, useState } from "react";
import { Button } from "../../../_kit/react/button.tsx";
import { Choose } from "../../../_kit/react/choose.tsx";
import { mountEditor } from "../../need-doc/editor/mount.ts";
import { documentId, staleHeard } from "../../need-doc/store.ts";
import { keptText, setText, textOf } from "../../need-doc/text.ts";
import { marks } from "../../newneed/text.ts";
import { O01NEEDPAGE as P } from "../../screen-need.ts";
import type { PartOf } from "../parts.tsx";
import { load, rows, takeRequest } from "../requests.ts";
import { rangeOf } from "./editor.ts";
import { fillFrom } from "./from-file.ts";

const FOUND = "nd-found";

export function Words({ K, n, shut }: PartOf & { shut: boolean }) {
  const X = P.data(K),
    box = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null),
    [value, setValue] = useState(() => textOf(n)),
    [old, setOld] = useState(false),
    /* counts the times the words came from elsewhere: the document is then drawn again */
    [drawn, redrawDocument] = useReducer((x: number) => x + 1, 0),
    [, redraw] = useReducer((x: number) => x + 1, 0),
    [from, setFrom] = useState<HTMLElement | null>(null),
    empty = !value && !shut,
    /* what the document on the page holds, as last drawn or typed */
    shown = useRef(value);
  // a document drawn again is the reason to mount again
  useEffect(() => {
    if (!box.current) return;
    const editor = mountEditor(box.current, {
      need: n,
      readOnly: shut,
      typed: () => {
        shown.current = keptText(X, n);
        setValue(shown.current);
      },
      note: () => {
        P.pickTab("notes");
        requestAnimationFrame(() => document.querySelector<HTMLElement>("#view [data-s-notein]")?.focus());
      }
    });
    shown.current = textOf(n);
    setValue(shown.current);
    return () => editor.destroy();
  }, [X, n, shut, drawn]);
  /* words that came from elsewhere (a request still on its way, a file, an undo) are drawn */
  const told = textOf(n);
  useEffect(() => {
    if (told !== shown.current) redrawDocument();
  }, [told]);
  useEffect(() => {
    if (empty && !n.boId) void load(X, redraw);
  }, [empty, X, n]);
  const open = empty && !n.boId ? rows(X, n) : [];
  useEffect(() => {
    const id = documentId(n),
      told = (of: unknown) => {
        if (of !== id) return;
        redrawDocument();
        setOld(true);
      };
    staleHeard.add(told);
    return () => void staleHeard.delete(told);
  }, [n]);
  /* underlined with no element of their own, so nothing moves under the caret */
  // the words and a new drawing move what is marked
  useEffect(() => {
    if (!box.current || typeof Highlight === "undefined") return;
    const found = [...box.current.querySelectorAll<HTMLElement>(".ned-t")].flatMap(line =>
      marks(X, line.textContent ?? "").flatMap(m => rangeOf(line, m.from, m.to) ?? [])
    );
    CSS.highlights.set(FOUND, new Highlight(...found));
    return () => void CSS.highlights.delete(FOUND);
  }, [X, value, drawn]);
  return (
    <section className="nn-job">
      {old ? (
        <p className="nd-br-old" role="status" data-s-old="">
          Your copy is old: another tab saved this document first. Its text is shown.
        </p>
      ) : null}
      <div ref={box} className="nd-br-doc" />
      {empty ? (
        <div className="nn-starts">
          {open.length ? (
            <Button
              kind="quiet"
              small
              icon="database"
              label="A request"
              data-s-tab-crm=""
              onClick={e => setFrom(e.currentTarget)}
            />
          ) : null}
          <Button
            kind="quiet"
            small
            icon="file-up"
            label="A file"
            data-s-from-file=""
            onClick={() => file.current?.click()}
          />
          <input
            ref={file}
            type="file"
            hidden
            accept=".txt,.md,.text,.pdf,.docx"
            onChange={async e => {
              const picked = e.target.files?.[0];
              e.target.value = "";
              if (!picked) return;
              const done = await fillFrom(
                picked,
                () => textOf(n),
                text => {
                  setText(X, n, text);
                  redraw();
                }
              );
              if (done === "unread") K.toast(`${picked.name}: only text, PDF and Word files are read`);
              if (done === "kept") K.toast("Your text was kept");
            }}
          />
        </div>
      ) : null}
      {from ? (
        <Choose
          by={from}
          label="An open request of the CRM"
          options={open.map((r, i) => ({ id: String(i), label: r.t || "Untitled request", sub: r.c || undefined }))}
          chosen={[]}
          onChange={([i]) => {
            const r = open[Number(i)];
            const filled = () => {
              P.again(K);
            };
            if (r) void takeRequest(K, X, n, r, filled).then(filled);
            filled();
          }}
          onClose={() => setFrom(null)}
        />
      ) : null}
    </section>
  );
}
