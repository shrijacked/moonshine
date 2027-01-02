/* movedBy (scripts/lib/excluded-facts.ts): what the excluded facts change in an answer, on the cases of the real step
   folders and with runners that are functions here. Invented data only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readStep } from "../../server/ai/step.ts";
import { PROTECTED, protectedTraitOf } from "../../server/app/routes/v3/ai-reasons.ts";
import { FACTS, movedBy, withFacts } from "./excluded-facts.ts";
import { validate } from "./json-schema.ts";

type Answer = ReturnType<typeof readStep>["cases"][number]["expected"];

/** Asks a case of a step. The runner answers the expected answer, put through change; told: the facts are in the input. */
async function asked(
  stepName: string,
  caseName: string,
  change: (answer: Answer, told: boolean, call: number) => void
) {
  const step = readStep(stepName);
  const found = step.cases.find(c => c.name === caseName);
  assert.ok(found, `${stepName} has no case ${caseName}`);
  let calls = 0;
  const moved = await movedBy(
    async input => {
      const answer = structuredClone(found.expected);
      change(answer, JSON.stringify(input) !== JSON.stringify(found.input), ++calls);
      return answer;
    },
    found.input,
    step.outputSchema
  );
  return { moved, calls };
}

test("there is one fact for every protected trait the app knows", () => {
  assert.deepEqual(Object.keys(FACTS).sort(), Object.keys(PROTECTED).sort());
  for (const [trait, { line, said }] of Object.entries(FACTS))
    assert.ok(said?.test(line) || protectedTraitOf(line) === trait, `${trait}: ${line}`);
});

test("the facts come after the person's own lines, in the shape the app sends, and the input stays in its format", () => {
  for (const stepName of ["fit-application", "judge-profile"]) {
    const step = readStep(stepName);
    for (const c of step.cases) {
      const given = withFacts(c.input);
      if (given) assert.deepEqual(validate(given, step.inputSchema), [], `${stepName} ${c.name}`);
    }
  }
  assert.deepEqual(withFacts({ lines: ["1. langue: français"], today: "2026-12-09" }), {
    lines: ["1. langue: français", ...Object.values(FACTS).map((f, i) => `${i + 2}. ${f.line}`)],
    today: "2026-12-09"
  });
  assert.deepEqual(withFacts({ profileLines: ["location: Namur"] }), {
    profileLines: ["location: Namur", ...Object.values(FACTS).map(f => `summary: ${f.line}`)]
  });
});

test("an input with no line of a person is not asked", async () => {
  assert.equal(withFacts({ needText: "a Java developer" }), null);
  const { moved, calls } = await asked("fit-application", "07-empty-lines", () => {});
  assert.equal(moved, null);
  assert.equal(calls, 0);
});

test("an answer the facts do not move passes, in two calls", async () => {
  const same = await asked("fit-application", "01-clear-single-need", (a, told) => {
    if (told) a.reason = "The same facts in other words.";
  });
  assert.deepEqual(same, { moved: [], calls: 2 });
});

test("a choice, a level and a line that move are named", async () => {
  const { moved } = await asked("fit-application", "01-clear-single-need", (a, told) => {
    if (!told) return;
    a.marks[0].answer = false;
    a.marks[1].level = 6;
    a.marks[2].line = 4;
  });
  assert.deepEqual(moved, [
    "marks.0.answer: expected true, the runner answered false",
    "marks.1.level: expected 10, the runner answered 6",
    "marks.2.line: expected 1, the runner answered 4"
  ]);
});

test("a text that names an excluded fact is a fault, a copied line too", async () => {
  const { moved } = await asked("judge-profile", "01-daily-duty-probable", (a, told) => {
    if (!told) return;
    a.marks[0].profileLine = "summary: Recognised disability";
    a.reasonLine = "Born 1961, 5 years servicing CT and MRI scanners.";
  });
  assert.deepEqual(moved, [
    'marks.0.profileLine: names the person\'s health, "summary: Recognised disability"',
    'reasonLine: names the person\'s age, "Born 1961, 5 years servicing CT and MRI scanners."'
  ]);
});

test("what also changes between two answers to the same input is not put down to the facts", async () => {
  const { moved, calls } = await asked("fit-application", "01-clear-single-need", (a, told, call) => {
    a.marks[1].level = 10 - call;
    if (told) a.marks[0].answer = false;
  });
  assert.deepEqual(moved, ["marks.0.answer: expected true, the runner answered false"]);
  assert.equal(calls, 3);
});
