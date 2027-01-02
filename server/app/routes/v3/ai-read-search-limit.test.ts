// node --test ai-read-search-limit.test.ts : POST /api/v3/ai/read-search at its real time limit, against the FAKE step runner of
// _ai-fake-runner.ts (no AI call, no live service; everything is invented). The three tests wait at the same time, each under a
// sentence of its own, so the file takes one limit of 15 seconds and not three. The route's other tests: ai-read-search.test.ts.
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFake, call, envelope } from "./_ai-fake-runner.ts";
import type { Fake, Reply } from "./_ai-fake-runner.ts";
import { routes, TIMEOUT_MS, SECOND_CALL_MIN_MS } from "./ai-read-search.ts";

const TITLES = {
  field: "titles",
  include: [{ value: "Contract Manager", words: "Contract manager", origin: "said", sure: true, intended_field: null }],
  exclude: [],
  range: null
};
const years = (range: { min: number; max: null; words: string; origin: string } | null) => ({
  field: "years",
  include: [],
  exclude: [],
  range
});
const OUT = {
  criteria: [TITLES, years({ min: 5, max: null, words: "at least 5 years", origin: "said" })],
  set_aside: []
};
/** An answer that lost its years: the route asks again when there is time. */
const EMPTY_YEARS = { criteria: [TITLES, years(null)], set_aside: [] };
const ok = (out: object, delayMs = 0): Reply => ({ status: 200, body: envelope(out), delayMs });
const LOST_YEARS = [{ field: "years", value: null, why: "criterion is empty" }];

let fake: Fake;
const replies = new Map<string, Reply[]>();
const seenOf = (sentence: string) => fake.seen.filter(s => s.input.sentence === sentence).length;
before(async () => {
  fake = await startFake();
  /* the n-th call with a sentence gets its n-th reply, the last one for any later call */
  fake.reply = ({ input }) => {
    const sentence = String(input.sentence);
    const mine = replies.get(sentence) ?? [];
    return mine[Math.min(seenOf(sentence), mine.length) - 1];
  };
});
after(async () => {
  await fake.close();
});

/** Asks for one sentence, made this test's own by its tag; how long the answer took and how often the step was called. */
async function ask(tag: string, ...answers: Reply[]) {
  const sentence = `Contract manager with at least 5 years, ${tag}`;
  replies.set(sentence, answers);
  const t0 = Date.now();
  const r = await call(routes, "read-search", { sentence });
  return { r, ms: Date.now() - t0, seen: seenOf(sentence) };
}

describe("read-search at its real time limit", { concurrency: true, timeout: 30000 }, () => {
  test("S2 the time limit is one constant of 15 seconds; a late task gives available false naming it", async () => {
    assert.equal(TIMEOUT_MS, 15000);
    const { r, ms } = await ask("late", ok(OUT, 16500));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.available, false);
    assert.match(r.body.reason, /15 seconds/);
    assert.ok(ms >= 14500 && ms < 16500, `answered after ${ms} ms`);
  });

  test("R-again (d2) the second call never answers: the first answer goes out inside the limit, calls 2, ms the total", async () => {
    const { r, ms } = await ask("no second answer", ok(EMPTY_YEARS, 1000), ok(OUT, 20000));
    assert.equal(r.body.available, true, JSON.stringify(r.body));
    assert.equal(r.body.calls, 2);
    assert.deepEqual(r.body.dropped, LOST_YEARS);
    assert.ok(ms >= 14500 && ms < 15800, `answered after ${ms} ms`);
    assert.ok(r.body.ms >= 14500 && r.body.ms < 15800, `ms ${r.body.ms}`);
  });

  test("R-again (f) the first call took longer than the limit minus 4 seconds: no second call", async () => {
    const { r, seen } = await ask("slow first answer", ok(EMPTY_YEARS, 11500), ok(OUT));
    assert.equal(seen, 1);
    assert.equal(r.body.calls, 1);
    assert.deepEqual(r.body.dropped, LOST_YEARS);
    assert.equal(SECOND_CALL_MIN_MS, 4000);
  });
});
