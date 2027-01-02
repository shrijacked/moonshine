/* The coming weeks at this pace: how many messages leave each day, first ones in blue and follow-ups in pale blue, counted from
   the people waiting (src/contracts/forecast.ts). A press on a day says who gets what and can make it a day off. */
import { useState } from "react";
import type { Forecast } from "../../../../../src/contracts/forecast.ts";
import type { Hold } from "../../../../../src/contracts/held.ts";
import { dayIn, runsOn, type SendWindow } from "../../../../../src/contracts/sending.ts";
import { Button, Hit } from "../../../_kit/react/button.tsx";
import { Popup } from "../../../_kit/react/popup.tsx";
import "../../say/index.ts";
import { WaitingWord } from "../../waiting.tsx";

const WEEKS = 5;
const after = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const say = (day: string, o: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const short = (day: string) => say(day, { weekday: "short", day: "numeric", month: "short" });

export function Weeks({
  ahead,
  quiet,
  reading,
  held,
  window: w,
  now,
  name,
  stepWord,
  daysOff,
  onDayOff
}: {
  ahead: Forecast;
  /** why no day is shown at all; "" when they are */
  quiet: string;
  /** the days are not known yet: `quiet` is for a screen reader only */
  reading?: boolean;
  /** the people whose next step the job holds now */
  held: Hold[];
  window: SendWindow;
  now: Date;
  name: (person: string) => string;
  stepWord: (step: number) => string;
  daysOff: string[];
  onDayOff: (day: string, off: boolean) => void;
}) {
  const [open, setOpen] = useState<{ day: string; by: HTMLElement } | null>(null),
    [list, setList] = useState<HTMLElement | null>(null),
    reasons = [...new Set(held.map(h => h.why))],
    today = dayIn(now, w.zone),
    monday = after(today, -((new Date(today).getUTCDay() + 6) % 7)),
    days = Array.from({ length: WEEKS * 7 }, (_, i) => after(monday, i)),
    most = Math.max(1, ...Object.values(ahead.days).map(d => d.first.length + d.follow.length)),
    lines = open ? ahead.days[open.day] : undefined,
    off = open ? daysOff.includes(open.day) : false;
  const said = quiet
    ? quiet
    : ahead.last
      ? [
          ahead.allStarted ? `Everyone has had a first message by ${short(ahead.allStarted)}` : "",
          `Last message ${short(ahead.last)}`
        ]
          .filter(Boolean)
          .join(". ")
      : "No message will leave";
  return (
    <div className="sqr-weeks" data-sq-weeks="">
      <header>
        <h3 data-say="sequences:weeks">Coming weeks</h3>
        <span data-sq-ahead="" data-say="sequences:nothing">
          {reading ? <WaitingWord label={said} width={180} /> : said}
        </span>
        {held.length ? (
          <Hit
            label={`${held.length} held${reasons.length === 1 ? `: ${reasons[0]}` : ""}`}
            className="sqr-held"
            aria-haspopup="dialog"
            data-sq-held=""
            data-say="sequences:heldpeople"
            onClick={e => setList(e.currentTarget)}
          >
            {held.length} held{reasons.length === 1 ? `: ${reasons[0]}` : ""}
          </Hit>
        ) : null}
        <small className="sqr-key">
          <span data-say="sequences:first">
            <i className="f" />
            First
          </span>
          <span data-say="sequences:follow">
            <i />
            Follow-up
          </span>
        </small>
      </header>
      {list ? (
        <Popup by={list} label="Held" className="sqr-who" onClose={() => setList(null)}>
          <ul>
            {held.map(h => (
              <li key={h.person} className="sqr-why">
                <span>{name(h.person)}</span>
                <small className="sqr-step">
                  {h.why}
                  {h.from ? `, until ${short(h.from)}` : ""}
                </small>
              </li>
            ))}
          </ul>
        </Popup>
      ) : null}
      <div className="sqr-cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => (
          <small key={d} data-say="sequences:date">
            {d}
          </small>
        ))}
        {days.map(day => {
          const x = ahead.days[day],
            first = x?.first.length ?? 0,
            follow = x?.follow.length ?? 0,
            past = day < today,
            closed = !runsOn(day, w).length;
          return (
            <Hit
              key={day}
              label={`${short(day)}: ${past ? "past" : closed ? "closed" : `${first + follow} messages`}`}
              className={`sqr-date ${past || closed ? "off" : ""} ${day === today ? "today" : ""}`}
              data-sq-date={day}
              data-say="sequences:date"
              data-say-line={`${short(day)}: ${past ? "past" : closed ? "closed" : `${first + follow} messages`}`}
              isDisabled={past}
              aria-haspopup="dialog"
              onClick={e => setOpen({ day, by: e.currentTarget })}
            >
              <span className="sqr-num">
                <b>{say(day, day.endsWith("-01") ? { day: "numeric", month: "short" } : { day: "numeric" })}</b>
                <em>{first + follow || ""}</em>
              </span>
              <span className="sqr-load">
                <i className="f" style={{ width: `${(first / most) * 100}%` }} />
                <i style={{ width: `${(follow / most) * 100}%` }} />
              </span>
            </Hit>
          );
        })}
      </div>
      {open ? (
        <Popup by={open.by} label={short(open.day)} className="sqr-who" onClose={() => setOpen(null)}>
          <b>{say(open.day, { weekday: "long", day: "numeric", month: "long" })}</b>
          <ul>
            {[...(lines?.first ?? []), ...(lines?.follow ?? [])].map(p => (
              <li key={`${p.id}-${p.step}`}>
                <span>{name(p.id)}</span>
                <small className="sqr-step">{stepWord(p.step)}</small>
              </li>
            ))}
          </ul>
          {lines ? null : <p>{off ? "A day off" : runsOn(open.day, w).length ? "Nothing leaves" : "Closed"}</p>}
          <Button
            small
            label={off ? "Send on this day" : "Day off"}
            data-sq-toggle-off=""
            onClick={() => {
              onDayOff(open.day, !off);
              setOpen(null);
            }}
          />
        </Popup>
      ) : null}
    </div>
  );
}
