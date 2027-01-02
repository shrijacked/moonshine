import assert from "node:assert/strict";
import { test } from "node:test";
import { scaleOf } from "./phone-size.ts";

test("a phone draws the page larger, but never lays it out under 348 px; a tablet and a laptop as it is", () => {
  assert.deepEqual([390, 430].map(scaleOf), [1.12, 1.12]);
  assert.equal(Math.round(360 / scaleOf(360)), 348);
  assert.deepEqual([320, 744, 900].map(scaleOf), [1, 1, 1]);
});
