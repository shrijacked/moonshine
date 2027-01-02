/* While something is read, a screen shows its grey shape and no words; a screen reader still hears what is being read.
   Run: node --test public/app/ui/waiting.test.ts */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../scripts/lib/load-tsx.ts";

emptyPage();
const { Waiting, WaitingWord } = await import("./waiting.tsx");
const { SaidLine } = await import("./missing.tsx");

const drawn = (el: Parameters<typeof renderToStaticMarkup>[0]) => {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(el);
  return [
    page.textContent,
    page.firstElementChild?.getAttribute("aria-label"),
    page.querySelectorAll(".wt-bar").length
  ];
};

test("what is being read is a grey shape with a name for a screen reader, and no words", () => {
  assert.deepEqual(drawn(createElement(Waiting, { label: "Reading the files", lines: 2 })), [
    "",
    "Reading the files",
    2
  ]);
  assert.deepEqual(drawn(createElement(WaitingWord, { label: "Counting" })), ["", "Counting", 1]);
});

test("a line about the CRM is grey while its state is read, and says its words once it is known", () => {
  const said = { icon: "loader", words: "Reading the CRM's requests" };
  assert.deepEqual(drawn(createElement(SaidLine, { said: { ...said, reading: true } })), ["", said.words, 3]);
  assert.equal(
    drawn(createElement(SaidLine, { said: { icon: "loader", words: "Copying 5 people" } }))[0],
    "Copying 5 people"
  );
});

test("every grey shape is drawn from waiting.tsx, so that all of them have one look and one light", () => {
  const ui = new URL("./", import.meta.url),
    other = readdirSync(ui, { recursive: true, encoding: "utf8" })
      .filter(f => f.endsWith(".tsx"))
      .filter(f => readFileSync(new URL(f, ui), "utf8").includes("@astryxdesign/core/Skeleton"));
  assert.deepEqual(other, []);
});
