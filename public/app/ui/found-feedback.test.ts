/* What the people search is told of the people it found (found-feedback.ts). A verdict replaces the one before with all it said, so one given
   later on the need keeps what mattered in the calibration, once that was told. Invented people only.
   Run: node --test public/app/ui/found-feedback.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const asked: { url: string; body: unknown }[] = [];
let answer: () => Response = () => Response.json({ ok: true });
for (const [name, value] of Object.entries({
  window: { addEventListener() {}, APP: { service: { searchFeedback: true } } },
  document: { addEventListener() {}, body: { dataset: {} } },
  location: { search: "?nostore=1" },
  fetch: async (url: string, init: { body: string }) => {
    asked.push({ url, body: JSON.parse(init.body) });
    return answer();
  }
}))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const words = await import("./words.ts"),
  store = await import("./store.ts"),
  { said, tell } = await import("./found-feedback.ts");
store.start();
/* the page keeps nothing in this test, and asks all the same */
Object.assign(store.AppStore, { off: false });
beforeEach(() => {
  words.start();
  words.APPSERVICE.searchFeedback = true;
  asked.length = 0;
  answer = () => Response.json({ ok: true });
});

const review = (id: string, verdict: string, ...reasons: string[]) => ({
  ...{ id, label: "Candidate 1", verdict, reasons },
  note: "Their own words, which stay here"
});
const person = (id: string) => Object.assign(Object.create(null), { id });

test("a verdict on the need says what mattered in the calibration, when that was told and says the same", () => {
  const need = { reviews: [review("pdl-a", "yes", "Insurance"), review("pdl-b", "no", "Dutch")], reviewApplied: 1 };
  assert.deepEqual(said(need, person("pdl-a"), true), { id: "a", fits: true, about: ["Insurance"] });
  assert.deepEqual(said(need, person("pdl-a"), false), { id: "a", fits: false }, "the need says otherwise now");
  assert.deepEqual(said(need, person("pdl-a"), null), { id: "a", fits: null }, "taken back");
  assert.deepEqual(said(need, person("pdl-b"), false), { id: "b", fits: false }, "an answer not told yet stays here");
  assert.deepEqual(said(null, person("c"), true), { id: "c", fits: true });
});

test("everybody is told in one request, a hundred at most; one that did not arrive is said", async () => {
  const many = Array.from({ length: 101 }, (_, i) => ({ id: `p${i}`, fits: true }));
  assert.equal(await tell(many), true);
  assert.deepEqual(
    asked.map(a => a.body),
    [{ people: many.slice(0, 100) }, { people: many.slice(100) }]
  );
  answer = () => Response.json({ ok: false });
  assert.equal(await tell(many.slice(0, 1)), false);
  answer = () => new Response("", { status: 503 });
  assert.equal(await tell(many.slice(0, 1)), false);
  answer = () => {
    throw new TypeError("the server is away");
  };
  assert.equal(await tell(many.slice(0, 1)), false);
});

test("a people search that does not want to know is not asked", async () => {
  words.APPSERVICE.searchFeedback = false;
  assert.equal(await tell([{ id: "a", fits: true }]), true);
  words.APPSERVICE.searchFeedback = true;
  assert.equal(await tell([]), true);
  assert.equal(asked.length, 0);
});
