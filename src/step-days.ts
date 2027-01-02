/* The day a person first reached a step, and how many of a need's people came to an interview this week.
   The screens and the API share the week count. */

const days = new Map<string, (t: Date | string) => string>();
/** The day of a time in a time zone, "YYYY-MM-DD". */
export function dayIn(zone: string): (t: Date | string) => string {
  const kept = days.get(zone);
  if (kept) return kept;
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: zone }),
    day = (t: Date | string) => f.format(new Date(t));
  days.set(zone, day);
  return day;
}
/** The day `n` days after `day` ("YYYY-MM-DD"). */
export function dayAfter(day: string, n: number) {
  return new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
}

/** How many of these people came to an interview for a need in the week of `now`, from its Monday, in the days of a time zone. */
export function interviewedThisWeek(
  people: { o01on?: { [need: string]: { [step: string]: string } } }[],
  needKey: string,
  zone: string,
  now = new Date()
) {
  const dayOf = dayIn(zone),
    today = dayOf(now),
    monday = dayAfter(today, -((new Date(today).getUTCDay() + 6) % 7));
  return people.filter(p => {
    const on = p.o01on?.[needKey],
      first = on?.[4] ?? on?.[5];
    return !!first && dayOf(first) >= monday && dayOf(first) <= today;
  }).length;
}
