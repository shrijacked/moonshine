/* "No client" on New need: the place of a request goes with the request, and the place the text says stays. Invented data only.
   Run: node --test public/app/ui/newneed/pool.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { openPage } from "../tests/open-page.ts";

await openPage({});
const { pickPool } = await import("./copy.ts"),
  { restart, S } = await import("./state.ts");

beforeEach(() => restart());

test("a need with no client keeps the place read from its text", () => {
  Object.assign(S, {
    jd: "Head nurse in Lyon.",
    typed: true,
    place: "Lyon",
    fromText: { place: true },
    client: "Harbour Works"
  });
  pickPool();
  assert.deepEqual([S.pool, S.client, S.place], [true, null, "Lyon"]);
});

test("the place of a request of the CRM leaves with it", () => {
  Object.assign(S, { place: "Nantes", carry: { t: "Quay planner", c: "Harbour Works" }, client: "Harbour Works" });
  pickPool();
  assert.deepEqual([S.place, S.carry], [null, null]);
});
