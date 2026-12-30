/* What stands beside the decisions of a calibration where the people search scores (next.tsx): the way to the next people, and always the way
   back to those who wait. Invented data only.
   Run: node --test public/app/ui/criteria/next-people.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { createCalibration } from "../calib/calib.ts";
import { APPSERVICE, start as startWords } from "../words.ts";

emptyPage();
startWords();
Object.assign(APPSERVICE, { searchScores: true, search: "Scoutbase" });
const { NextPeople } = await import("./next.tsx");

/** what a recruiter reads beside the decisions, after these verdicts on the first of three people */
function beside(search: object, ...verdicts: string[]) {
  const need = { uid: "need-1" },
    X = Object.assign(Object.create(null), {
      open: need,
      needs: [need],
      searches: [{ name: "Invented", need: 0, src: "LinkedIn", ...search }]
    }),
    of = createCalibration(
      { people: ["a", "b", "c"].map(id => ({ id, scores: {} })), criteria: [], musts: [] },
      () => {}
    );
  for (const v of verdicts) {
    of.one.verdict(v);
    of.one.save();
  }
  of.one.show(true);
  const html = renderToStaticMarkup(createElement(NextPeople, { K: Object.create(null), X, of }));
  return html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
}

test("the answers, what the next people can cost, and the way back stand together", () => {
  const said = beside({ ask: { titles: ["Buyer"] } }, "yes", "no");
  for (const words of [
    "Your Yes and No, and what mattered, go to Scoutbase. Your notes stay here.",
    "Find 25 more like these",
    "Up to 25 credits",
    "Continue reviewing"
  ])
    assert.ok(said.replaceAll("|", "").includes(words), `${words} in ${said}`);
  const unsure = beside({ ask: { titles: ["Buyer"] } }, "unsure");
  assert.match(unsure, /Find 25 more like these/);
  assert.doesNotMatch(unsure, /Your Yes and No/, "unsure is told to nobody");
});

test("a need with no search that can run again says how to find more, and keeps the way back to who waits", () => {
  for (const search of [{ way: "similar", ask: { titles: ["Buyer"] } }, { ask: { titles: [], fields: {} } }, {}]) {
    const said = beside(search, "yes");
    assert.match(said, /Run a search for this need to find more people\./);
    assert.match(said, /Continue reviewing/);
    assert.doesNotMatch(said, /Find 25|credits/);
  }
});
