/* The thin strip: the numbers in one line, and under them one flow in the colours of the channels. It moves when what it counts
   changes, and only then. */
import { useEffect, useRef, useState } from "react";
import type { App } from "../../../../src/screen-types.ts";
import { Hit } from "../../_kit/react/button.tsx";
import { Html } from "../../_kit/react/kit.tsx";
import { Popup } from "../../_kit/react/popup.tsx";
import { APPSERVICE, APPWORDS } from "../words.ts";
import { type Funnel, type Stage, TONES } from "./funnel.ts";
import { Ci } from "./signs.tsx";
import "../say/index.ts";

/* LinkedIn flows in the blue of the app, as the funnels of Home and of a need do */
const COLOURS = { kl: ["var(--blue)", "var(--blue)"], kp: ["#ab88ee", "#8a5be0"], ke: ["#f3b775", "#e9953f"] } as const;
type Rows = number[][];
const TONE_NAME = { kl: APPSERVICE.networkCap, kp: "Paid message", ke: "Email" };
/** a stage as a person reads it: the names of the settings where the step is one of theirs */
const stageName = (s: Stage) =>
  ({
    added: "Added",
    /* not the need's step of that name: whom a sequence wrote to */
    contacted: "Messaged",
    replied: APPWORDS.stage(3),
    interested: "Interested",
    interview: APPWORDS.stage(4)
  })[s];

/** the word each stage is explained by */
const SAY = {
  added: "added",
  contacted: "messaged",
  replied: "replied",
  interested: "interested",
  interview: "interview"
} as const;
/** how a stage splits over the channels, and how much of it was practice */
const byChannel = (x: Funnel["stages"][number], practised: number) =>
  [...TONES.filter(k => x.by[k]).map(k => `${TONE_NAME[k]} ${x.by[k]}`), practised ? `${practised} practice` : ""]
    .filter(Boolean)
    .join(" · ");

/** the flow as three paths, one under another: each part as wide as its channel has people */
function shape(M: Rows) {
  const totals = M[0].map((_, i) => M.reduce((a, m) => a + m[i], 0)),
    n = totals.length,
    most = Math.max(1, totals[0]),
    w = 1000 / n,
    ys = totals.map((t, i) => {
      let y = (40 - (t / most) * 34) / 2;
      return M.map(m => {
        const a = y;
        y += (m[i] / most) * 34;
        return [a, y];
      });
    });
  return M.map((_, k) => {
    let up = "",
      down = "";
    for (let i = 0; i < n; i++) {
      const x1 = i * w + w * 0.6,
        x2 = (i + 1) * w,
        [a] = ys[i][k];
      up += i ? ` L${x1},${a}` : `M0,${a} L${x1},${a}`;
      if (i < n - 1) up += ` C${(x1 + x2) / 2},${a} ${(x1 + x2) / 2},${ys[i + 1][k][0]} ${x2},${ys[i + 1][k][0]}`;
      else up += ` L1000,${a}`;
    }
    for (let i = n - 1; i >= 0; i--) {
      const x0 = i * w,
        x1 = x0 + w * 0.6,
        x2 = x0 + w,
        b = ys[i][k][1];
      if (i === n - 1) down += ` L1000,${b} L${x0},${b}`;
      else down += ` C${(x1 + x2) / 2},${ys[i + 1][k][1]} ${(x1 + x2) / 2},${b} ${x1},${b} L${x0},${b}`;
    }
    return `${up}${down}Z`;
  });
}

/** the numbers move from what they were to what they are */
function useGlide(rows: Rows) {
  const [shown, setShown] = useState<Rows>(rows),
    from = useRef<Rows>(rows),
    key = JSON.stringify(rows);
  useEffect(() => {
    const start = from.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || start[0].length !== rows[0].length) {
      from.current = rows;
      return setShown(rows);
    }
    let frame = 0;
    const t0 = performance.now(),
      step = (now: number) => {
        const q = Math.min(1, (now - t0) / 460),
          z = 1 - (1 - q) ** 3,
          at = rows.map((m, i) => m.map((v, j) => start[i][j] + (v - start[i][j]) * z));
        from.current = at;
        setShown(at);
        if (q < 1) frame = requestAnimationFrame(step);
      };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // oxlint-disable-next-line react/exhaustive-deps -- `key` says when the figures changed
  }, [key]);
  return shown;
}

export function Strip({ K, funnel, onPerson }: { K: App; funnel: Funnel; onPerson: (i: number) => void }) {
  const { stages } = funnel,
    rows = TONES.map(k => stages.map(x => x.by[k])),
    shown = useGlide(rows),
    paths = shape(shown),
    [open, setOpen] = useState<{ i: number; by: HTMLElement } | null>(null),
    who = open ? stages[open.i] : null;
  return (
    <div className="sq-strip" style={{ "--n": stages.length }} data-sq-strip="">
      <svg className="sq-flow" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          {TONES.map(k => (
            <linearGradient key={k} id={`sqg-${k}`} x1="0" x2="1">
              <stop stopColor={COLOURS[k][0]} stopOpacity={k === "kl" ? 0.68 : 1} />
              <stop offset="1" stopColor={COLOURS[k][1]} />
            </linearGradient>
          ))}
        </defs>
        {TONES.map((k, i) => (
          <path key={k} d={paths[i]} fill={`url(#sqg-${k})`} />
        ))}
      </svg>
      {stages.map((x, i) => {
        const before = i ? stages[i - 1].n : 0,
          n = Math.round(shown.reduce((a, m) => a + (m[i] ?? 0), 0));
        return (
          <Hit
            key={x.name}
            label={`${stageName(x.name)}, ${x.n}`}
            className="sq-stage"
            isDisabled={!x.who.length || x.name === "interested"}
            data-sq-stage={x.name}
            data-say={`sequences:${SAY[x.name]}`}
            data-say-title={stageName(x.name)}
            data-say-line={byChannel(x, x.name === "contacted" ? funnel.practised : 0)}
            onClick={e => setOpen({ i, by: e.currentTarget })}
          >
            <span className="sq-stin">
              <small>{stageName(x.name)}</small>
              <span>
                <b className="num">{n}</b>
                {i && before ? <em>{Math.round((x.n / before) * 100)}%</em> : null}
              </span>
            </span>
          </Hit>
        );
      })}
      {who && open ? (
        <Popup by={open.by} label={`${stageName(who.name)}, ${who.n}`} className="sq-who" onClose={() => setOpen(null)}>
          <h3>
            {stageName(who.name)}
            <span>{who.who.length}</span>
          </h3>
          <div>
            {who.who.map(({ s, p }) => (
              <Hit
                key={`${s.id}:${p.id ?? p.short}`}
                label={p.short}
                className="sq-mi"
                onClick={() => {
                  setOpen(null);
                  onPerson(K.idx(p));
                }}
              >
                <Html html={K.av(p, 24)} />
                <span>
                  {p.short}
                  <small>{s.name}</small>
                </span>
                <Ci ch={s.steps[0]?.ch ?? "msg"} small />
              </Hit>
            ))}
          </div>
        </Popup>
      ) : null}
    </div>
  );
}
