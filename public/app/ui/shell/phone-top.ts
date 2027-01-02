/* The top bar on a phone. The screens hand it their breadcrumb and their buttons as text, so what it shows is read from what
   they drew: a back arrow to the breadcrumb's parent (its last link), else the product mark; the page's name (the last item);
   the page's main action (its primary button in the top bar, else its own element marked data-phone-main) as one button; and
   one button that opens the other actions. phone.tsx draws them in the two places made here. */
import { must, one, qsa } from "../dom.ts";
import { FRAME } from "./frame.ts";

export const PHONE = window.matchMedia("(max-width:760px)");
export const TOP: { lead?: HTMLElement; acts?: HTMLElement } = {};
const top = () => must(document, "#top", HTMLElement);

export const actLabel = (b: HTMLElement) =>
  (b.getAttribute("aria-label") || b.dataset.tip || b.textContent || "").replace(/\s+/g, " ").trim();
/** the actions of the top bar with no place of their own on a phone */
export const others = () =>
  [...qsa(top(), ".tacts > :is(button,a)")].filter(b => !b.matches("[data-act=help], .btn.pri") && actLabel(b));
export const parent = () => [...qsa(top(), ".crumbs a[data-go]")].at(-1) ?? one(document, "#view .ms-head a.ms-up");
/** the words of a title, without the initials of a face, the letter of a mark or the figure beside it */
function said(title: Element) {
  const words = title.cloneNode(true);
  if (!(words instanceof Element)) return "";
  for (const mark of qsa(words, ".av, .tile, .ms-cl, .ms-n, [aria-hidden=true]")) mark.remove();
  return words.textContent.trim();
}
/** The bar's name of the page. A screen with a Head says its title here alone (page.css hides it there); a title that holds a
    control, such as a name to change, stays in the Head, and the bar then says nothing. */
export const pageName = () => {
  const title = one(document, "#view .ms-head h1");
  if (title) return title.querySelector("button,a,input,select,textarea,[contenteditable]") ? "" : said(title);
  return [...(one(top(), ".crumbs")?.children ?? [])]
    .filter(e => !e.matches(".ic, svg"))
    .map(e => e.textContent.trim())
    .filter(Boolean)
    .at(-1);
};
/** the figure beside the page's title (the Head's count), which the bar draws grey after the name as the head does */
export const pageCount = () =>
  pageName() ? (one(document, "#view .ms-head h1 > .ms-n")?.textContent.trim() ?? "") : "";
/** the page's main action, when the top bar does not hold it already */
export const mainOf = () => (one(top(), ".tacts .btn.pri") ? null : one(document, "#view [data-phone-main]"));

const place = () => {
  const el = document.createElement("span");
  el.dataset.o01tb = "";
  return el;
};
function draw() {
  const crumbs = one(top(), ".crumbs"),
    acts = one(top(), ".tacts");
  if (!PHONE.matches || !crumbs || !acts || TOP.lead?.isConnected) return;
  TOP.lead = place();
  TOP.acts = place();
  crumbs.before(TOP.lead);
  acts.append(TOP.acts);
  FRAME.draw();
}

/** the main action shows its label when the page's name keeps room; else its icon only */
export function fit() {
  const n = one(top(), ".o01tb-name");
  if (!n) return;
  top().classList.remove("o01tb-io");
  /* too narrow for the name: it breaks into a second line or is cut */
  if (n.clientWidth < 110 && (n.offsetHeight > 24 || n.scrollWidth > n.clientWidth)) top().classList.add("o01tb-io");
}

export function start() {
  new MutationObserver(draw).observe(top(), { childList: true });
  PHONE.addEventListener("change", () => {
    FRAME.sheet = "";
    FRAME.draw();
    if (PHONE.matches) draw();
    else {
      TOP.lead?.remove();
      TOP.acts?.remove();
    }
  });
  window.addEventListener("resize", fit);
  draw();
}
