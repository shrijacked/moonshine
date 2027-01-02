/* The career on one line of years: a job is as long as it lasted, the present one in the full blue. */
import { Hit } from "../../../_kit/react/button.tsx";
import type { Job } from "../parts.tsx";

export function Years({ jobs, onPick }: { jobs: Job[]; onPick?: () => void }) {
  const dated = jobs.flatMap(j => (j.from && j.to ? [{ ...j, from: j.from, to: j.to }] : []));
  if (!dated.length) return null;
  const year = new Date().getFullYear(),
    first = Math.min(...dated.map(j => j.from)),
    last = Math.max(year + 1, ...dated.map(j => j.to)),
    /* a job of this year runs to "Now", the end of the line */
    end = (to: number) => (to >= year ? last : to),
    span = last - first || 1,
    newest = Math.max(...dated.map(j => j.from));
  return (
    <>
      <div className="pg-y">
        {[...dated].reverse().map((j, i) => (
          <Hit
            // oxlint-disable-next-line react/no-array-index-key -- a job has no id and the list keeps its order
            key={i}
            className={j.from === newest ? "now" : i % 2 ? "odd" : ""}
            style={{
              left: `${((j.from - first) / span) * 100}%`,
              width: `max(8px, calc(${(Math.max(0.4, end(j.to) - j.from) / span) * 100}% - 3px))`
            }}
            data-tip={[j.title, j.company || j.at, `${j.from} to ${j.to}`].filter(Boolean).join(", ")}
            label={[j.title, j.company || j.at].filter(Boolean).join(", ")}
            onClick={onPick}
          >
            <i aria-hidden="true" />
          </Hit>
        ))}
      </div>
      <div className="pg-yl">
        <span>{first}</span>
        <span>Now</span>
      </div>
    </>
  );
}
