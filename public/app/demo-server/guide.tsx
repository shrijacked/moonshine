/* "What to try" in the line above the screens: six acts, each a press that brings to its place, with a mark once it was done. It opens when
   it is pressed, and never by itself. */
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { APP } from "../_kit/app.ts";
import { Icon } from "../_kit/react/kit.tsx";
import { O01X } from "../ui/data.ts";
import { O01NEED, O01NEEDPAGE } from "../ui/screen-need.ts";
import { SEQ } from "../ui/screen-sequences.ts";
import { shared } from "../ui/shared.ts";
import { type Act, did, done, onDone } from "./done.ts";

const ACTS: { id: Act; name: string; says: string }[] = [
  { id: "launch", name: "Launch a need", says: "Paste any job text, or take an example" },
  { id: "proof", name: "See the proof", says: "Why a person fits, line by line" },
  { id: "calibrate", name: "Calibrate", says: "Pick the better of two: the weights follow" },
  { id: "sequence", name: "Start a sequence", says: "Messages leave, and somebody answers" },
  { id: "answer", name: "Answer a reply", says: "Draft it, shorten it, send it" },
  { id: "scores", name: "Choose who scores", says: "The people search, or your criteria" }
];

/** the need with people to look at: the one that is open, else the first */
const need = () => {
  const n = O01X.open ?? O01X.needs[0];
  if (n) O01NEED.open(O01NEED.key(n));
  return n;
};
const WAY: { [act in Act]: () => void } = {
  launch: () => APP.go("o01-newneed"),
  proof() {
    if (!need()) return APP.go("o01-needs");
    /* somebody who fits well: there is the most to read */
    const best = [...O01NEEDPAGE.ranked()].sort((a, b) => (O01X.scoreOf(b) ?? 0) - (O01X.scoreOf(a) ?? 0))[0];
    APP.go("o01-person", `p=${encodeURIComponent(String(best?.id ?? ""))}`);
    setTimeout(() => document.querySelector<HTMLElement>('[data-pn-tab="match"]')?.click(), 450);
  },
  calibrate() {
    if (!need()) return APP.go("o01-needs");
    shared.O01CRGO = Date.now();
    O01NEEDPAGE.pickTab("assessment");
    APP.go("o01-need", "tab=assessment");
  },
  sequence() {
    APP.go("o01-sequences");
    setTimeout(() => SEQ.startNew(APP), 450);
  },
  answer: () => APP.go("o01-inbox"),
  scores: () => APP.go("o01-connections")
};

function Guide() {
  const has = useSyncExternalStore(onDone, done);
  return (
    <DropdownMenu
      menuWidth={320}
      button={{
        size: "sm",
        variant: "ghost",
        label: has.length ? `What to try, ${has.length} of ${ACTS.length}` : "What to try"
      }}
      items={ACTS.map(a => ({
        id: a.id,
        label: <span data-demo-act={a.id}>{a.name}</span>,
        description: a.says,
        icon: (
          <Icon
            name={has.includes(a.id) ? "circle-check" : "circle"}
            className={has.includes(a.id) ? "demo-did" : ""}
          />
        ),
        onClick: WAY[a.id]
      }))}
    />
  );
}
export function mount(at: HTMLElement) {
  createRoot(at).render(<Guide />);
  /* the proof was seen once the tab that holds it is open */
  const seen = () => document.querySelector('[data-pn-tab="match"][aria-selected="true"]') && did("proof");
  new MutationObserver(seen).observe(document.body, {
    childList: true,
    subtree: true,
    attributeFilter: ["aria-selected"]
  });
}
