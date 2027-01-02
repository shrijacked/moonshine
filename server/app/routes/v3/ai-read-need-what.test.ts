// node --test ai-read-need-what.test.ts : crit-clear C1. The answer of read-need per criterion carries `what` (the AI's sentence,
// "" when absent), `quote` (the text's own words, "" when none) and `origin` ("stated" | "assumed"); `assess` stays with today's text for older
// screens. The contract accepts an optional `what` of at most 240 characters. Through the route against a FAKE step runner (no AI call). Invented texts only.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startFake, useFake, loadRoutes, call, envelope } from "./_ai-fake-runner.ts";
import { mapReadNeed } from "./_ai-map.ts";
import { readNeedOutputSchema } from "../../../../src/contracts/ai-tasks.ts";
import { runStep } from "../../../ai/step.ts";
import { searchMusts } from "./_ai-need-search.ts";

const NAME = "read-need";
const BODY = {
  text: "Invented job text: a tunnel works planner in Namur, a site safety pass is required, rail projects a plus."
};
const WITH: import("zod").infer<typeof readNeedOutputSchema> = {
  noNeed: false,
  title: "Tunnel works planner",
  criteria: [
    {
      text: "Site safety pass",
      priority: "must-have",
      factor: "certifications",
      origin: "stated",
      quote: "a site safety pass is required",
      what: "Holds a valid site safety pass, named on the CV or in a certificate list."
    },
    {
      text: "Rail projects",
      priority: "nice-to-have",
      factor: "sector",
      origin: "stated",
      quote: "rail projects a plus",
      what: "Has planned works on a rail project."
    },
    {
      text: "Planning software",
      priority: "nice-to-have",
      factor: "experience",
      origin: "assumed",
      quote: null,
      what: ""
    }
  ],
  conditions: [],
  questions: []
};
const WITHOUT = { ...WITH, criteria: WITH.criteria.map(({ what, ...c }) => c) };
let fake, routes;
before(async () => {
  fake = await startFake();
  routes = await loadRoutes();
});
after(async () => {
  await fake.close();
});
beforeEach(() => {
  useFake(fake);
  fake.seen.length = 0;
});

test("C1 the contract accepts a criterion with `what`, without it, and with an empty one", () => {
  assert.equal(
    readNeedOutputSchema.safeParse(WITH).success,
    true,
    JSON.stringify(readNeedOutputSchema.safeParse(WITH).error?.issues)
  );
  assert.equal(readNeedOutputSchema.safeParse(WITHOUT).success, true);
});

test("C1 the contract refuses a `what` over 240 characters", () => {
  const long = { ...WITH, criteria: [{ ...WITH.criteria[0], what: "x".repeat(241) }] };
  assert.equal(readNeedOutputSchema.safeParse(long).success, false);
  const edge = { ...WITH, criteria: [{ ...WITH.criteria[0], what: "x".repeat(240) }] };
  assert.equal(readNeedOutputSchema.safeParse(edge).success, true);
});

test("C1 mapping with `what`: the AI's sentence, the quote and the origin pass through; assess keeps today's text", () => {
  const m = mapReadNeed(WITH, BODY.text);
  assert.deepEqual(
    m.criteria.map(c => c.what),
    [WITH.criteria[0].what, WITH.criteria[1].what, ""]
  );
  assert.deepEqual(
    m.criteria.map(c => c.quote),
    ["a site safety pass is required", "rail projects a plus", ""]
  );
  assert.deepEqual(
    m.criteria.map(c => c.origin),
    ["stated", "stated", "assumed"]
  );
  assert.equal(m.criteria[0].assess, 'Stated in the need: "a site safety pass is required"');
  assert.equal(m.criteria[2].assess, "Assumed by the AI: not in the need text");
  for (const c of m.criteria)
    assert.ok(!/^Stated in the need|^Assumed by the AI/.test(c.what), "the fixed sentence is never the description");
  assert.deepEqual(
    m.criteria.map(c => [c.name, c.type, c.weight]),
    [
      ["Site safety pass", "hard", 3],
      ["Rail projects", "soft", 1],
      ["Planning software", "soft", 1]
    ]
  );
});

test("each line carries the recruiter's mark: a requirement no word softens is important, at twice the weight of a wish", () => {
  const [pass, rail] = WITH.criteria;
  const marks = (["main-work", "must-have", "important", "nice-to-have"] as const).map(priority => {
    const [c] = mapReadNeed({ ...WITH, criteria: [{ ...pass, priority, origin: "stated", quote: "x" }] }, "x").criteria;
    return [priority, c.type, c.importance, c.weight];
  });
  assert.deepEqual(marks, [
    ["main-work", "hard", "must", 3],
    ["must-have", "hard", "must", 3],
    ["important", "soft", "important", 2],
    ["nice-to-have", "soft", "nice", 1]
  ]);
  assert.equal(
    readNeedOutputSchema.safeParse({ ...WITH, criteria: [{ ...rail, priority: "important" }] }).success,
    true
  );
});

test("what only a call can settle says so, and is no word of the search; with nothing said a line is read on the profile", () => {
  const [pass] = WITH.criteria,
    out = readNeedOutputSchema.parse({
      ...WITH,
      criteria: [
        { ...pass, text: "Lives in Namur", factor: "location", where: "profile" },
        { ...pass, text: "Travels across Belgium", factor: "location", where: "call" },
        pass
      ]
    }),
    m = mapReadNeed(out, BODY.text);
  assert.deepEqual(
    m.criteria.map(c => c.where),
    ["profile", "call", "profile"]
  );
  assert.deepEqual(m.fields.location, ["Lives in Namur"]);
});

test("a task made before `where` still answers: its lines are read on the profile", async () => {
  const older = { ...WITH, criteria: WITH.criteria.slice(0, 2) },
    { output } = await runStep(
      "read-need",
      { needText: BODY.text, today: "2026-12-31" },
      { settings: null, connector: { run: async () => ({ output: older, sample: false }) } }
    );
  assert.ok(mapReadNeed(readNeedOutputSchema.parse(output), BODY.text).criteria.every(c => c.where === "profile"));
});

test("a must-have only a call settles makes no group of keywords required", () => {
  const word = (concept: string, from: string) => ({ concept, from, fr: [concept], nl: [concept], en: [concept] }),
    search = {
      ...{ location: [], languages: [], pastCompanies: [], currentCompanies: [], schools: [], fieldsOfStudy: [] },
      ...{ years: null, notes: [] },
      keywords: [word("planner", "a tunnel works planner"), word("permit", "a work permit is required")]
    },
    line = { priority: "must-have", quote: "a work permit is required" },
    text = "a tunnel works planner, a work permit is required";
  assert.equal(searchMusts(search, [{ ...line, where: "profile" }], text).required, 2);
  assert.equal(searchMusts(search, [{ ...line, where: "call" }], text).required, 1);
});

test("C1 mapping without `what`: what is empty, quote and origin still pass through", () => {
  const m = mapReadNeed(WITHOUT, BODY.text);
  assert.deepEqual(
    m.criteria.map(c => c.what),
    ["", "", ""]
  );
  assert.deepEqual(
    m.criteria.map(c => c.quote),
    ["a site safety pass is required", "rail projects a plus", ""]
  );
  assert.deepEqual(
    m.criteria.map(c => c.origin),
    ["stated", "stated", "assumed"]
  );
});

test("C1 through the route: an answer with `what` reaches the screen; one over 240 characters is refused", async () => {
  fake.reply = () => ({ status: 200, body: envelope(WITH) });
  const r = await call(routes, NAME, BODY);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.criteria[0].what, WITH.criteria[0].what);
  assert.equal(r.body.criteria[0].quote, "a site safety pass is required");
  assert.equal(r.body.criteria[2].origin, "assumed");
  fake.reply = () => ({
    status: 200,
    body: envelope({ ...WITH, criteria: [{ ...WITH.criteria[0], what: "y".repeat(241) }] })
  });
  const bad = await call(routes, NAME, BODY);
  assert.notEqual(bad.status, 200, "an answer over the contract is refused");
});

test("what the client says of the mission itself reaches the screen, each once, in the words of its label", async () => {
  const term = (text: string, quote: string) => ({ text, kind: "other", date: null, quote });
  const conditions = [
    term("6-month assignment", "a site safety pass is required"),
    term("6-month assignment", "site safety pass"),
    { text: "Send CVs by 20 January", kind: "deadline", date: "2027-01-20", quote: "rail projects a plus" }
  ];
  fake.reply = () => ({ status: 200, body: envelope({ ...WITH, conditions }) });
  const { status, body } = await call(routes, NAME, BODY);
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(body.terms, ["6-month assignment", "Send CVs by 20 January"]);
});

test("a condition whose quote is not in the pasted text is omitted from terms", async () => {
  fake.reply = () => ({
    status: 200,
    body: envelope({
      ...WITH,
      conditions: [
        { text: "Site pass required", kind: "other", date: null, quote: "a site safety pass is required" },
        { text: "Send CVs by 20 January", kind: "deadline", date: "2027-01-20", quote: "not in this paste" }
      ]
    })
  });
  const { status, body } = await call(routes, NAME, BODY);
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(body.terms, ["Site pass required"]);
});

test("an invented quote is dropped and the criterion is assumed", () => {
  const invented = {
    ...WITH,
    criteria: [
      {
        text: "Invented skill",
        priority: "must-have" as const,
        factor: "experience" as const,
        origin: "stated" as const,
        quote: "this quote is not in the pasted text",
        what: ""
      }
    ]
  };
  const { criteria } = mapReadNeed(invented, BODY.text);
  assert.equal(criteria[0].quote, "");
  assert.equal(criteria[0].origin, "assumed");
  assert.equal(criteria[0].assess, "Assumed by the AI: not in the need text");
  assert.equal(criteria[0].type, "hard");
  assert.equal(criteria[0].weight, 3);
});

test("a quote that differs only by wrapping is kept", () => {
  const wrapped = {
    ...WITH,
    criteria: [
      {
        text: "4 years of Java",
        priority: "must-have" as const,
        factor: "experience" as const,
        origin: "stated" as const,
        quote: "Required: 4 years of Java.",
        what: ""
      }
    ]
  };
  const { criteria } = mapReadNeed(wrapped, "Required:\n4 years of Java.");
  assert.equal(criteria[0].origin, "stated");
  assert.equal(criteria[0].quote, "Required: 4 years of Java.");
});

test("a quote that differs only by case is kept", () => {
  const cased = {
    ...WITH,
    criteria: [
      {
        text: "Site safety pass",
        priority: "must-have" as const,
        factor: "certifications" as const,
        origin: "stated" as const,
        quote: "A Site Safety Pass Is Required",
        what: ""
      }
    ]
  };
  const { criteria } = mapReadNeed(cased, BODY.text);
  assert.equal(criteria[0].origin, "stated");
  assert.equal(criteria[0].quote, "A Site Safety Pass Is Required");
});

test("a sample answer is of another text: its quotes stay, as the page marks it a sample", () => {
  const [line] = WITH.criteria,
    { criteria } = mapReadNeed(
      { ...WITH, criteria: [{ ...line, origin: "stated", quote: "words of another text" }] },
      null
    );
  assert.deepEqual([criteria[0].origin, criteria[0].quote], ["stated", "words of another text"]);
});
