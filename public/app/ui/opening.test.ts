/* The app page is the app's own frame from its first moment, grey inside and with no words; Welcome is not.
   Run: node --test public/app/ui/opening.test.ts */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const page = (file: string) => new JSDOM(readFileSync(new URL(file, import.meta.url), "utf8")).window.document;

test("the app page opens as its own frame, grey, and names itself to a screen reader only", () => {
  const app = page("./index.html").querySelector("#app");
  for (const part of ["#side", ".main > #top", ".main > #view", "#toast"]) assert.ok(app?.querySelector(part), part);
  assert.equal(app?.textContent?.trim(), "");
  assert.equal(app?.querySelector("#view [role=status]")?.getAttribute("aria-label"), "Opening Moonshine");
  assert.ok(app?.querySelectorAll("#view .wt-bar").length);
});

test("Welcome does not show the app's frame", () => {
  assert.equal(page("../welcome/index.html").querySelector(".op-page"), null);
});
