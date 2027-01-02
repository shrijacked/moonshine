/* The sending hours: a line a day with a bar for each stretch. While they are edited the ends of a bar drag in quarter hours, a
   drag on empty ground makes a bar, a press on a bar shows a cross, a day has a switch and a menu, and the arrows move an end
   from the keyboard. At rest it is a picture. */
import { Switch } from "@astryxdesign/core/Switch";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clockText, hoursAWeek, hoursText, type SendWindow, type Span } from "../../../../../src/contracts/sending.ts";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Icon } from "../../../_kit/react/kit.tsx";
import { Menu } from "../../../_kit/react/popup.tsx";
import { type Drag, dragged, setDay, spanText, toWeekdays } from "./model.ts";
import "../../say/index.ts";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/* what a bar needs to hold "08:00 to 12:00" between its two ends */
const LONG_PX = 100;

export function Days({
  week,
  own,
  said,
  onChange
}: {
  week: Span[][];
  /** the window drawn, for the hours of each day */
  own: SendWindow;
  said: string;
  /** absent: at rest */
  onChange?: (week: Span[][]) => void;
}) {
  const drag = useRef<{ day: number; base: Span[][]; what: Drag } | null>(null),
    kept = useRef<Span[][]>([]),
    [picked, setPicked] = useState(""),
    [menu, setMenu] = useState<{ day: number; by: HTMLElement } | null>(null),
    scale = useRef<HTMLSpanElement>(null),
    [wide, setWide] = useState(0);
  /* the width of a day's line, which says how the times on its bars are written */
  useLayoutEffect(() => {
    const el = scale.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setWide(el.offsetWidth));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  /* 06 to 22, more only when a stretch needs it */
  const lo = Math.min(360, ...week.flat().map(x => Math.floor(x[0] / 60) * 60)),
    hi = Math.max(1320, ...week.flat().map(x => Math.ceil(x[1] / 60) * 60)),
    at = (m: number) => `${((m - lo) / (hi - lo)) * 100}%`,
    marks = Array.from({ length: (hi - lo) / 60 + 1 }, (_, i) => lo / 60 + i).filter(h => h % 2 === 0);
  /* one way for all the bars of the week: the short one as soon as one of them is too narrow for the long one */
  const short = week.flat().some(([a, b]) => ((b - a) / (hi - lo)) * wide < LONG_PX);
  const minuteAt = (e: PointerEvent, el: Element) => {
    const box = el.getBoundingClientRect();
    return lo + Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * (hi - lo);
  };
  const down = (day: number) => (e: PointerEvent<HTMLDivElement>) => {
    if (!onChange || e.button !== 0 || !(e.target instanceof Element)) return;
    const bar = e.target.closest("[data-span]"),
      end = e.target.closest("[data-end]")?.getAttribute("data-end");
    if (bar && !end) return;
    e.preventDefault();
    setPicked("");
    const span = week[day][Number(bar?.getAttribute("data-span"))];
    const what: Drag =
      span && (end === "from" || end === "to")
        ? { kind: end, span }
        : { kind: "new", at: minuteAt(e, e.currentTarget) };
    drag.current = { day, base: week, what };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) onChange?.(setDay(d.base, d.day, dragged(d.base[d.day], d.what, minuteAt(e, e.currentTarget))));
  };
  const up = () => {
    drag.current = null;
  };
  const nudge = (day: number, span: Span, kind: "from" | "to") => (e: KeyboardEvent) => {
    const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!by || !onChange) return;
    e.preventDefault();
    const m = (kind === "from" ? span[0] : span[1]) + by * (e.shiftKey ? 60 : 15);
    onChange(setDay(week, day, dragged(week[day], { kind, span }, m)));
  };
  const toggle = (day: number, on: boolean) => {
    if (!on) {
      kept.current[day] = week[day];
      return onChange?.(setDay(week, day, []));
    }
    onChange?.(setDay(week, day, kept.current[day]?.length ? kept.current[day] : [[540, 1020]]));
  };
  return (
    // both roles take a name
    <div
      className={`sqr-days ${onChange ? "edit" : ""}`}
      role={onChange ? "group" : "img"}
      aria-label={onChange ? "Sending hours" : `${said}. ${hoursText(hoursAWeek(own))} a week`}
      data-sq-week=""
    >
      <div className="sqr-day-line sqr-scale" aria-hidden="true">
        {onChange ? <span /> : null}
        <span />
        <span ref={scale} data-say="sequences:hours">
          {marks.map(h => (
            <i key={h} style={{ left: at(h * 60) }}>
              {String(h).padStart(2, "0")}
            </i>
          ))}
        </span>
        <span />
      </div>
      {DAYS.map((name, day) => {
        const spans = week[day],
          hours = own.week[day].reduce((sum, [a, b]) => sum + Math.round((b - a) / 15) / 4, 0),
          times = (span: Span) => (short ? spanText(span) : `${clockText(span[0])} to ${clockText(span[1])}`);
        return (
          <div key={name} className={`sqr-day-line ${spans.length ? "" : "closed"}`}>
            {onChange ? (
              <span>
                <Switch
                  label={`Send on ${name}`}
                  isLabelHidden
                  size="sm"
                  value={spans.length > 0}
                  onChange={on => toggle(day, on)}
                  data-sq-on={String(day)}
                />
              </span>
            ) : null}
            {onChange ? (
              <Hit
                label={`${name}, more`}
                className="sqr-name"
                aria-haspopup="menu"
                data-sq-day={String(day)}
                onClick={e => setMenu({ day, by: e.currentTarget })}
              >
                {name.slice(0, 3)}
              </Hit>
            ) : (
              <span className="sqr-name" data-say="sequences:day">
                {name.slice(0, 3)}
              </span>
            )}
            <div
              className="sqr-track"
              data-sq-track={String(day)}
              onPointerDown={down(day)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
            >
              {marks.map(h => (
                <u key={h} style={{ left: at(h * 60) }} />
              ))}
              {spans.map((span, i) => {
                const key = `${day}-${i}`,
                  words = `${name} ${clockText(span[0])} to ${clockText(span[1])}`,
                  place = { left: at(span[0]), width: `calc(${at(span[1])} - ${at(span[0])})` };
                return onChange ? (
                  <div key={key} className="sqr-bar" data-span={String(i)} style={place}>
                    {(["from", "to"] as const).map(kind => (
                      <span
                        key={kind}
                        className={`sqr-end ${kind}`}
                        data-end={kind}
                        role="slider"
                        tabIndex={0}
                        aria-label={`${words}, ${kind === "from" ? "start" : "end"}`}
                        aria-valuemin={0}
                        aria-valuemax={1440}
                        aria-valuenow={kind === "from" ? span[0] : span[1]}
                        aria-valuetext={clockText(kind === "from" ? span[0] : span[1])}
                        onKeyDown={nudge(day, span, kind)}
                      />
                    ))}
                    <Hit label={words} className="sqr-times" onClick={() => setPicked(picked === key ? "" : key)}>
                      {times(span)}
                    </Hit>
                    {picked === key ? (
                      <Hit
                        label={`Remove ${words}`}
                        className="sqr-cross"
                        data-sq-cross=""
                        onClick={() => {
                          setPicked("");
                          onChange(
                            setDay(
                              week,
                              day,
                              spans.filter((_, k) => k !== i)
                            )
                          );
                        }}
                      >
                        <Icon name="x" size={11} />
                      </Hit>
                    ) : null}
                  </div>
                ) : (
                  <div key={key} className="sqr-bar" style={place} title={words}>
                    <span className="sqr-times" data-say="sequences:day">
                      {times(span)}
                    </span>
                  </div>
                );
              })}
            </div>
            <span className="sqr-sum" data-say="sequences:dayhours">
              {hours ? hoursText(hours) : "Closed"}
            </span>
          </div>
        );
      })}
      {menu && onChange ? (
        <Menu
          by={menu.by}
          label={DAYS[menu.day]}
          onClose={() => setMenu(null)}
          items={[
            { label: "Copy to all weekdays", icon: "copy", run: () => onChange(toWeekdays(week, menu.day)) },
            {
              label: "Add hours",
              icon: "plus",
              run: () => {
                const end = week[menu.day].at(-1)?.[1] ?? 480,
                  from = Math.min(1380, end + 60);
                onChange(
                  setDay(week, menu.day, dragged(week[menu.day], { kind: "new", at: from }, Math.min(1440, from + 180)))
                );
              }
            }
          ]}
        />
      ) : null}
    </div>
  );
}

export const PresetButton = (props: { onClick: (by: HTMLElement) => void }) => (
  <Button
    small
    icon="calendar"
    label="Presets"
    aria-haspopup="menu"
    data-sq-presets=""
    onClick={e => props.onClick(e.currentTarget)}
  />
);
