/* What stands on a screen while it reads something: the grey shape of what comes, never words. The label is for a screen reader.
   Every grey shape of the app is drawn from the two parts here, so all have one look: still, pale bars and one light that crosses
   the whole page (waiting.css). A wait too short to notice draws nothing. shape.ts remembers how many lines came the last time. */
import { useState } from "react";
import { shapeOf } from "./shape.ts";

/** how long the light takes to cross the page, as in waiting.css */
const BEAT = 1500;
/** Where the light stands by the clock of the page: two shapes on one page share one light, and a shape that takes the place of
    another goes on where that one was */
export const useLight = () => useState(() => ({ "--wt-at": `-${Math.round(performance.now() % BEAT)}ms` }))[0];

/** the bars have a few widths, so that they read as words */
const WIDE = [62, 44, 78, 52, 70, 38, 58];

/** a grey bar in the place of words, as high as a line of the text where it stands; `i` picks its width */
export const Bar = ({ i = 0, width }: { i?: number; width?: number | string }) => (
  <i className="wt-bar" style={{ width: width ?? `${WIDE[i % WIDE.length]}%` }} />
);
/** the grey place of a face (round), of a logo, or of a button as `wide` as its place */
export const Spot = ({ round, wide, size = 28 }: { round?: boolean; wide?: boolean; size?: number }) => (
  <i className={`wt-spot ${round ? "round" : ""}`} style={{ width: wide ? "100%" : size, height: size }} />
);

/** in the place of a list, a form or a block of text */
export const Waiting = ({
  label,
  lines = 3,
  height = 36,
  of,
  className = "wt-lines",
  ...hook
}: {
  label: string;
  lines?: number;
  /** how high one line is */
  height?: number;
  /** what each line starts with: a face or a logo, then a name over its small line */
  of?: "person" | "company";
  /** the class of the list that comes, when its lines stand side by side or apart in a way of their own */
  className?: string;
  [hook: `data-${string}`]: string;
}) => (
  <div className={className} role="status" aria-label={label} style={useLight()} {...hook}>
    {Array.from({ length: lines }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: grey lines, all the same
      <div key={i} className="wt-line" aria-hidden="true" style={{ height }}>
        {of ? <Spot round={of === "person"} size={Math.min(32, height - 8)} /> : null}
        <span>
          <Bar i={i} />
          {of ? <Bar i={i * 3 + 1} /> : null}
        </span>
      </div>
    ))}
  </div>
);

/** in the place of a few words or a number, inside a line. It is an image with a name: ten on a page are not read out one by one */
export const WaitingWord = ({ label, width = 120 }: { label: string; width?: number }) => (
  <span className="wt-word" role="img" aria-label={label} style={{ width, ...useLight() }}>
    <Bar width="100%" />
  </span>
);

/** in the place of how many lines a list has: as wide as the number was the last time, so that nothing beside it moves */
export const WaitingCount = ({ of }: { of: string }) => (
  <WaitingWord label="Counting" width={8 * (shapeOf(of)?.all ?? 10).toLocaleString("en-GB").length} />
);
