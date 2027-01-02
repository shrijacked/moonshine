/* What each step of one sequence brings: the strip for it alone, then step by step, and what the job recorded. */
import { useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { addressOf } from "../person/address.ts";
import { SEQ } from "../screen-sequences.ts";
import { CountsLost } from "./counts-lost.tsx";
import { readsOf, stampOf, useFigures } from "./figures.ts";
import { funnelOf, gone, toneOf } from "./funnel.ts";
import { Pill } from "./parts.tsx";
import { recordSaid, recordsLine } from "./said.ts";
import { Ci } from "./signs.tsx";
import { Strip } from "./strip.tsx";
import type { Seq } from "./types.ts";
import "../say/index.ts";
import { whySaid } from "./queue-words.ts";

export function Results({ K, s }: { K: App; s: Seq }) {
  const [open, setOpen] = useState(false),
    figures = useFigures(0, stampOf()),
    counts = s.steps.map((_, i) => {
      const x = figures?.get(s.id)?.[i];
      return { ...gone(x), replied: x?.replied ?? 0 };
    }),
    rate = (i: number) => (counts[i].n ? Math.round((counts[i].replied / counts[i].n) * 100) : 0),
    best = counts
      .map((c, i) => ({ c, i }))
      .filter(x => x.c.n > 1 && x.c.replied)
      .sort((a, b) => rate(b.i) - rate(a.i))[0]?.i,
    people = SEQ.people(K, s),
    records = SEQ.records(K, s),
    values = SEQ.valuesFor(K, s, people[0]);
  if (!s.people)
    return (
      <div className="sq-none">
        <b>No result yet</b>
        <span>Each step is recorded here per person once people are added.</span>
      </div>
    );
  return (
    <div className="sq-res">
      <CountsLost />
      <Strip
        K={K}
        funnel={funnelOf(readsOf(K), [s], figures, 0)}
        onPerson={i => K.P[i] && K.go("o01-person", addressOf(K.P[i]))}
      />
      <h3 data-say="sequences:bystep">Step by step</h3>
      <div className="sq-tbl">
        <table>
          <thead>
            <tr>
              <th data-say="sequences:stepcol">Step</th>
              <th data-say="sequences:sent">Sent</th>
              <th data-say="sequences:stepreplied">Replied</th>
              <th data-say="sequences:steprate">Reply rate</th>
              <th data-say="sequences:wait">Wait here</th>
            </tr>
          </thead>
          <tbody>
            {s.steps.map((x, i) => {
              const c = counts[i],
                waiting = people.filter(p => {
                  const r = SEQ.runOf(K, s, p);
                  return !r?.stopped && Object.keys(r?.steps ?? {}).length === i;
                });
              return (
                // oxlint-disable-next-line react/no-array-index-key -- a step is known by its place
                <tr key={i} className={toneOf(x.ch)}>
                  <td>
                    <Hit label={`Open step ${i + 1}`} className="sq-rsn" onClick={() => SEQ.selectStep(K, i)}>
                      <Ci ch={x.ch} />
                      <span>
                        <b>{SEQ.CH[x.ch].l}</b>
                        <small>{SEQ.fill(SEQ.gist(x.b), values)}</small>
                      </span>
                    </Hit>
                  </td>
                  <td className="num" data-say="sequences:sent">
                    {c.practice
                      ? `${c.n} practice`
                      : c.n || <span className="sq-q">{figures ? "Not yet" : "Not read"}</span>}
                  </td>
                  <td className="num" data-say="sequences:stepreplied">
                    {c.n ? c.replied : ""}
                  </td>
                  <td data-say="sequences:steprate">
                    {c.n ? (
                      <span className="sq-rsb">
                        <i>
                          <u style={{ width: `${rate(i)}%` }} />
                        </i>
                        <b className="num">{rate(i)}%</b>
                        {i === best ? <em data-say="sequences:best">Best step</em> : null}
                      </span>
                    ) : null}
                  </td>
                  <td data-say="sequences:wait">
                    <span className="sq-avs">
                      {waiting.slice(0, 5).map(p => (
                        <Html key={p.id ?? p.short} html={K.av(p, 20)} />
                      ))}
                      {waiting.length > 5 ? <em>+{waiting.length - 5}</em> : null}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {records.length ? (
        /* what each step brings is said above; who got what, and when, opens on a press */
        <section className={`sq-records ${open ? "on" : ""}`} data-sq-records="">
          <span data-say="sequences:records">
            <Hit label="Records" className="sq-recb" aria-expanded={open} onClick={() => setOpen(!open)}>
              <Icon name="chevron-right" size={13} />
              Records <small>{recordsLine(records.map(y => y.r))}</small>
            </Hit>
          </span>
          <div className="sq-fold" inert={!open}>
            <div>
              <div className="sq-tbl">
                <table>
                  <thead>
                    <tr>
                      <th data-say="sequences:rperson">Person</th>
                      <th data-say="sequences:stepcol">Step</th>
                      <th data-say="sequences:rstatus">Status</th>
                      <th data-say="sequences:rwhen">When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map(({ p, i, r }) => (
                      <tr key={`${p.id} ${i}`} data-sq-rr={String(K.idx(p))}>
                        <td data-say="sequences:rperson">{p.short}</td>
                        <td data-say="sequences:stepcol">
                          {i + 1}, {SEQ.CH[r.ch || s.steps[i].ch].s}
                        </td>
                        <td data-say="sequences:rstatus" data-say-line={whySaid(recordSaid(r).st)}>
                          <Pill of={recordSaid(r)} />
                        </td>
                        <td className="num" data-say="sequences:rwhen">
                          {r.on ? new Date(r.on).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}{" "}
                          {r.at || ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
