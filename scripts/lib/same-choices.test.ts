/* choiceFaults (scripts/lib/same-choices.ts): what counts as a choice of an answer and what does not, on the expected
   answers of the real step folders. Invented data only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readStep } from "../../server/ai/step.ts";
import { choiceFaults } from "./same-choices.ts";
import { STEPS } from "./steps.ts";

/** A step's output format and the expected answer of one of its cases, with one change made to a copy of it. */
function changed(stepName: string, caseName: string, change: (answer: ReturnType<typeof expectedOf>) => void) {
  const answer = structuredClone(expectedOf(stepName, caseName));
  change(answer);
  return choiceFaults(answer, expectedOf(stepName, caseName), readStep(stepName).outputSchema);
}
function expectedOf(stepName: string, caseName: string) {
  const found = readStep(stepName).cases.find(c => c.name === caseName);
  assert.ok(found, `${stepName} has no case ${caseName}`);
  return found.expected;
}

for (const step of STEPS) {
  test(`${step}: the expected answer of every case makes its own choices`, () => {
    const s = readStep(step);
    for (const c of s.cases) assert.deepEqual(choiceFaults(c.expected, c.expected, s.outputSchema), [], c.name);
  });
}

test("a sentence and a number of the model's own make no difference", () => {
  const faults = changed("judge-profile", "01-daily-duty-probable", a => {
    a.reasonLine = "Another sentence that says the same.";
    a.traits[0].trait = "Works alone";
    a.traits.pop();
    a.factorMarks[0].mark = 3;
  });
  assert.deepEqual(faults, []);
});

test("a word from a fixed list differs, by its path", () => {
  const faults = changed("judge-profile", "01-daily-duty-probable", a => {
    a.marks[1].status = "likely";
  });
  assert.deepEqual(faults, ['marks.1.status: expected "met", the runner answered "likely"']);
});

test("an id differs", () => {
  const faults = changed("judge-profile", "01-daily-duty-probable", a => {
    a.marks[0].criterionId = "c9";
  });
  assert.deepEqual(faults, ['marks.0.criterionId: expected "c1", the runner answered "c9"']);
});

test("a value that is there where none is expected differs, and so does an emptied list", () => {
  const faults = changed("judge-profile", "01-daily-duty-probable", a => {
    a.factorMarks[2] = { factor: "languages", mark: 2, basisLine: "language: French (native)" };
    a.traits = [];
  });
  assert.equal(faults.length, 3);
  assert.match(faults[0], /^traits: expected \[.*, the runner answered \[\]$/);
  assert.equal(faults[1], "factorMarks.2.mark: expected null, the runner answered 2");
  assert.match(faults[2], /^factorMarks\.2\.basisLine: expected null, /);
});

test("a list of choices with an item missing differs by its length", () => {
  const faults = changed("judge-profile", "01-daily-duty-probable", a => {
    a.marks.pop();
  });
  assert.deepEqual(faults, ["marks: expected 4 items, the runner answered 3"]);
});

test("the texts of write-reasons are paired by their id, in whatever order they come", () => {
  const schema = readStep("write-reasons").outputSchema;
  const text = (id: string, level: number | null) => ({ id, level, add: "Invented.", why: "Invented.", from: ["a"] });
  const expected = { texts: [text("lang", 2), text("tool", null)], added: [] };
  assert.deepEqual(choiceFaults({ texts: [text("tool", null), text("lang", 3)], added: [] }, expected, schema), []);
  assert.deepEqual(choiceFaults({ texts: [text("tool", 1), text("lang", 2)], added: [] }, expected, schema), [
    "texts.1.level: expected null, the runner answered 1"
  ]);
  assert.deepEqual(choiceFaults({ texts: [text("tool", null), text("plan", 2)], added: [] }, expected, schema), [
    'texts: expected an item with the id "lang", the runner answered none'
  ]);
  assert.deepEqual(choiceFaults({ texts: [text("tool", null), text("tool", null)], added: [] }, expected, schema), [
    'texts: expected an item with the id "lang", the runner answered none'
  ]);
});

test("an answer outside the format fails with its faults, not with its choices", () => {
  const faults = changed("judge-profile", "01-daily-duty-probable", a => {
    delete a.reasonLine;
  });
  assert.deepEqual(faults, ["the answer does not hold in the format: (root): required reasonLine is missing"]);
});

test("a yes or no and a date differ; a format reached by $ref is read too", () => {
  const schema = {
    $defs: { day: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" } },
    type: "object",
    properties: {
      keep: { type: "boolean" },
      day: { $ref: "#/$defs/day" },
      note: { type: "string" },
      level: { type: "integer" }
    }
  };
  const expected = { keep: true, day: "2026-12-01", note: "One.", level: 4 };
  assert.deepEqual(choiceFaults({ keep: true, day: "2026-12-01", note: "Two.", level: 9 }, expected, schema), []);
  assert.deepEqual(choiceFaults({ keep: false, day: "2026-12-02", note: "One.", level: 4 }, expected, schema), [
    "keep: expected true, the runner answered false",
    'day: expected "2026-12-01", the runner answered "2026-12-02"'
  ]);
});

test("a format that refers to itself is compared without going round", () => {
  const schema = {
    type: "object",
    properties: { text: { type: "string" }, parts: { type: "array", items: { $ref: "#" } } }
  };
  assert.deepEqual(choiceFaults({ parts: [{ text: "a" }] }, { parts: [{ text: "b" }, { text: "c" }] }, schema), []);
});
