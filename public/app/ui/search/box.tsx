/* The parts around the sentence of a search (say.tsx): the words under it, the small menu of one piece, a file in the place of the sentence,
   the sources and who of the CRM is asked. */

import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Popover } from "@astryxdesign/core/Popover";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { Icon, Press } from "../../_kit/react/kit.tsx";
import { inDemo } from "../demo.ts";
import { SaidLine } from "../missing.tsx";
import { unread } from "../search-asked.ts";
import { AppStore } from "../store.ts";
import { Pill } from "../table/cells.tsx";
import { WaitingWord } from "../waiting.tsx";
import { APPBRAND, APPSERVICE } from "../words.ts";
import { ADD, piecesOf, SIX, wordOf } from "./marks.ts";
import { closeMenu, menuOf, openAdd, pick, pressWord, type Row, undo } from "./pieces.ts";
import { AV, avLabel, B, M } from "./state.ts";
import { fileFinds } from "./visit.ts";

export const SOURCES = [
  { id: "LinkedIn", icon: "linkedin", label: () => APPSERVICE.searchHead },
  { id: "CRM", icon: "database", label: () => "CRM" }
];
export function pressSource(K: App, id: string) {
  if (!M.src.delete(id)) M.src.add(id);
  K.redraw();
}

/** a word with the part that was typed in bold */
export function Found({ text, typed: q = "" }: { text: string; typed?: string }) {
  const plain = (s: string) => [...s].map(c => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "")[0] ?? c).join(""),
    i = q.trim() ? plain(text).toLowerCase().indexOf(plain(q.trim()).toLowerCase()) : -1,
    end = i + q.trim().length;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export function BoxMenu({ K, X }: { K: App; X: Needs }) {
  const el = useRef<HTMLDivElement>(null),
    m = menuOf(X),
    mo = B.menu;
  useLayoutEffect(() => {
    /* under what was clicked, inside the box */
    const box = el.current?.parentElement,
      from =
        mo?.from === "add"
          ? "[data-s-addf]"
          : mo?.from === "mark"
            ? `[data-s-mark="${mo.k}"]`
            : `[data-s-hl] [data-a="${mo?.a}"]`,
      a = box?.querySelector(from)?.getBoundingClientRect();
    if (!el.current || !box || !a) return;
    const b = box.getBoundingClientRect();
    el.current.style.top = `${a.bottom - b.top + 6}px`;
    el.current.style.left = `${Math.max(10, Math.min(a.left - b.left, b.width - el.current.offsetWidth - 10))}px`;
  });
  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-s-menu],[data-s-mark],[data-s-addf]")) return;
      closeMenu();
      K.redraw();
    };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, [K]);
  if (!m || !mo) return null;
  const line = (r: Row, i: number) => (
    <Press
      key={`${r.act}${r.label}`}
      label={r.label}
      className={i === B.mi ? "on" : ""}
      data-s-mo={i}
      onClick={() => {
        pick(X, i);
        K.redraw();
      }}
    >
      <Icon name={r.icon} />
      <span>
        <Found text={r.label} typed={r.typed} />
      </span>
      {r.tag ? <small>{r.tag}</small> : null}
      {r.more ? <Icon name="chevron-right" /> : null}
    </Press>
  );
  return (
    <div className="sch-menu" ref={el} data-s-menu="" data-view={mo.view} role="dialog" aria-label={m.name}>
      <b>
        <Icon name={m.icon} />
        {m.name}
        {m.unsure ? "?" : ""}
      </b>
      {m.find ? (
        <TextInput
          key={`${mo.view}${mo.from}`}
          size="sm"
          label={m.find}
          isLabelHidden
          hasAutoFocus={mo.from !== "piece"}
          startIcon={<Icon name="search" />}
          placeholder={m.find}
          value={mo.q}
          data-s-mq=""
          onChange={v => {
            mo.q = v;
            B.mi = 0;
            K.redraw();
          }}
        />
      ) : null}
      {m.question ? <small>{m.question}</small> : null}
      {m.rows.map(line)}
      {m.acts.length ? <hr /> : null}
      {m.acts.map((r, i) => line(r, m.rows.length + i))}
      {m.foot ? <small>{m.foot}</small> : null}
    </div>
  );
}

/** the words under the text: what a search can say, with a check once it is said, and one quiet line on what just happened */
export function Words({ K }: { K: App }) {
  if (!M.q.trim()) return null;
  const said = new Set(
      piecesOf(M.q)
        .filter(p => !p.unsure && !p.excl)
        .map(p => p.key)
    ),
    six = SIX.map(w => w[0]),
    act = (f: () => void) => () => {
      f();
      K.redraw();
    };
  return (
    <>
      <div className="sch-words" data-s-row="">
        {[...six, ...[...said].filter(k => !six.includes(k))].map(k => (
          <Press
            key={k}
            label={wordOf(k)}
            className={`${said.has(k) ? "ok" : ""} ${B.ringK === k ? "on" : ""}`}
            data-s-mark={k}
            onClick={act(() => pressWord(k))}
          >
            {said.has(k) ? <Icon name="check" size={12} /> : null}
            {wordOf(k)}
          </Press>
        ))}
        <Press label="Add a field" data-s-addf="" onClick={act(openAdd)}>
          <Icon name="plus" size={12} />
          Add a field
        </Press>
        {M.svcWait ? (
          <span data-s-wait="">
            <WaitingWord label="Reading your words" width={56} />
          </span>
        ) : null}
      </div>
      {M.svcNo && !inDemo() ? (
        <small className="sch-ln" data-s-noans="">
          The reading service did not answer: these marks are a first reading by this page
        </small>
      ) : null}
      {B.kf >= 0 ? (
        <small className="sch-ln" data-s-khint="">
          <kbd>←</kbd> <kbd>→</kbd> move from piece to piece · <kbd>Enter</kbd> opens its menu · <kbd>Esc</kbd> back to
          the text
        </small>
      ) : null}
      {B.done ? (
        <small className="sch-ln" data-s-done="" role="status">
          {B.done.t}
          {B.undo ? <Button size="sm" variant="ghost" label="Undo" data-s-bundo="" onClick={act(undo)} /> : null}
        </small>
      ) : null}
    </>
  );
}

/** the file in the box and which of the six fields it holds */
export function FileInBox({ K, narrow }: { K: App; narrow: (v: string) => void }) {
  const f = M.file,
    finds = fileFinds(K),
    miss = finds.find(x => !x.found);
  if (!f) return null;
  return (
    <div className="sch-file">
      <div data-s-filerow="">
        <Icon name={f.ic} size={18} />
        <span className="sch-who">
          <b>{f.name}</b>
          <small>{f.meta}</small>
        </span>
        {f.unread ? (
          <Pill tone="mute" icon="info" label="Not read here" />
        ) : (
          <Pill tone="good" icon="check" label="Read" />
        )}
        <IconButton
          size="sm"
          variant="ghost"
          label="Remove the file"
          tooltip="Remove"
          icon={<Icon name="x" />}
          data-s-nofile=""
          onClick={() => {
            M.file = null;
            K.setState("loaded");
          }}
        />
      </div>
      <Finds list={finds} />
      {f.text && M.ai?.off ? (
        <div data-s-ainote="">
          <SaidLine said={unread()} />
        </div>
      ) : (
        <small>Read from the file by the agent of this search</small>
      )}
      {miss ? (
        <div className="sch-toks">
          <small>Add {miss.label.toLowerCase()}</small>
          {ADD[miss.label].map(v => (
            <Button
              key={v}
              size="sm"
              variant="secondary"
              label={v}
              icon={<Icon name="plus" />}
              data-s-add={v}
              onClick={() => narrow(v)}
            />
          ))}
        </div>
      ) : (
        <small>{APPBRAND.name} has what it needs for a first search</small>
      )}
    </div>
  );
}
/** the six fields, found or not said */
export const Finds = ({ list }: { list: { label: string; icon: string; found: boolean }[] }) => (
  <ul className="sch-finds">
    {list.map(x => (
      <li key={x.label} className={x.found ? "" : "z"}>
        <Icon name={x.found ? "check" : x.icon} />
        {x.label} <small>{x.found ? "found" : "not said"}</small>
      </li>
    ))}
  </ul>
);

/** which candidates of the CRM: free now, free soon, or every one of them */
export function Availability({ K }: { K: App }) {
  const a = AV(),
    set = (to: Partial<typeof a>) => {
      Object.assign(a, to);
      AppStore.save("ui.search");
      K.redraw();
    };
  return (
    <Popover
      label="Availability in the CRM"
      placement="below"
      alignment="start"
      content={
        <div className="sch-av" data-s-avm="">
          <b>Availability in the CRM</b>
          <CheckboxInput
            label="Available now"
            description="On the bench"
            value={a.now}
            onChange={now => set({ now })}
            data-s-avnow=""
          />
          <CheckboxInput
            label={`Free soon, within ${a.days} days`}
            value={a.soon}
            onChange={soon => set({ soon })}
            data-s-avsoon=""
          />
          <NumberInput
            size="sm"
            label="Days"
            min={1}
            max={365}
            value={a.days}
            onChange={n => set({ days: Math.max(1, Math.min(365, Math.round(n ?? 60))) })}
            data-s-avdays=""
          />
          <small>Nothing ticked: every candidate of the CRM.</small>
        </div>
      }
    >
      <Button
        size="sm"
        variant="ghost"
        label={avLabel(a)}
        endContent={<Icon name="chevron-down" />}
        data-tip="Availability in the CRM"
        data-s-av=""
      />
    </Popover>
  );
}
