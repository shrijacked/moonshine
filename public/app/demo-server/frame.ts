/* What the demo adds around the page: the line above every screen with the way to a copy of one's own, and the note when something only
   happens in the real world (a page of another site). */
import "./frame.css";

export const OWN_COPY = "https://github.com/NexusGPT/moonshine#run-it";
const link = (words: string) => {
  const a = document.createElement("a");
  a.textContent = words;
  a.href = OWN_COPY;
  return a;
};
let turn: ReturnType<typeof setTimeout> | undefined;
/** One line for what the demo cannot do. It waits for the window the same press may open, and stands inside it: what is outside an open
    window cannot be pressed. */
export function inYourCopy(what: string) {
  clearTimeout(turn);
  turn = setTimeout(() => {
    document.querySelector(".demo-note")?.remove();
    const line = document.createElement("p");
    line.className = "demo-note";
    line.setAttribute("role", "status");
    line.popover = "manual";
    line.append(`${what} in your own copy of Moonshine.`, link("See how to run it"));
    ([...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body).append(line);
    line.showPopover();
    turn = setTimeout(() => line.remove(), 9000);
  }, 400);
}
/* an invented person has no page on a network: the address could be somebody's */
addEventListener(
  "click",
  e => {
    const to = e.target instanceof Element ? e.target.closest("a")?.href : undefined;
    if (!to || !/^https?:/.test(to) || to.startsWith(location.origin) || to === OWN_COPY) return;
    e.preventDefault();
    e.stopPropagation();
    inYourCopy("Links to other sites open");
  },
  true
);
function line() {
  const main = document.querySelector(".main");
  if (!main) return false;
  const p = document.createElement("p"),
    says = document.createElement("span");
  p.className = "demo-line";
  const more = document.createElement("span");
  more.className = "demo-more";
  more.textContent = ", nothing is saved";
  says.append("Demo: invented data", more);
  addEventListener("demo:run", () => {
    says.textContent = "Demo: invented people, the closest to your text. Nothing is saved.";
  });
  const tries = document.createElement("span");
  p.append(says, tries, link("Get your own copy"));
  main.prepend(p);
  /* drawn once the page has started: the list uses the page's own parts */
  void import("./guide.tsx").then(g => g.mount(tries));
  return true;
}
if (!line()) {
  const seen = new MutationObserver(() => line() && seen.disconnect());
  seen.observe(document.documentElement, { childList: true, subtree: true });
}
