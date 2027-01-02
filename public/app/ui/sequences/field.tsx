/* The text of a step as an editable field, with each variable as one word the caret steps over. */
import { type RefObject, useLayoutEffect } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { SEQ } from "../screen-sequences.ts";

/* ---- the text: the page's own editable field, with each variable as one word the caret steps over ---- */
const variable = (k: string) => {
  const el = document.createElement("span");
  el.className = "o01sq-var";
  el.contentEditable = "false";
  el.dataset.v = k;
  el.textContent = SEQ.VARS[k];
  return el;
};
/** the text in the field, its variables written as {first} */
const read = (el: Node): string => {
  let s = "";
  for (const n of el.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) s += n.textContent;
    else if (n instanceof HTMLElement && n.dataset.v) s += `{${n.dataset.v}}`;
    else if (n.nodeName === "BR") s += "\n";
    else if (n.nodeName === "DIV" || n.nodeName === "P") s += (s && !s.endsWith("\n") ? "\n" : "") + read(n);
    else s += n.textContent;
  }
  return s;
};
const draw = (el: HTMLElement, text: string) =>
  el.replaceChildren(
    ...text
      .split(/(\{\w+\}|\n)/)
      .filter(Boolean)
      .map(part =>
        part === "\n"
          ? document.createElement("br")
          : SEQ.VARS[part.slice(1, -1)] && part.startsWith("{")
            ? variable(part.slice(1, -1))
            : part
      )
  );
/** puts the caret at the end of the field, unless it stands in it already */
const caretIn = (el: HTMLElement) => {
  const sel = getSelection();
  if (!sel || (sel.rangeCount && el.contains(sel.anchorNode))) return sel;
  el.focus();
  sel.selectAllChildren(el);
  sel.collapseToEnd();
  return sel;
};
/** puts a variable where the caret is */
export const insert = (el: HTMLElement, k: string) => {
  const sel = caretIn(el);
  if (!sel) return;
  el.focus();
  const r = sel.getRangeAt(0),
    space = document.createTextNode(" ");
  r.deleteContents();
  r.insertNode(space);
  r.insertNode(variable(k));
  r.setStartAfter(space);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};

export function Message({ K, text, el }: { K: App; text: string; el: RefObject<HTMLDivElement | null> }) {
  useLayoutEffect(() => {
    /* drawn only when the text is another one than the field holds: what is being typed and the caret stay */
    if (el.current && read(el.current) !== text) draw(el.current, text);
    if (!SEQ.Q.focus) return;
    SEQ.Q.focus = false;
    if (el.current && matchMedia("(min-width: 761px)").matches) caretIn(el.current);
  });
  return (
    <>
      {/* a text area cannot hold the variables as whole words */}
      <div
        ref={el}
        className="o01sq-field"
        role="textbox"
        tabIndex={0}
        aria-multiline="true"
        aria-label="Message"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        data-sq-tx=""
        onInput={e => SEQ.setText(K, read(e.currentTarget))}
      />
    </>
  );
}
