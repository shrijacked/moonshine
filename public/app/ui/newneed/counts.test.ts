/* How many people the search of a new need finds: the CRM is counted in the app's copy of it, and a count nobody gave is none, never 0.
   Invented data only. Run: node --test public/app/ui/newneed/counts.test.ts */
import assert from "node:assert/strict";
import { mock, test } from "node:test";

const plain = { addEventListener() {}, body: { dataset: {} } };
for (const [name, value] of Object.entries({ window: plain, document: plain, location: { search: "?nostore=1" } }))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
const { N, countCrm, countPeople, peopleSaid } = await import("./counts.ts");

test("the CRM is counted in the app's copy of it, by the words of the search", async t => {
  const asked: [string, string][] = [];
  const answer = { available: true, total: 4, people: [] };
  const fetched = mock.method(globalThis, "fetch", async (url: string, init: { body: string }) => {
    asked.push([url, init.body]);
    return Response.json(answer);
  });
  t.after(() => fetched.mock.restore());
  assert.equal(await countCrm("business analyst"), 4);
  assert.deepEqual(asked, [
    ["/api/v3/copy/people", JSON.stringify({ kind: "candidate", q: "business analyst", limit: 0 })]
  ]);
});

test("a count nobody gave is not known, and never 0", async t => {
  assert.equal(N.crm, null, "nothing was counted yet, as after a reload");
  assert.equal(await countCrm(""), null, "a search with no words");
  let answer: object = { available: false, empty: true };
  const fetched = mock.method(globalThis, "fetch", async () => Response.json(answer));
  t.after(() => fetched.mock.restore());
  assert.equal(await countCrm("analyst"), null, "nothing copied yet");
  answer = { available: true, total: 0, people: [] };
  assert.equal(await countCrm("analyst"), 0, "nobody has these words");
});

test("years alone are not asked: the people search needs a list of words, and the person is told what to add", async t => {
  const fetched = mock.method(globalThis, "fetch", async () => Response.json({ total: 7 }));
  t.after(() => fetched.mock.restore());
  const got = await countPeople({ years: { inc: [], range: { min: 2, max: 5 } } }, "");
  assert.equal(fetched.mock.callCount(), 0, "nothing is sent");
  assert.deepEqual(got, { n: null, why: "Add a title, a place or a skill to count" });
});

test("the count beside a search is said once somebody counted, one person as one", () => {
  const was = { ...N };
  assert.equal(N.people, null, "nobody counted yet");
  assert.equal(peopleSaid(), "");
  for (const [people, busy, said] of [
    [0, false, "0 people"],
    [1, false, "1 person"],
    [12, false, "12 people"],
    [12, true, ""]
  ] as const) {
    Object.assign(N, { people, busy });
    assert.equal(peopleSaid(), said);
  }
  Object.assign(N, was);
});
