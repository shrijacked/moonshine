/* The side panel: 424 px, 12 px from the edge, over the page darkened and blurred with the menu. It slides in,
   and out again before `onClose` is told. Escape, the cross and a press on the dark close it. It is a dialog
   named by what it shows: the focus stays inside, the page behind is inert, and the focus goes back to what opened it. On a phone it fills the window.
   It is drawn in place (tests and styles find it inside the screen) and shown in the browser's top layer. */
import "./parts.css";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useBack } from "./back.ts";
import { Button } from "./button.tsx";
import { holdTab } from "./focus.ts";

const OUT = 220;

/* everything beside the panel, at each step up to the page: it takes no press and no Tab while the panel shows. The message stays
   usable, for its "Undo" */
function behind(box: HTMLElement) {
  const done: HTMLElement[] = [];
  for (let at: HTMLElement = box; at.parentElement && at !== document.body; at = at.parentElement)
    for (const el of at.parentElement.children)
      if (el !== at && el instanceof HTMLElement && !el.inert && el.id !== "toast") {
        el.inert = true;
        done.push(el);
      }
  return done;
}

export function Panel(props: {
  label: string;
  mark?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** beside the button that closes it */
  end?: ReactNode;
  footer?: ReactNode;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null),
    [leaving, setLeaving] = useState(false),
    back = useRef<Element | null>(null);
  const close = () => setLeaving(true);
  useLayoutEffect(() => {
    back.current = document.activeElement;
    box.current?.showPopover();
    box.current?.querySelector<HTMLElement>("aside")?.focus({ preventScroll: true });
    const dimmed = box.current ? behind(box.current) : [];
    return () => {
      for (const el of dimmed) el.inert = false;
      if (back.current instanceof HTMLElement && back.current.isConnected) back.current.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const done = setTimeout(props.onClose, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : OUT);
    return () => clearTimeout(done);
  }, [leaving, props.onClose]);
  useBack(close, true);
  /* Escape closes it wherever the focus went; a popup or a window over it takes its own Escape first */
  // biome-ignore lint/correctness/useExhaustiveDependencies: `close` only sets state, one listener for the panel's life
  useEffect(() => {
    const out = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open], .ms-pop:popover-open"))
        return;
      e.preventDefault();
      close();
    };
    document.addEventListener("keydown", out);
    return () => document.removeEventListener("keydown", out);
  }, []);
  const name = useId();
  return (
    <div ref={box} popover="manual" className={`ms-over ${leaving ? "out" : ""}`}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the keyboard has Escape and the button Close */}
      <div className="ms-over-veil" role="presentation" onClick={close} />
      <aside
        className={`ms-panel ${props.className ?? ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
        aria-labelledby={name}
        tabIndex={-1}
        onKeyDown={e => {
          if (e.key === "Tab") return holdTab(e.currentTarget, e);
        }}
      >
        <header>
          {props.mark}
          <div className="ms-panel-t">
            <b id={name}>{props.title}</b>
            {props.sub ? <small>{props.sub}</small> : null}
          </div>
          <span className="ms-panel-e">
            {props.end}
            <Button kind="icon" small icon="x" label="Close" data-tip="Close (Esc)" data-ms-close="" onClick={close} />
          </span>
        </header>
        <div className="ms-panel-b">{props.children}</div>
        {props.footer ? <footer>{props.footer}</footer> : null}
      </aside>
    </div>
  );
}
