/* "Suggestions" beside the sheet's buttons: what the reasons of the recruiter's choices propose for the criteria (reason.ts), in a
   window with one line for each. Nothing changes in the criteria before Accept. */

import { Button as Plain } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { useEffect, useReducer, useState } from "react";
import type { App, Need } from "../../../../../src/screen-types.ts";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Html, Icon } from "../../../_kit/react/kit.tsx";
import { AiSampleLine } from "../../ai-sample-line.ts";
import { Mark } from "../../criteria/assess-card.tsx";
import { O01REASON } from "../../reason.ts";
import { O01NEEDPAGE as P } from "../../screen-need.ts";
import { AppStore } from "../../store.ts";
import { Waiting } from "../../waiting.tsx";
import { APPBRAND } from "../../words.ts";
import { type Line, linesOf, waits } from "./lines.ts";
import "./suggest.css";

/** a decided line is gone from the sheet of the window before the others close up */
const LEAVE_MS = 160;

function Change({ line }: { line: Line }) {
  if (line.k === "weights")
    return (
      <span className="nd-sg-w">
        <s>{Math.round(line.from)}%</s>
        <b>{Math.round(line.to)}%</b>
      </span>
    );
  return (
    <span className="nd-sg-w">
      {line.k === "texts" ? "New text" : line.kind === "must" ? "Must have" : "Nice to have"}
    </span>
  );
}

function Row({ line, leaving, decide }: { line: Line; leaving: boolean; decide: (accept: boolean) => void }) {
  const [open, setOpen] = useState(false),
    added = line.k === "texts" ? line.add : line.k === "added" ? line.text : undefined,
    quotes = line.k === "weights" ? [] : line.from.filter(Boolean);
  return (
    <li className="nd-sg-line" data-s-sug-line={line.key} data-k={line.k} data-leaving={leaving || undefined}>
      <div>
        <Mark c={{ name: line.name, kind: line.k === "added" && line.kind === "must" ? "must" : "nice" }} />
        <span className="nd-sg-said">
          <b>{line.name}</b>
          {line.why ? <small>{line.why}</small> : null}
          {added ? <q>{added}</q> : null}
          {quotes.length ? (
            <>
              <Hit
                className="nd-sg-qb"
                label={`${quotes.length} quote${quotes.length === 1 ? "" : "s"}`}
                aria-expanded={open}
                data-s-sugq=""
                onClick={() => setOpen(!open)}
              />
              {open ? (
                <ul>
                  {quotes.map(q => (
                    <li key={q}>
                      <q>{q}</q>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </span>
        <Change line={line} />
        <span className="nd-sg-ans">
          <Button kind="quiet" small label="Refuse" data-s-sugno="" onClick={() => decide(false)} />
          <Button small label={line.k === "added" ? "Add" : "Accept"} data-s-sugok="" onClick={() => decide(true)} />
        </span>
      </div>
    </li>
  );
}

export function Suggestions({ K, n }: { K: App; n: Need }) {
  const [, again] = useReducer((x: number) => x + 1, 0),
    [open, setOpen] = useState(false),
    [leaving, setLeaving] = useState<string[]>([]),
    [failed, setFailed] = useState(false);
  useEffect(() => O01REASON.on(() => again()), []);
  const p = P.shut(n) ? null : O01REASON.proposals(n),
    lines = p ? linesOf(p) : [],
    quiet = p ? waits(p.state) : "",
    there = !!p && p.n >= 5 && (lines.length > 0 || !!quiet);
  useEffect(() => {
    if (!there) setOpen(false);
  }, [there]);
  if (!p || !there) return null;
  const decide = (keys: string[], accept: boolean) => {
    setFailed(false);
    setLeaving(l => [...l, ...keys]);
    /* decided once the line has left, and at once if the page closes before */
    let done = false;
    const apply = () => {
      if (done) return;
      done = true;
      stop?.();
      for (const key of keys)
        try {
          O01REASON.decide(n, key, accept);
        } catch (e) {
          console.error(e);
          setFailed(true);
          break;
        }
      setLeaving([]);
      P.again(K);
    };
    const stop = AppStore?.onLeave(apply);
    setTimeout(apply, LEAVE_MS);
  };
  const all = lines.map(l => l.key);
  return (
    <>
      <Plain
        size="sm"
        variant="ghost"
        label="Suggestions"
        icon={<Icon name="sparkles" />}
        endContent={lines.length ? <b className="nd-sg-n">{lines.length}</b> : null}
        data-s-sug=""
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      {open ? (
        <Dialog
          isOpen
          onOpenChange={() => setOpen(false)}
          width={640}
          maxHeight="88dvh"
          className="ms-win nd-sg"
          data-s-sugwin=""
        >
          <Layout
            header={
              <DialogHeader
                title="Suggestions"
                subtitle={`${p.n} choices, ${p.reasons} reasons`}
                onOpenChange={() => setOpen(false)}
                endContent={
                  lines.length ? (
                    <span className="nd-sg-all">
                      <Button
                        kind="quiet"
                        small
                        label="Refuse all"
                        data-s-sugall="no"
                        onClick={() => decide(all, false)}
                      />
                      <Button small label="Accept all" data-s-sugall="ok" onClick={() => decide(all, true)} />
                    </span>
                  ) : null
                }
              />
            }
            content={
              <LayoutContent>
                {p.sample ? <Html html={AiSampleLine.html(true)} /> : null}
                <ul className="nd-sg-list">
                  {lines.map(line => (
                    <Row
                      key={line.key}
                      line={line}
                      leaving={leaving.includes(line.key)}
                      decide={accept => decide([line.key], accept)}
                    />
                  ))}
                </ul>
                {p.state === "asking" ? (
                  <Waiting label={quiet} lines={1} height={20} />
                ) : quiet ? (
                  <p className="nd-sg-quiet">{quiet}</p>
                ) : null}
                {failed ? (
                  <p className="nd-sg-quiet" role="status">
                    {APPBRAND.name} could not apply that line. Nothing was changed by it.
                  </p>
                ) : null}
              </LayoutContent>
            }
          />
        </Dialog>
      ) : null}
    </>
  );
}
