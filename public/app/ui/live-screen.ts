/* Which React screen the page shows. React and Astryx are read when the person first opens such a screen, so this file
   imports neither. */
import type { App, Screen } from "../../../src/screen-types.ts";
import { must } from "./dom.ts";
import { newVersion } from "./new-version.ts";
import { shared } from "./shared.ts";
import type { OpenView } from "../_kit/react/view.ts";

export function liveScreen() {
  /* the code already read: a move to it draws in the same turn */
  const loaded = new Map<string, Awaited<ReturnType<NonNullable<Screen["view"]>>>["default"]>();
  let open: typeof import("../_kit/react/view.ts").openView | null = null;
  /** reads the code of the screen `id`; null when it is here */
  const read = (id: string, load: NonNullable<Screen["view"]>) =>
    open && loaded.has(id)
      ? null
      : Promise.all([import("../_kit/react/view.ts"), load()]).then(([view, screen]) => {
          open = view.openView;
          loaded.set(id, screen.default);
        });
  let live: { id: string; view: OpenView } | null = null,
    reading = "";
  const close = () => {
    live?.view.close();
    live = null;
    reading = "";
    must(document, "#view", HTMLElement).removeAttribute("aria-busy");
  };
  /** an empty box for the screen `id`, in place of the screen before */
  const box = (id: string) => {
    close();
    const v = must(document, "#view", HTMLElement),
      el = document.createElement("div"),
      grey = !!v.querySelector(".op-page");
    v.className = "view";
    v.replaceChildren(el);
    el.className = `scr v-${id}`;
    /* the first screen takes the place of the page's own grey shape: its grey shape is there at once */
    if (grey) {
      el.classList.add("wt-on");
      setTimeout(() => el.classList.remove("wt-on"), 1000);
    }
    return el;
  };
  /** Draws the screen the page is on. While its code is being read, the screen before stays and the answer is false. */
  const draw = (K: App, load: NonNullable<Screen["view"]>) => {
    const id = K.S.view,
      v = must(document, "#view", HTMLElement);
    if (live?.id === id) {
      document.body.dataset.cur = id;
      v.dataset.cur = id;
      v.dataset.arg = K.S.arg ? K.S.arg.toString() : "";
      must(v, ".scr", HTMLElement).dataset.st = K.S.state;
      live.view.draw(K, K.S.state);
      return true;
    }
    if (reading === id) return false;
    reading = id;
    const left = () => K.S.view !== id || reading !== id;
    const put = () => {
      const screen = loaded.get(id);
      if (open && screen) live = { id, view: open(box(id), screen) };
    };
    const wait = read(id, load);
    if (!wait) {
      put();
      return draw(K, load);
    }
    v.setAttribute("aria-busy", "true");
    wait.then(
      () => {
        if (left()) return;
        put();
        K.redraw();
      },
      async () => {
        if (left() || (await newVersion()) === "reloads" || left()) return;
        const el = box(id),
          again = document.createElement("button");
        el.classList.add("ms-lost");
        el.textContent = "This page did not load. Check the connection.";
        again.type = "button";
        again.className = "ms-lost-again";
        again.textContent = "Try again";
        again.onclick = () => location.reload();
        el.append(again);
      }
    );
    return false;
  };
  /* the code of a React screen is read while the pointer is still on its link, so the click opens it at once */
  document.addEventListener("pointerover", e => {
    const id = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-go]")?.dataset.go : "",
      load = id ? shared.SCREENS?.[id]?.view : null;
    if (id && load) read(id, load)?.catch(() => {}); /* the click says it did not load */
  });
  /* and every screen's code while the app is idle */
  const all = () => {
    for (const [id, screen] of Object.entries(shared.SCREENS ?? {}))
      if (screen.view) read(id, screen.view)?.catch(() => {});
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => setTimeout(all, 600), { timeout: 4000 });
  return { draw, close, read };
}
