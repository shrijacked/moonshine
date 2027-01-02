/* Back draws the screen the address names, including Home when view is absent. Dummy screens only.
   Run: node --test public/app/_kit/app-back.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";
import { start as startKit, APP } from "./app.ts";
import { cover } from "./cover.ts";
import { shared } from "../ui/shared.ts";

const window = emptyPage();
history.replaceState(null, "", "/app/ui/index.html?nostore=1");
document.body.innerHTML = '<div id="app"></div>';
const Blank = () => null;
shared.SCREENS = {
  "o01-home": { title: "Home", states: [["loaded", "Dashboard"]], view: async () => ({ default: Blank }) },
  "o01-needs": { title: "Needs", states: [["loaded", "Cards"]], view: async () => ({ default: Blank }) },
  "o01-every-search": {
    title: "Searches",
    states: [["loaded", "Every search"]],
    view: async () => ({ default: Blank })
  }
};
startKit();
const pop = () => window.dispatchEvent(new window.PopStateEvent("popstate"));

test("start leaves the bare address", () => {
  assert.equal(APP.S.view, "o01-home");
  assert.equal(location.search, "?nostore=1");
});

test("bare address, Needs, Back draws Home", () => {
  APP.go("o01-needs");
  assert.equal(APP.S.view, "o01-needs");
  history.replaceState(null, "", "/app/ui/index.html?nostore=1");
  pop();
  assert.equal(APP.S.view, "o01-home");
  assert.equal(location.search, "?nostore=1");
});

test("unknown view on Back draws Home", () => {
  APP.go("o01-needs");
  history.replaceState(null, "", "/app/ui/index.html?view=not-a-screen&nostore=1");
  pop();
  assert.equal(APP.S.view, "o01-home");
});

test("Back to view=o01-home draws Home", () => {
  APP.go("o01-needs");
  history.replaceState(null, "", "/app/ui/index.html?view=o01-home&nostore=1");
  pop();
  assert.equal(APP.S.view, "o01-home");
});

test("Forward after that Back draws Needs again", () => {
  APP.go("o01-needs");
  history.replaceState(null, "", "/app/ui/index.html?nostore=1");
  pop();
  history.replaceState(null, "", "/app/ui/index.html?view=o01-needs&nostore=1");
  pop();
  assert.equal(APP.S.view, "o01-needs");
});

test("Back closes the overlay and keeps the screen", () => {
  let closed = 0;
  APP.go("o01-needs");
  cover(() => {
    closed += 1;
  });
  pop();
  assert.equal(closed, 1);
  assert.equal(APP.S.view, "o01-needs");
});

test("Back to an old page name goes to the page that stands there now, not to Home", () => {
  APP.go("o01-home");
  Object.assign(shared, { O01: () => ({ needs: [], searches: [], open: null }) });
  history.replaceState(null, "", "/app/ui/index.html?view=o01-searches&nostore=1");
  pop();
  /* with no need, the old Searches of a need is the Searches page, which says how a search starts */
  assert.equal(APP.S.view, "o01-every-search");
});

test("a panel that took another's place and closes at once takes one step back, not two", async t => {
  APP.go("o01-needs");
  const back = t.mock.method(history, "back", () => {});
  cover(() => {})();
  cover(() => {})();
  await new Promise(done => setTimeout(done));
  assert.equal(back.mock.callCount(), 1);
  history.replaceState(null, "");
  pop();
  assert.equal(APP.S.view, "o01-needs");
});
