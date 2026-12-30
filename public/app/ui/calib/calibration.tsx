/* The calibration on a screen: one person at a time or two. calib.ts holds its state. */
import type { ReactNode } from "react";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import type { Calibration as Held } from "./calib.ts";
import { Pairs } from "./pair.tsx";
import { One } from "./review.tsx";
import "./calib.css";

/** @param next where the people search scores, what the decisions are for: they guide the next people, and there are no weights to learn */
export function Calibration({ K, of, next }: { K: App; of: Held; next?: ReactNode }) {
  const two = of.two();
  if (!of.one.total())
    return (
      <EmptyState
        data-cd-empty=""
        icon={<Icon name="users" size={22} />}
        title="No profiles to review"
        description={
          next
            ? "The people a search finds for this need are reviewed here, until you select or skip them."
            : "Run a search for this need or set the weights by hand."
        }
        actions={next}
      />
    );
  return two ? <Pairs K={K} of={of} two={two} /> : <One K={K} of={of} next={next} />;
}
