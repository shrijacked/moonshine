/* A day, with a time when asked: a month to pick from in a popup, a few quick days under it. Dates are "YYYY-MM-DD" and times
   "HH:MM", both of the person's own clock. By keyboard: the arrows go by day and week, PageUp and PageDown by month, Enter picks;
   the focus starts on the chosen day, else on today. */
export { dayOf };
import "./parts.css";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Hit } from "./button.tsx";
import { dayAfter, dayOf } from "./calendar.ts";
import { readTime } from "./place.ts";
import { Popup } from "./popup.tsx";

const later = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dayOf(d);
};

/** A time of 24 hours, taken as the field is left or on Enter; what is no time goes back to what it was. */
function TimeField({ time, onChange }: { time: string; onChange: (t: string) => void }) {
  const take = (field: HTMLInputElement) => {
    const t = readTime(field.value);
    field.value = t || time;
    if (t && t !== time) onChange(t);
  };
  return (
    <input
      key={time}
      className="ms-time"
      aria-label="Time, 24 hours"
      placeholder="HH:MM"
      inputMode="numeric"
      maxLength={5}
      defaultValue={time}
      onBlur={e => take(e.target)}
      onKeyDown={e => e.key === "Enter" && take(e.currentTarget)}
    />
  );
}

export function DateTime(props: {
  by: HTMLElement | null;
  label: string;
  day: string;
  /** given: a time of the day is asked too */
  time?: string;
  onChange: (day: string, time: string) => void;
  onClose: () => void;
}) {
  const start = props.day ? new Date(`${props.day}T12:00`) : new Date(),
    [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1)),
    lead = (month.getDay() + 6) % 7,
    days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  /* the one day of the month Tab stops at: the arrows move it */
  const [at, setAt] = useState(props.day || later(0)),
    grid = useRef<HTMLDivElement>(null),
    moved = useRef(false),
    inMonth = (day: string) => day.startsWith(dayOf(month).slice(0, 7)),
    stop = inMonth(at) ? at : dayOf(month);
  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLElement>("[data-first]")?.focus();
    moved.current = false;
  });
  const keys = (e: KeyboardEvent) => {
    const to = dayAfter(stop, e.key);
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    moved.current = true;
    setAt(to);
    setMonth(new Date(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, 1));
  };
  const pick = (day: string) => {
    props.onChange(day, props.time ?? "");
    if (props.time === undefined) {
      props.by?.focus({ preventScroll: true });
      props.onClose();
    }
  };
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  return (
    <Popup by={props.by} label={props.label} className="ms-date" onClose={props.onClose}>
      <header>
        <Button kind="icon" small icon="chevron-left" label="Month before" onClick={() => move(-1)} />
        <b>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
        <Button kind="icon" small icon="chevron-right" label="Month after" onClick={() => move(1)} />
      </header>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it hears the arrows of the days inside it */}
      <div className="ms-days" ref={grid} onKeyDown={keys}>
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(d => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = dayOf(new Date(month.getFullYear(), month.getMonth(), i + 1));
          return (
            <Hit
              key={day}
              label={new Date(`${day}T12:00`).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric"
              })}
              style={i ? undefined : { gridColumnStart: lead + 1 }}
              aria-pressed={day === props.day}
              tabIndex={day === stop ? 0 : -1}
              {...(day === stop ? { "data-first": "" } : {})}
              className={day === later(0) ? "today" : ""}
              onClick={() => pick(day)}
            >
              {i + 1}
            </Hit>
          );
        })}
      </div>
      <footer>
        <Button small label="Tomorrow" onClick={() => pick(later(1))} />
        <Button small label="In a week" onClick={() => pick(later(7))} />
        {props.time === undefined ? null : (
          <TimeField time={props.time} onChange={t => props.onChange(props.day || later(1), t)} />
        )}
      </footer>
    </Popup>
  );
}
