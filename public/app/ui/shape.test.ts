/* What is kept of how a list looked, for the next wait: numbers only, and nothing broken comes back.
   Run: node --test public/app/ui/shape.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";

/* Node has a storage of its own, which works only with a file: the page's stands in its place */
Object.defineProperty(globalThis, "localStorage", { value: emptyPage().localStorage, configurable: true });
const { keepShape, shapeOf, useLines } = await import("./shape.ts");

/** how many grey lines stand for a list that is read */
function lines(list: string, first: number, most?: number) {
  const Asks = () => useLines(list, null, first, most);
  return Number(renderToStaticMarkup(createElement(Asks)));
}

test("a list waits with as many lines as it had; the first time with the usual number", () => {
  assert.equal(lines("needs", 5), 5);
  keepShape("needs", { lines: 3 });
  assert.equal(lines("needs", 5), 3);
  keepShape("needs", { lines: 400 });
  assert.equal(lines("needs", 5), 12, "no more than a page shows");
  keepShape("needs", { lines: 0 });
  assert.equal(lines("needs", 5), 1, "one that was empty");
});

test("what is kept is added to what was there, and read back as whole numbers", () => {
  keepShape("people", { lines: 8, all: 31, wide: 1100, cols: { name: 240.4 } });
  keepShape("people", { lines: 9 });
  assert.deepEqual(shapeOf("people"), { lines: 9, all: 31, wide: 1100, high: undefined, cols: { name: 240 } });
});

test("what is broken, old or made by hand counts as nothing kept", () => {
  for (const text of ["", "null", "[]", "{", '"8"', '{"lines":"8"}', '{"lines":-1}', '{"lines":1e99}']) {
    localStorage.setItem("app.shape.broken", text);
    assert.equal(shapeOf("broken"), null, text);
    assert.equal(lines("broken", 4), 4, text);
  }
  localStorage.setItem("app.shape.broken", '{"lines":2,"high":"tall","cols":{"name":"wide","owner":90}}');
  assert.deepEqual(shapeOf("broken"), {
    lines: 2,
    all: undefined,
    wide: undefined,
    high: undefined,
    cols: { owner: 90 }
  });
});
