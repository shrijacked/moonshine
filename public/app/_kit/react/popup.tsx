/* A popup placed by its button, in the browser's top layer (nothing cuts it) and never outside the window. Escape, a press
   outside or a move of the page behind closes it, and the focus goes back to the button. Tab walks its controls and stays inside;
   a menu closes on Tab. Menu is a popup of actions. */
import "./parts.css";
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Hit } from "./button.tsx";
import { holdTab } from "./focus.ts";
import { Icon } from "./kit.tsx";
import { place } from "./place.ts";

export function Popup(props: {
  /** the button it stands by */
  by: HTMLElement | null;
  label: string;
  onClose: () => void;
  className?: string;
  role?: "menu" | "dialog";
  onKeyDown?: (e: KeyboardEvent) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null),
    close = useRef(props.onClose);
  close.current = props.onClose;
  useLayoutEffect(() => {
    const el = box.current,
      by = props.by;
    if (!el || !by) return;
    el.showPopover();
    const put = () => {
      el.style.maxHeight = "";
      const p = place(
        by.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.scrollHeight },
        {
          width: innerWidth,
          height: innerHeight
        }
      );
      el.style.left = `${p.left}px`;
      el.style.top = `${p.top}px`;
      el.style.maxHeight = `${p.maxHeight}px`;
      el.classList.toggle("up", p.up);
    };
    put();
    const seen = new ResizeObserver(put);
    seen.observe(el);
    /* a part that says where the focus starts wins over the first control */
    const first =
      el.querySelector<HTMLElement>("[data-first]") ??
      el.querySelector<HTMLElement>("[autofocus],input,[role=menuitem],[role=option],button");
    first?.focus({ preventScroll: true });
    const out = (e: Event) => {
      if (e.target instanceof Node && !el.contains(e.target) && !by.contains(e.target)) close.current();
    };
    const moved = () => close.current();
    addEventListener("pointerdown", out, true);
    addEventListener("resize", moved);
    by.setAttribute("aria-expanded", "true");
    return () => {
      seen.disconnect();
      removeEventListener("pointerdown", out, true);
      removeEventListener("resize", moved);
      by.setAttribute("aria-expanded", "false");
      if (el.contains(document.activeElement)) by.focus({ preventScroll: true });
    };
  }, [props.by]);
  if (!props.by) return null;
  return (
    // both roles take a name
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it always has the role of a menu or a dialog
    <div
      ref={box}
      popover="manual"
      role={props.role ?? "dialog"}
      aria-label={props.label}
      className={`ms-pop ${props.className ?? ""}`}
      onKeyDown={e => {
        if (e.key === "Escape" || (e.key === "Tab" && props.role === "menu")) {
          e.stopPropagation();
          if (e.key === "Escape") e.preventDefault();
          props.by?.focus({ preventScroll: true });
          return props.onClose();
        }
        if (e.key === "Tab") {
          e.stopPropagation();
          return holdTab(e.currentTarget, e);
        }
        props.onKeyDown?.(e);
      }}
    >
      {props.children}
    </div>
  );
}

/** the arrows move through the lines of a popup */
export function arrows(e: KeyboardEvent, role: "menuitem" | "option") {
  const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (!by) return;
  e.preventDefault();
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>(`[role^=${role}]`)],
    at = all.findIndex(x => x === document.activeElement);
  all[at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length]?.focus();
}

export type Action = {
  label: string;
  icon?: string;
  /** a short fact at the end of the line, such as a key */
  end?: ReactNode;
  run: () => void;
  off?: boolean;
  /** why it is off, on hover */
  why?: string;
  bad?: boolean;
  /** a line over this one */
  apart?: boolean;
  hooks?: { [hook: `data-${string}`]: string };
};

export function Menu(props: { by: HTMLElement | null; label: string; items: Action[]; onClose: () => void }) {
  /* a menu that marks its choice keeps the mark's place on every line, so that the words start under each other */
  const marks = props.items.some(a => a.icon === "check");
  return (
    <Popup by={props.by} label={props.label} role="menu" onClose={props.onClose} onKeyDown={e => arrows(e, "menuitem")}>
      {props.items.map(a => (
        <Hit
          key={a.label}
          label={a.label}
          role="menuitem"
          tabIndex={-1}
          className={`ms-mi ${a.bad ? "bad" : ""} ${a.apart ? "apart" : ""}`}
          isDisabled={a.off}
          tooltip={a.why}
          onClick={() => {
            props.by?.focus({ preventScroll: true });
            props.onClose();
            a.run();
          }}
          {...a.hooks}
        >
          {a.icon ? (
            <Icon name={a.icon} size={14} />
          ) : marks ? (
            <Icon name="check" size={14} className="ms-blank" />
          ) : null}
          <span className="ms-mt">{a.label}</span>
          {a.end ? <em>{a.end}</em> : null}
        </Hit>
      ))}
    </Popup>
  );
}
