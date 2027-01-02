/* What of the app's frame is open, and how the person left the side bar. frame.tsx draws it; the keys of _kit/app.ts and the
   screens change it here, so neither has to know React. */
import { APP } from "../../_kit/app.ts";
import { must } from "../dom.ts";
import { data } from "../search/state.ts";
import { keepShape, shapeOf } from "../shape.ts";
import { AppStore } from "../store.ts";

type Frame = {
  search: boolean;
  help: boolean;
  /** on a phone: the side bar ("more") or the other actions of the top bar ("acts"), as a sheet from the bottom */
  sheet: "" | "more" | "acts";
  collapsed: boolean;
  /** the entry of the menu a pointer is down on */
  pressed: string;
  /** draws the frame again; main.ts sets it once React is on the page */
  draw(): void;
};
export const FRAME: Frame = {
  search: false,
  help: false,
  sheet: "",
  collapsed: false,
  pressed: "",
  draw() {}
};

export function show(part: Partial<Pick<Frame, "search" | "help" | "sheet" | "pressed">>) {
  Object.assign(FRAME, part);
  FRAME.draw();
}

const KEPT = "app.sidebar.collapsed";
/* Below 1200 px the bar starts folded, so a page keeps its width; opened there, it stays open only until the window changes. The
   person's own choice is for wider windows. */
const narrow = () => matchMedia("(max-width: 1199px)").matches;
let openHere = false;
/** whether the side bar shows only its icons */
export const folded = () => (narrow() ? !openHere : FRAME.collapsed);
const mark = () => must(document, "#app", HTMLElement).classList.toggle("collapsed", folded());
const keep = () => keepShape("menu", { lines: FRAME.collapsed ? 0 : 1 });
/** the grey menu of the page's start (index.html) is folded as the menu was the last time, until the person's own choice is read */
export function foldAsBefore() {
  FRAME.collapsed = shapeOf("menu")?.lines === 0;
  mark();
}

/** Folds the side bar to its icons, and keeps it so for the person (sample mode: for the tab's session). */
export function collapse(on = !folded()) {
  if (narrow()) {
    openHere = !on;
    mark();
    return FRAME.draw();
  }
  FRAME.collapsed = on;
  keep();
  mark();
  FRAME.draw();
  const X = data(APP);
  try {
    if (X.real) {
      X.ui.sbCollapsed = on;
      X.save("ui");
      void AppStore?.flush?.(); /* written at once, not after the store's pause: a reload right after keeps it */
    } else sessionStorage.setItem(KEPT, on ? "1" : "0");
  } catch {
    /* storage may be blocked: the bar then forgets at reload */
  }
}

/** the side bar as the person left it */
export function readCollapsed() {
  const X = data(APP);
  try {
    FRAME.collapsed = X.real ? !!X.ui.sbCollapsed : sessionStorage.getItem(KEPT) === "1";
  } catch {
    FRAME.collapsed = false;
  }
  keep();
  mark();
  matchMedia("(max-width: 1199px)").addEventListener("change", () => {
    openHere = false;
    mark();
    FRAME.draw();
  });
}
