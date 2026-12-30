/* Beside the decisions of a calibration, where the people search scores: the next people like these. next.ts holds what the button does. */
import { Button } from "@astryxdesign/core/Button";
import type { App, Needs } from "../../../../src/screen-types.ts";
import { Title } from "../../_kit/react/page.tsx";
import type { Calibration } from "../calib/calib.ts";
import { APPSERVICE } from "../words.ts";
import { MORE, findMore, huntOf, huntSaid, searchOf } from "./next.ts";

export function NextPeople({ K, X, of: { one } }: { K: App; X: Needs; of: Calibration }) {
  const n = X.open;
  if (!n) return null;
  const tells = one.fresh().some(r => r.verdict !== "unsure"),
    last = huntOf(n),
    /* what the last press brought is no news once its people are judged */
    hunt = last && (last.busy || last.err || !tells) ? last : undefined,
    came = !!hunt?.found && !hunt.busy && one.left() > 0,
    review = one.left() ? (
      <Button
        variant={came ? "primary" : "secondary"}
        label={came ? "Review them" : "Continue reviewing"}
        data-review="resume"
        onClick={() => one.show(false)}
      />
    ) : null;
  return (
    <section data-cal-next="">
      <Title>Next people</Title>
      {hunt ? <p role="status">{huntSaid(hunt)}</p> : null}
      {came ? review : null}
      {searchOf(X, n) ? (
        <>
          {tells ? <p>Your Yes and No, and what mattered, go to {APPSERVICE.search}. Your notes stay here.</p> : null}
          <Button
            variant={came ? "secondary" : "primary"}
            label={`Find ${MORE} more${one.seen().length ? " like these" : ""}`}
            isLoading={hunt?.busy}
            data-cal-more=""
            onClick={() => findMore(K, X, n)}
          />
          <small>Up to {MORE} credits</small>
        </>
      ) : (
        <p>Run a search for this need to find more people.</p>
      )}
      {came ? null : review}
    </section>
  );
}
