/* The views of a table with cells: the kit's tabs with their sliding line, on the page above the table. A tab is carried to
   another place; the open one is duplicated, renamed, set back or deleted from its menu. */
import { useEffect, useRef, useState } from "react";
import { Button } from "../../_kit/react/button.tsx";
import { Icon } from "../../_kit/react/kit.tsx";
import { type Action, Menu, Popup } from "../../_kit/react/popup.tsx";
import { Tabs } from "../../_kit/react/tabs.tsx";
import { drag, dragged } from "../table/carry.ts";
import type { Col, Model } from "../table/model.ts";
import { WaitingCount } from "../waiting.tsx";

type Look<R> = ReturnType<Model<R>["look"]>;

/** a tab follows the hand, the others make room; `go` gets the new order of the ids */
function carryTab(e: PointerEvent, box: HTMLElement, go: (from: number, to: number) => void) {
  const tabs = [...box.querySelectorAll<HTMLElement>('[role="tab"]')],
    tab = e.target instanceof Element ? e.target.closest<HTMLElement>('[role="tab"]') : null,
    from = tab ? tabs.indexOf(tab) : -1;
  if (!tab || from < 0) return;
  const places = tabs.map(t => t.getBoundingClientRect());
  let to = from;
  drag(e, {
    from: 6,
    start: () => tab.classList.add("mt-at"),
    move(dx) {
      const by = Math.max(
          places[0].left - places[from].left,
          Math.min(places[places.length - 1].right - places[from].right, dx)
        ),
        edge = (by < 0 ? places[from].left : places[from].right) + by;
      tab.style.transform = `translateX(${by}px)`;
      to = from;
      places.forEach((r, i) => {
        if (i < from && edge < r.left + r.width / 2) to = Math.min(to, i);
        if (i > from && edge > r.left + r.width / 2) to = Math.max(to, i);
      });
      const w = places[from].width;
      tabs.forEach((t, i) => {
        if (i === from) return;
        t.style.transition = "transform .2s cubic-bezier(.2,.9,.2,1)";
        t.style.transform = `translateX(${i > from && i <= to ? -w : i < from && i >= to ? w : 0}px)`;
      });
    },
    end(dropped) {
      for (const t of tabs) {
        t.style.transform = t.style.transition = "";
        t.classList.remove("mt-at");
      }
      if (dropped && to !== from) go(from, to);
    }
  });
}

/** `pill`: the views as one dropdown that says the chosen view and its count, for the head of a list page;
    `wait`: the lines are still read, so no view has a count yet */
export function ViewTabs<R>({
  T,
  C,
  now,
  pill,
  wait
}: {
  T: Model<R>;
  C: Col<R>[];
  now: Look<R>;
  pill?: boolean;
  wait?: boolean;
}) {
  const S = T.state,
    all = T.views(C, now.all).map(v => (wait ? { ...v, n: null } : v)),
    box = useRef<HTMLDivElement>(null),
    newest = useRef({ all, T }),
    [menu, setMenu] = useState<HTMLElement | null>(null),
    [naming, setNaming] = useState<{ id: string; name: string; by: HTMLElement | null } | null>(null),
    field = useRef<HTMLInputElement>(null),
    named = naming?.id;
  newest.current = { all, T };
  useEffect(() => {
    if (named) requestAnimationFrame(() => field.current?.select());
  }, [named]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const down = (e: PointerEvent) =>
      carryTab(e, el, (from, to) => {
        const ids = newest.current.all.filter(v => !v.menu).map(v => v.id);
        ids.splice(to, 0, ...ids.splice(from, 1));
        newest.current.T.orderViews(ids);
      });
    el.addEventListener("pointerdown", down);
    return () => el.removeEventListener("pointerdown", down);
  }, []);

  const anchor = () =>
    box.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"],[data-mt-viewpill]') ?? null;
  const rename = (id: string) =>
    setNaming({
      id,
      name: T.state.saved.find(v => v.id === id)?.name ?? "",
      by: anchor()
    });
  const duplicate = () => {
    const v = S.saved.find(x => x.id === S.view),
      name = `${v?.name ?? "View"} copy`,
      id = T.copyView(name);
    requestAnimationFrame(() => setNaming({ id, name, by: anchor() }));
  };
  const keep = () => {
    if (naming) T.renameView(naming.id, naming.name);
    setNaming(null);
  };

  const tabs = all.filter(v => !v.menu),
    others: Action[] = all
      .filter(v => v.menu)
      .map(v => ({
        label: v.name,
        ...(v.n === null ? {} : { end: v.n }),
        run: () => T.view(v.id),
        hooks: { "data-t-view": v.id }
      }));
  const open = S.saved.find(v => v.id === S.view),
    own: Action[] = open
      ? [
          { label: "Duplicate", icon: "copy", run: duplicate },
          ...(open.mine
            ? [
                { label: "Rename", icon: "pencil", run: () => rename(open.id) },
                { label: "Delete", icon: "trash-2", bad: true, run: () => T.deleteView(open.id) }
              ]
            : [{ label: "Back to the start", icon: "rotate-ccw", run: () => T.resetView(open.id) }])
        ]
      : [],
    items: Action[] = [...others, ...own.map((a, i) => (i === 0 && others.length ? { ...a, apart: true } : a))];

  /* what a tab is: the list's first view, one that came with it, or one the person saved; a page may give its own word */
  const word = (id: string) => {
    const v = S.saved.find(x => x.id === id),
      line = all.find(x => x.id === id)?.n;
    return {
      "data-say": v?.say ?? `table:${v?.mine ? "view-own" : id === T.spec.views[0].id ? "view-first" : "view"}`,
      "data-say-title": v?.name ?? "View",
      ...(line === null || line === undefined ? {} : { "data-say-line": `${line.toLocaleString("en-GB")} now` })
    };
  };
  const chosen = all.find(v => v.id === S.view),
    move = (by: number) => {
      const ids = all.map(v => v.id),
        at = ids.indexOf(S.view);
      ids.splice(Math.max(0, Math.min(ids.length - 1, at + by)), 0, ...ids.splice(at, 1));
      T.orderViews(ids);
    },
    listed: Action[] = [
      ...all.map(v => ({
        label: v.name,
        /* a string, so that a count of 0 is said as the tabs said it */
        ...(v.n === null ? {} : { end: String(v.n) }),
        icon: v.id === S.view ? "check" : undefined,
        run: () => T.view(v.id),
        hooks: { "data-t-view": v.id }
      })),
      { label: "New view", icon: "plus", apart: true, run: duplicate, hooks: { "data-mt-view": "" } },
      ...own.filter(a => a.label !== "Duplicate"),
      ...(all.findIndex(v => v.id === S.view) > 0 ? [{ label: "Move up", icon: "arrow-up", run: () => move(-1) }] : []),
      ...(all.findIndex(v => v.id === S.view) < all.length - 1
        ? [{ label: "Move down", icon: "arrow-down", run: () => move(1) }]
        : [])
    ];
  const nameBox = naming?.by ? (
    <Popup by={naming.by} label="Name of the view" className="mt-pop" onClose={keep}>
      <form
        className="mt-menu"
        onSubmit={e => {
          e.preventDefault();
          keep();
        }}
      >
        <label className="mt-name">
          <input
            ref={field}
            value={naming.name}
            aria-label="Name of the view"
            maxLength={60}
            onChange={e => setNaming({ ...naming, name: e.target.value })}
          />
        </label>
      </form>
    </Popup>
  ) : null;
  if (pill)
    return (
      <div ref={box} className="lb-view">
        <Button
          kind="white"
          endContent={
            <>
              {wait ? <WaitingCount of={T.spec.id} /> : null}
              <Icon name="chevron-down" size={13} />
            </>
          }
          label={`${chosen?.name ?? "View"}${chosen && chosen.n !== null ? ` ${chosen.n}` : ""}`}
          aria-haspopup="menu"
          aria-label={`View: ${chosen?.name ?? ""}${chosen && chosen.n !== null ? `, ${chosen.n}` : ""}`}
          data-mt-viewpill={S.view}
          {...word(S.view)}
          onClick={e => setMenu(e.currentTarget)}
        />
        {menu ? <Menu by={menu} label="View" items={listed} onClose={() => setMenu(null)} /> : null}
        {nameBox}
      </div>
    );
  return (
    <div ref={box} className="mt-views">
      {/* the line is placed again when the tabs change places */}
      <Tabs
        key={tabs.map(v => v.id).join()}
        label="View"
        value={S.view}
        items={tabs.map(v => ({
          id: v.id,
          label: v.name,
          ...(v.n === null ? {} : { count: v.n }),
          hooks: { "data-t-view": v.id, ...word(v.id) }
        }))}
        onChange={id => {
          if (!dragged.just) T.view(id);
        }}
      />
      <Button
        kind="icon"
        small
        icon="chevron-down"
        label={`More on the view ${open?.name ?? ""}`}
        aria-haspopup="menu"
        data-mt-view-menu={S.view}
        onClick={e => setMenu(e.currentTarget)}
      />
      <Button kind="icon" small icon="plus" label="Save as a new view" data-mt-view="" onClick={duplicate} />
      {menu ? <Menu by={menu} label="View" items={items} onClose={() => setMenu(null)} /> : null}
      {nameBox}
    </div>
  );
}
