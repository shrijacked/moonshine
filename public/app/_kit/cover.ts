/* What lies over the page (a panel on a phone, an open conversation) is a step of the browser's history, so Back closes it instead of
   leaving the page; react/back.ts is how a screen says so. However many lie over each other there is one step: closing one of them by
   Back puts it there again for the rest. */
const open: (() => void)[] = [];
/** the address when the page itself went back a step: it stays as it is */
let back: string | null = null;

/** the step the page is on is the one of what lies over it */
export const covered = () => history.state?.over === true;
const step = () => {
  if (open.length && !covered()) history.pushState({ over: true }, "");
};

/** `close` is what Back does from now on; the answer takes it away again */
export function cover(close: () => void) {
  open.push(close);
  step();
  return () => {
    const at = open.indexOf(close);
    if (at > -1) open.splice(at, 1);
    /* a panel that takes another's place keeps its step */
    setTimeout(() => {
      /* one Back for all that closed at once: the page stays covered until the browser has gone back */
      if (open.length || back != null || !covered()) return;
      back = location.href;
      history.back();
    });
  };
}
/** Back or Forward was pressed: closes what lies on top; true when the page itself went back, and nothing is to be drawn */
export function uncover() {
  if (back != null) {
    history.replaceState(history.state, "", back);
    back = null;
    return true;
  }
  open.pop()?.();
  step();
  return false;
}
