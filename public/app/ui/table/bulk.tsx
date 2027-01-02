/* The bar of the ticked lines: centred on the list, not on the window. What does not fit on its one line goes behind "...",
   the last actions first. */
import { Button } from "@astryxdesign/core/Button";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../_kit/react/kit.tsx";

export function BulkBar({
  noun,
  list,
  last,
  children
}: {
  noun: string;
  list: () => Element | null;
  /** what stands at the end, after "..." */
  last: ReactNode;
  children: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null),
    [more, setMore] = useState(false),
    [over, setOver] = useState(0),
    fit = () => {
      const el = bar.current,
        box = list()?.getBoundingClientRect();
      if (!el || !box) return;
      el.style.left = `${Math.round(box.left + box.width / 2)}px`;
      el.style.maxWidth = `${Math.round(box.width - 16)}px`;
      const all = [...el.children].filter(
        (c): c is HTMLElement => c instanceof HTMLElement && !c.matches("[data-mt-own],dialog")
      );
      for (const a of all) a.classList.remove("mt-over");
      /* only what takes room in the bar is an action: a lane's closed window beside its button is left alone */
      const acts = all.filter(a => a.offsetWidth > 0);
      let n = 0;
      for (const a of [...acts].reverse()) {
        if (el.scrollWidth <= el.clientWidth + 1) break;
        a.classList.add("mt-over");
        a.style.setProperty("--at", String(n++));
        el.classList.add("mt-full");
      }
      el.classList.toggle("mt-full", n > 0);
      setOver(n);
    };
  useLayoutEffect(fit);
  useEffect(() => {
    const seen = new ResizeObserver(fit),
      box = list();
    if (box) seen.observe(box);
    return () => seen.disconnect();
    // oxlint-disable-next-line react/exhaustive-deps -- one watcher for the life of the bar
  }, []);
  /* the actions behind "..." close with a press elsewhere, with Escape, and once one of them is done */
  useEffect(() => {
    if (!more) return;
    const shut = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target instanceof Node && bar.current?.contains(e.target))
      )
        setMore(false);
    };
    const done = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".mt-over") && !e.target.closest("[aria-haspopup]"))
        setMore(false);
    };
    const el = bar.current;
    addEventListener("pointerdown", shut, true);
    addEventListener("keydown", shut, true);
    el?.addEventListener("click", done);
    return () => {
      removeEventListener("pointerdown", shut, true);
      removeEventListener("keydown", shut, true);
      el?.removeEventListener("click", done);
    };
  }, [more]);
  return (
    <div
      ref={bar}
      className={`ms-bulk mt-bulk ${more ? "mt-more" : ""}`}
      role="toolbar"
      aria-label={`Ticked ${noun}`}
      data-t-bulk=""
    >
      {children}
      {over ? (
        <Button
          size="sm"
          variant="secondary"
          isIconOnly
          label="More actions"
          icon={<Icon name="more-horizontal" />}
          aria-expanded={more}
          onClick={() => setMore(!more)}
          data-mt-own=""
          data-mt-more=""
        />
      ) : null}
      {last}
    </div>
  );
}
