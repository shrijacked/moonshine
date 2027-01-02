/* The six steps of a need's people in one strip: how many reached each, the share of the step before, the ribbon that narrows with
   them and the faces of those who stand at that step now. A press shows the people of the step and further in the table. */
import { useLayoutEffect, useRef, useState } from "react";
import type { App, Need, Person } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Count, Html, Icon } from "../../_kit/react/kit.tsx";
import "../say/index.ts";
import { O01NEEDPAGE as P } from "../screen-need.ts";
import { usePhone } from "../table/table.tsx";
import { APPSERVICE } from "../words.ts";

/** the outline of the ribbon over `w` pixels: a flat run for each step and a soft slope between two */
/** `of`: the number the full height stands for, the first count when not given */
function ribbon(counts: number[], w: number, H: number, of = counts[0]) {
  const top = of || 1,
    hs = counts.map(v => (v ? Math.max(5, Math.sqrt(v / top) * H) : 1.5)),
    cw = w / counts.length,
    r = (x: number) => Math.round(x * 10) / 10;
  let a = `M0 ${r((H - hs[0]) / 2)}`,
    b = "";
  hs.forEach((v, i) => {
    const x = (i + 1) * cw,
      k = Math.min(30, cw * 0.24),
      y = (H - v) / 2;
    if (i < counts.length - 1) {
      const y2 = (H - hs[i + 1]) / 2;
      a += `H${r(x - k)}C${r(x)} ${r(y)} ${r(x)} ${r(y2)} ${r(x + k)} ${r(y2)}`;
      b = `H${r(x + k)}C${r(x)} ${r(H - y2)} ${r(x)} ${r(H - y)} ${r(x - k)} ${r(H - y)}${b}`;
    } else a += `H${w}V${r(H - y)}`;
  });
  return `${a}${b}H0Z`;
}

/** what the ribbon is made of: the people the search brought and the ones the CRM knows; and the button that folds the funnel */
function Key({ saved, cl, cb, folded }: { saved: boolean; cl: number[]; cb: number[]; folded: boolean }) {
  return (
    <div className="nd-leg">
      {folded || saved ? null : (
        <>
          <span>
            <i className="s" />
            {APPSERVICE.searchHead} <b className="num">{cl[0] ?? 0}</b>
          </span>
          <span>
            <i className="c" />
            CRM <b className="num">{cb[0] ?? 0}</b>
          </span>
        </>
      )}
      <Hit
        label={folded ? "Open the funnel" : "Fold the funnel"}
        className="nd-foldb"
        aria-pressed={folded}
        data-tip={`${folded ? "Open" : "Fold"} the funnel  F`}
        data-s-fold=""
        onClick={() => P.fold()}
      >
        <Icon name={folded ? "chevron-down" : "chevron-up"} size={12} />
      </Hit>
    </div>
  );
}

function Band({ counts, crm }: { counts: number[]; crm: number[] }) {
  const box = useRef<HTMLDivElement>(null),
    [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setW(el.clientWidth));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={box} className="nd-band" aria-hidden="true">
      {w ? (
        <svg width={w} height="38">
          <title>Ribbon of the steps</title>
          <defs>
            <linearGradient id="nd-blue">
              <stop stopColor="var(--blue)" stopOpacity="0.68" />
              <stop offset="1" stopColor="var(--blue)" />
            </linearGradient>
          </defs>
          <path d={ribbon(counts, w, 38)} fill="url(#nd-blue)" />
          {crm[0] ? <path className="nd-crm" d={ribbon(crm, w, 38, counts[0])} /> : null}
        </svg>
      ) : null}
    </div>
  );
}

export function Funnel({ K, n }: { K: App; n: Need }) {
  const { c, cl, cb, saved, found, by } = P.figures(n),
    folded = P.isFolded(),
    phone = usePhone(),
    { step } = P.Q,
    ranked = P.ranked(),
    here = (i: number): Person[] => ranked.filter(p => !P.skipped(p) && P.stepOf(p) === i),
    share = (i: number) => (i && c[i - 1] && c[i] ? `${Math.round((100 * c[i]) / c[i - 1])}%` : "");
  return (
    <>
      <Key saved={saved} cl={cl} cb={cb} folded={folded} />
      <section className={`nd-fun ${folded ? "fold" : ""}`} aria-label="Funnel" data-s-funnel="">
        {folded ? null : <Band counts={c} crm={saved ? [] : cb} />}
        {P.STEPS.map((l, i) => {
          const faces = here(i),
            /* a third of a phone holds five faces, or four and the number of the others */
            most = phone && faces.length > 5 ? 4 : 5;
          return (
            <Hit
              label={[l, c[i], share(i)].filter(x => x !== "").join(" ")}
              key={l}
              className={`nd-st6 ${step === i ? "on" : ""}`}
              aria-pressed={step === i}
              data-s-step={i}
              data-s-sourced={!i && found ? found : undefined}
              data-say={`need:s${i}`}
              data-say-title={l}
              data-say-line={[
                `${c[i]} reached it`,
                !i && found ? `found by ${by} ${by === 1 ? "search" : "searches"}` : "",
                share(i)
              ]
                .filter(Boolean)
                .join(" · ")}
              onClick={() => P.pickStep(i)}
            >
              {/* a button lays its own spans out: the three lines of a step are placed by this one */}
              <span className="nd-cell">
                <span className="l">{l}</span>
                <span className="v">
                  <Count n={c[i]} run={0} />
                  <small>{share(i)}</small>
                </span>
                <span className="nd-faces" hidden={folded}>
                  {faces.slice(0, most).map(p => (
                    <Html key={K.idx(p)} html={K.av(p, 18)} />
                  ))}
                  {faces.length > most ? <b>+{faces.length - most}</b> : null}
                </span>
              </span>
            </Hit>
          );
        })}
      </section>
    </>
  );
}
