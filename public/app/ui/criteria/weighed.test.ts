/* The word over the weights: when they were calibrated, nothing for weights set by hand; and what is said as a calibration closes. Run: node --test public/app/ui/criteria/weighed.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage } from "../tests/open-page.ts";

await openPage({}, "?nostore=1");
const { APP: K } = await import("../../_kit/app.ts"),
  { shared } = await import("../shared.ts"),
  { calibratedOn, closedSaid } = await import("./state.ts");

const X = shared.O01?.(K);
if (!X?.open) throw new Error("the sample has no open need");

test("a team's weights say their day and whose they are; weights set by hand say nothing", () => {
  const was = calibratedOn(X);
  assert.match(was?.word ?? "", /^Calibrated \d{1,2} [A-Z][a-z]+$/);
  assert.match(was?.tip ?? "", /Weights of/);
  X.model.S.from = "hand";
  assert.equal(calibratedOn(X), null);
});

test("a calibration that was used and moved nothing does not say that new weights came", () => {
  assert.match(closedSaid({ used: true, moved: true }), /^New weights applied/);
  assert.match(closedSaid({ used: true, moved: false }), /keep the weights as they were/);
  assert.match(closedSaid({ used: false, moved: false }), /did not change/);
});
