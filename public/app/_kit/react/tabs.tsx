/* Tabs with a line that slides to the chosen one, and the segmented choice with a white pill that slides. The arrows of the
   keyboard move between the choices; a choice takes a click or Enter. */
import "./parts.css";
import { Hit } from "./button.tsx";
import { still } from "./travel.ts";
import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";

export type Choice<T extends string> = {
  id: T;
  label: string;
  count?: number;
  /** what a test or an older screen finds it by */
  hooks?: { [hook: `data-${string}`]: string };
};

/** A row that scrolls sideways: the chosen item is brought into it, and an end with more to come is marked (parts.css fades it). */
export function useCut(box: RefObject<HTMLElement | null>, chosen: string) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the row moves when the choice does
  useLayoutEffect(() => {
    const row = box.current;
    if (!row) return;
    const marks = () => {
      row.toggleAttribute("data-cut-l", row.scrollLeft > 1);
      row.toggleAttribute("data-cut-r", row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
    };
    const place = () => {
      const on = row.querySelector<HTMLElement>('[aria-selected="true"],[aria-current="page"],[aria-checked="true"]');
      if (on) {
        const at = on.getBoundingClientRect(),
          of = row.getBoundingClientRect();
        /* the faded end of the row stays clear of the chosen item */
        if (at.left < of.left + 32 || at.right > of.right - 32)
          row.scrollLeft += at.left + at.width / 2 - (of.left + of.width / 2);
      }
      marks();
    };
    const seen = new ResizeObserver(place);
    seen.observe(row);
    for (const item of row.children) seen.observe(item);
    void document.fonts?.ready.then(place);
    row.addEventListener("scroll", marks, { passive: true });
    return () => {
      seen.disconnect();
      row.removeEventListener("scroll", marks);
    };
  }, [chosen]);
}

/** where the words of a button start and how far they run: from its first letter to the last of its number */
function words(on: HTMLElement) {
  const texts: Node[] = [],
    walk = document.createTreeWalker(on, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (walk.currentNode.textContent?.trim()) texts.push(walk.currentNode);
  const last = texts.at(-1);
  if (!last) return { left: 0, width: on.offsetWidth };
  const range = document.createRange();
  range.setStart(texts[0], 0);
  range.setEnd(last, last.textContent?.length ?? 0);
  const said = range.getBoundingClientRect();
  return { left: said.left - on.getBoundingClientRect().left, width: said.width };
}

/** Lays the marker under the words of the chosen tab, or behind the whole chosen choice; the first placing does not move. */
function useMarker(chosen: string, under = false) {
  const box = useRef<HTMLDivElement>(null),
    mark = useRef<HTMLSpanElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the marker moves when the choice does
  useLayoutEffect(() => {
    const place = () => {
      const on = box.current?.querySelector<HTMLElement>('[aria-selected="true"],[aria-checked="true"]'),
        m = mark.current;
      if (!m) return;
      const run = on && under ? words(on) : { left: 0, width: on?.offsetWidth ?? 0 };
      m.style.width = `${run.width}px`;
      if (on) m.style.transform = `translateX(${on.offsetLeft + run.left}px)`;
    };
    const frame = requestAnimationFrame(() => mark.current?.classList.add("ready"));
    const seen = new ResizeObserver(place);
    /* the letters take their place when the face has loaded */
    void document.fonts?.ready.then(place);
    if (box.current) seen.observe(box.current);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
    };
  }, [chosen, under]);
  return { box, mark };
}

/* the tabs a person pressed last: only then does the part under them cross over (not when a page brings its tabs along) */
let pressed = { tabs: "", way: 0, at: 0 };
/** What the tabs stand over comes 8 px from the side of the chosen tab; the head stays still. */
function useCross(box: RefObject<HTMLElement | null>, tabs: string, chosen: string) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the part moves when the choice does
  useLayoutEffect(() => {
    if (pressed.tabs !== tabs || Date.now() - pressed.at > 1000 || still()) return;
    const way = pressed.way;
    pressed = { tabs: "", way: 0, at: 0 };
    /* the head is the block the tabs are in that has something under it */
    let head: Element | null = box.current?.closest(".ms-head, header, .nd-top") ?? box.current;
    while (head && !head.nextElementSibling && !head.matches(".ms-screen")) head = head.parentElement;
    for (let part = head?.nextElementSibling; part; part = part.nextElementSibling)
      part.animate([{ opacity: 0.4, translate: `${way * 8}px 0` }, {}], {
        duration: 180,
        easing: "cubic-bezier(0.1, 0.9, 0.2, 1)"
      });
  }, [chosen]);
}

function step<T extends string>(e: KeyboardEvent, all: Choice<T>[], at: T, to: (id: T) => void) {
  const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!by) return;
  e.preventDefault();
  const i = (all.findIndex(c => c.id === at) + by + all.length) % all.length;
  to(all[i].id);
  e.currentTarget.parentElement?.querySelectorAll("button")[i]?.focus();
}

export function Tabs<T extends string>(props: {
  label: string;
  items: Choice<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  const { box, mark } = useMarker(props.value, true);
  useCut(box, props.value);
  useCross(box, props.label, props.value);
  const to = (id: T) => {
    const at = (x: T) => props.items.findIndex(c => c.id === x);
    pressed = { tabs: props.label, way: Math.sign(at(id) - at(props.value)), at: Date.now() };
    props.onChange(id);
  };
  return (
    <div ref={box} role="tablist" aria-label={props.label} className={`ms-tabs ${props.className ?? ""}`}>
      {props.items.map(c => (
        <Hit
          key={c.id}
          label={c.count === undefined ? c.label : `${c.label} ${c.count}`}
          role="tab"
          aria-selected={c.id === props.value}
          tabIndex={c.id === props.value ? 0 : -1}
          onClick={() => to(c.id)}
          onKeyDown={e => step(e, props.items, props.value, to)}
          {...c.hooks}
        >
          {c.label}
          {c.count === undefined ? null : <b className="num">{c.count}</b>}
        </Hit>
      ))}
      <span ref={mark} className="ms-line" aria-hidden="true" />
    </div>
  );
}

export function Segment<T extends string>(props: {
  label: string;
  items: Choice<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  const { box, mark } = useMarker(props.value);
  return (
    <div ref={box} role="radiogroup" aria-label={props.label} className={`ms-seg ${props.className ?? ""}`}>
      <span ref={mark} className="ms-pill" aria-hidden="true" />
      {props.items.map(c => (
        <Hit
          key={c.id}
          label={c.count === undefined ? c.label : `${c.label} ${c.count}`}
          role="radio"
          aria-checked={c.id === props.value}
          tabIndex={c.id === props.value ? 0 : -1}
          onClick={() => props.onChange(c.id)}
          onKeyDown={e => step(e, props.items, props.value, props.onChange)}
          {...c.hooks}
        >
          {c.label}
          {c.count === undefined ? null : <b className="num">{c.count}</b>}
        </Hit>
      ))}
    </div>
  );
}
