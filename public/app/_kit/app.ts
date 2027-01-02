/* The frame of the app: the side bar, the top bar, the search box (mod K), the keyboard shortcuts, the message at the foot, and the
   moves between the screens of shared.SCREENS. K is what each screen is handed. */
import { mayAct } from "../ui/table/letters.ts";
import { undoFor } from "./undo-key.ts";
import { markKeys } from "./keys-mark.ts";
import { hueOf } from "./mark.ts";
import { faceOf, wanting } from "./faces.ts";
import { drawIcons } from "./icons.ts";
import type { App, AppData, AppState, Person, Screen } from "../../../src/screen-types.ts";
import { liveScreen } from "../ui/live-screen.ts";
import { APPWORDS } from "../ui/words.ts";
import { TEAM } from "./team.ts";
import { collapse, FRAME, show } from "../ui/shell/frame.ts";
import { moved } from "../ui/old-pages.ts";
import { PAGES } from "../ui/shell/search.ts";
import { shared } from "../ui/shared.ts";
import { sampleTag } from "../ui/sample-tag.ts";
import { covered, uncover } from "./cover.ts";
import { travel } from "./react/travel.ts";
import { must, near, one } from "../ui/dom.ts";

export let APP: App;

const HOME = "o01-home";
/* the menu from top to bottom: which side the next page comes from */
const ORDER = [
  "o01-home",
  "o01-needs",
  "o01-people",
  "o01-sequences",
  "o01-inbox",
  "o01-clients",
  "o01-connections",
  "o01-team"
];

/** The address of a screen. What a test or the demo opened the page with stays in it on every move. */
export function address(view: string, arg = "") {
  const now = new URLSearchParams(location.search),
    kept = ["nostore", "nopdl", "store"].flatMap(k => {
      const v = now.get(k);
      return v && /^[a-z0-9-]{1,20}$/.test(v) ? [`&${k}=${v}`] : [];
    });
  return `${location.pathname}?view=${view}${arg ? `&${arg}` : ""}${kept.join("")}`;
}

/** Leaves a page that is being drawn and has nothing to show, and says why. */
export function leaveFor(K: App, view: string, why: string) {
  setTimeout(() => {
    K.go(view);
    K.toast(why);
  });
}

/** What this file did when the page loaded: main.ts calls it once, in the page's order. */
export function start() {
  markKeys();
  (function () {
    "use strict";
    const D: AppData = shared.DATA || (shared.DATA = { criteria: [], people: [] });
    if (!Array.isArray(D.people)) D.people = [];
    const NEED0 = { title: "", client: "", unit: "", deadline: "", limit: "", received: "", text: "" },
      DN = () => D.need || NEED0;
    const HOME0 = {
      member: "",
      campaigns: [],
      accounts: [],
      replies_waiting: 0,
      inbox_waiting: 0
    };
    const P = D.people,
      H = D.home || HOME0,
      T = TEAM,
      SC = shared.SCREENS || {};
    const ESCAPES: { [c: string]: string } = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
    const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, c => ESCAPES[c]);
    const qs = new URLSearchParams(location.search);
    const MAC = /Mac|iP(hone|ad)/.test(navigator.platform),
      MODK = MAC ? "⌘" : "Ctrl";
    if (qs.get("still") === "1") document.documentElement.classList.add("still");
    const ic = (n: string, c = "") => `<i data-lucide="${n}" class="ic ${c}"></i>`;
    const kbd = (k: string) =>
      `<span class="kbds">${k
        .split(" ")
        .map(x => `<kbd>${x === "mod" ? MODK : esc(x)}</kbd>`)
        .join("")}</span>`;
    const city = (p: Person | Pick<Person, "location">) => String(p.location || "").split(",")[0];
    /* a person's picture: the https address a people search gave (picture), else a sample person's file (img); the letters stay under it,
   and for good when it does not load. No referrer: the picture's host is not told which page shows it. */
    const img = (p: Person) =>
      /^https:\/\//i.test(faceOf(p))
        ? faceOf(p)
        : "../../_data/img/" +
          encodeURIComponent(
            String(p.img || "")
              .split("/")
              .pop() ?? ""
          );
    /* The page runs no script written in its markup (server/static-answer.ts), so a picture laid over its letters is heard here: shown once it
       has loaded, taken away when it failed. */
    for (const heard of ["load", "error"])
      document.addEventListener(
        heard,
        e => {
          if (!(e.target instanceof HTMLImageElement) || !e.target.matches("[data-over]")) return;
          if (heard === "error") e.target.remove();
          else e.target.style.opacity = "1";
        },
        true
      );
    const av = (p: Person, s = 32) => {
      const face = wanting(p) ? ` data-face="${esc(p.id)}"` : "";
      return `<span class="av"${face} data-hue="${hueOf(p.name)}" style="--s:${s}px">${esc(p.initials)}${faceOf(p) ? `<img src="${esc(img(p))}" alt="" referrerpolicy="no-referrer" data-over>` : ""}</span>`;
    };
    /* a person's stage is kept under a fixed key (KW.KEY); a screen draws KW.stageOf(key) */
    const KW = APPWORDS;
    const stage = (p: Person) =>
      p.skipped
        ? "Skipped"
        : !p.kept
          ? "To review"
          : !p.stage || KW.key(p.stage) === KW.KEY.sourced
            ? "Kept"
            : KW.key(p.stage);
    const ring = (p: Person | Pick<Person, "score">, s = 34) =>
      `<span class="ring" style="--s:${s}px;--v:${esc(p.score ?? 0)}"${p.score == null ? ` data-tip="No score yet"` : ""}><b>${esc(p.score ?? "–")}</b></span>`;
    const first = (p: Person) => p.short.split(" ")[0];
    /* a person's place in the list, looked for once while they stand there: every line of every table asks it */
    const at = new WeakMap<Person, number>();
    const idx = (p: Person) => {
      const had = p ? at.get(p) : undefined;
      if (had != null && P[had] === p) return had;
      const i = P.indexOf(p);
      if (i >= 0) at.set(p, i);
      return i;
    };
    const NEEDS = () =>
      !T
        ? []
        : [
            ...H.campaigns.map((c, i) => ({
              ...c,
              own: T.owners[i].map(j => T.members[j]),
              closes: i === 0 ? DN().deadline : "",
              team: T.name,
              mine: T.owners[i].includes(0)
            })),
            ...T.extra.map(c => ({
              ...c,
              own: c.owners.map(j => T.members[j]),
              team: T.name,
              mine: c.owners.includes(0)
            }))
          ];

    /* ---------- state ---------- */
    const known = (v: string | null) => (v && SC[v] ? v : HOME),
      stateOf = (v: string, state: string | null) => {
        const all = SC[v]?.states || [[""]];
        return all.find(x => x[0] === state)?.[0] ?? all[0][0];
      };
    const S: AppState = { view: known(qs.get("view")), state: "", arg: qs };
    S.state = stateOf(S.view, qs.get("state"));

    /* ---------- the top bar (the side bar and the search box are in ui/shell/) ---------- */
    const topHTML = (sc: Screen) =>
      `<div class="crumbs">${sc.crumbs ? sc.crumbs(K, S.state) : `<b>${esc(sc.title)}</b>`}</div>${sampleTag()}<div class="tacts">${sc.acts ? sc.acts(K, S.state) : ""}</div>`;
    let toastT: ReturnType<typeof setTimeout> | undefined;
    function toast(t: string, undo?: unknown) {
      const el = must(document, "#toast", HTMLElement);
      el.innerHTML = `<span>${esc(t)}</span>${undo ? `<button data-act="undo">Undo${kbd("Z")}</button>` : ""}`;
      /* a function given as `undo` is what the button does; anything else leaves the screen to hear data-act="undo" */
      if (typeof undo === "function")
        one(el, "button")?.addEventListener(
          "click",
          () => {
            el.classList.remove("on");
            undo();
          },
          { once: true }
        );
      el.classList.add("on");
      clearTimeout(toastT);
      toastT = setTimeout(() => el.classList.remove("on"), undo ? 5000 : 2600);
    }
    /* ---------- draw ---------- */
    const icons = () => drawIcons();
    const LIVE = liveScreen();
    function drawView() {
      const sc = SC[S.view];
      if (!sc) return; /* a test page with no screens draws the frame alone */
      if (LIVE.draw(K, sc.view)) must(document, "#top", HTMLElement).innerHTML = topHTML(sc);
      icons();
      FRAME.draw();
    }
    function open(v: string, arg: URLSearchParams, state: string | null) {
      if (S.view !== v || state != null) S.state = stateOf(v, state);
      S.view = v;
      S.arg = arg;
      FRAME.sheet = "";
      drawView();
    }
    function go(view: string, asked = "") {
      /* a page that a tab of a need replaced is read as that tab (ui/old-pages.ts) */
      const [v, arg] = moved(K, view, new URLSearchParams(asked)) ?? [view, asked];
      if (!SC[v]) return;
      /* a move to another screen adds a step to the browser history, so Back returns to the screen before; the same screen replaces its own
         step, and another one that of the panel it is opened from */
      keep();
      if (S.view === v) history.replaceState(history.state, "", address(v, arg));
      else history[covered() ? "replaceState" : "pushState"](null, "", address(v, arg));
      open(v, new URLSearchParams(arg), null);
    }
    /* A person's own move to another screen, as one movement: the screen before stays until the code of the next is read, then
       the two cross, the new one from the side its entry has in the menu. The last press wins. */
    let moves = 0;
    function move(view: string, asked?: string) {
      const n = ++moves,
        sc = SC[view],
        order = ORDER,
        from = order.indexOf(S.view),
        to = order.indexOf(view),
        side = view === S.view ? undefined : to >= 0 && from >= 0 && to < from ? "up" : "down";
      const step = () => {
        if (n === moves) travel(() => go(view, asked), side);
      };
      const wait = sc?.view ? LIVE.read(view, sc.view) : null;
      if (wait) void wait.then(step, step);
      else step();
    }
    /* where a screen was read to, for Back */
    const places = new Map<string, number[]>(),
      scrollers = () => [...document.querySelectorAll<HTMLElement>("#view, #view .scr, #view .mt-scroll")];
    const keep = () =>
      places.set(
        location.search,
        scrollers().map(el => el.scrollTop)
      );
    history.scrollRestoration = "manual";
    /* Back and Forward of the browser: draw the screen the address names, without adding a step */
    window.addEventListener("popstate", () => {
      if (uncover()) return;
      let q = new URLSearchParams(location.search),
        v = known(q.get("view")),
        state = q.get("state");
      /* an old page name goes to its new page; any other unknown name, or none, is Home as on the first draw */
      const to = moved(K, q.get("view") ?? "", q);
      if (to) {
        history.replaceState(history.state, "", address(...to));
        [v, q, state] = [to[0], new URLSearchParams(to[1]), null];
      }
      ["view", "nostore", "nopdl", "store", "state"].forEach(k => q.delete(k));
      const at = places.get(location.search);
      open(v, q, state);
      if (at) for (const [i, el] of scrollers().entries()) el.scrollTop = at[i] ?? 0;
    });
    /* ---------- events ---------- */
    const ACTS: { [act: string]: () => void } = {
      help: () => show({ help: true }),
      collapse: () => collapse()
    };
    document.addEventListener("click", e => {
      const act = ACTS[near(e, "[data-act]")?.dataset.act ?? ""],
        link = near(e, "[data-go]");
      if (act) return act();
      if (!link) return;
      if (link instanceof HTMLAnchorElement && link.href) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return; /* the browser opens it in its own tab or window */
        e.preventDefault();
      }
      /* a person's own press on a link moves as one movement; code that calls K.go reads the page at once, so it does not */
      move(link.dataset.go ?? "", link.dataset.arg);
    });
    let afterG = 0; /* when G was pressed: the next key names a page */
    const KEYS: { [key: string]: (e: KeyboardEvent) => void } = {
      "g": () => (afterG = Date.now()),
      "/": e => {
        e.preventDefault();
        if (S.view !== "o01-people") go("o01-people");
      },
      "?": () => show({ help: true }),
      "n": () => go("o01-newneed"),
      "c": () => go("o01-newneed"),
      "[": () => collapse()
    };
    /* before every screen's own keys: what Z means while a message offers "Undo" */
    document.addEventListener(
      "keydown",
      e => {
        const active = document.activeElement instanceof HTMLElement ? document.activeElement : null,
          undo = undoFor(e, active, () => one(document, '#toast.on [data-act="undo"]'));
        if (!undo || !mayAct(e)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        undo.click();
        one(document, "#toast")?.classList.remove("on");
      },
      true
    );
    document.addEventListener("keydown", e => {
      const tg = e.target instanceof HTMLElement ? e.target : null,
        typing = /INPUT|TEXTAREA|SELECT/.test(tg?.tagName ?? "") || !!tg?.isContentEditable,
        mod = e.metaKey || e.ctrlKey,
        k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (mod && k === "k") {
        e.preventDefault();
        return show({ search: !FRAME.search });
      }
      /* a window over the page has the keys to itself, and so has an open menu */
      if (one(document, "dialog:modal") || tg?.closest('[role="menu"]')) return;
      if (k === "Escape" && typing) return tg?.blur();
      if (typing || mod || e.altKey) return;
      /* a letter typed in words is not a key (table/letters.ts) */
      if (!mayAct(e)) return;
      if (Date.now() - afterG < 900) {
        afterG = 0;
        const page = PAGES.find(([, letter]) => letter === k);
        if (page) move(page[0]);
        return;
      }
      if (SC[S.view]?.key?.(k, e, K) === true) return;
      if (one(document, ".ms-over:popover-open")) return; /* the page behind a panel takes no key */
      KEYS[k]?.(e);
    });

    /* ---------- the kit handed to each screen ---------- */
    const K: App = (APP = {
      D,
      P,
      H,
      T,
      S,
      esc,
      ic,
      kbd,
      av,
      ring,
      city,
      first,
      idx,
      stage,
      NEEDS,
      toast,
      go,
      icons,
      arg: n => S.arg.get(n),
      state: () => S.state,
      setState: s => {
        S.state = s;
        drawView();
      },
      redraw: () => drawView()
    });

    /* ---------- boot ---------- */
    const app = must(document, "#app", HTMLElement);
    app.className = "app nav-side table-rows";
    /* the page comes with the frame, grey inside (ui/index.html): it stays, so that nothing blinks as the app takes it over */
    if (!app.querySelector("#view"))
      app.innerHTML = `<div id="side"></div><div class="main"><div class="top" id="top"></div><div class="view" id="view"></div></div><div class="toast" id="toast"></div>`;
    const old = moved(K, qs.get("view") ?? "", qs);
    if (old) {
      history.replaceState(history.state, "", address(...old));
      Object.assign(S, { view: old[0], arg: new URLSearchParams(old[1]) });
      S.state = stateOf(S.view, null);
    } else if (qs.has("view") && qs.get("view") !== S.view) {
      /* a page that is no page (a mistyped or an old link) is Home: the address says so, and keeps no word of what it named */
      history.replaceState(history.state, "", address(S.view));
    }
    drawView();
    requestAnimationFrame(() => requestAnimationFrame(() => app.classList.add("ready")));
  })();
}
