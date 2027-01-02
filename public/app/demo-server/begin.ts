/* How a visit starts: the documents of an agency at work (begin.json), with their days moved to today. Invented data only. */
import GIVEN from "./begin.json" with { type: "json" };
import { type Json, put } from "./state.ts";

const DAY = 864e5,
  MONTHS = "January February March April May June July August September October November December".split(" ");
/** the same value with every date in it moved by whole days: a time, a day, a day in words */
function moved(v: Json, days: number): Json {
  if (Array.isArray(v)) return v.map(x => moved(x, days));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, moved(x, days)]));
  if (typeof v !== "string") return v;
  if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(v)) {
    const iso = new Date(Date.parse(v) + days * DAY).toISOString();
    if (v.length === 10) return iso.slice(0, 10);
    /* nothing of the start happened later than now, whatever the hour of the visit */
    return Date.parse(iso) < Date.now() ? iso : new Date(Date.parse(iso) - DAY).toISOString();
  }
  return v.replace(new RegExp(`\\b(\\d{1,2}) (${MONTHS.join("|")})\\b`, "g"), (_, day, name) => {
    const d = new Date(Date.UTC(Number(GIVEN.day.slice(0, 4)), MONTHS.indexOf(name), Number(day)) + days * DAY);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  });
}
export function begin() {
  const days = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(GIVEN.day)) / DAY);
  const docs: { [key: string]: Json } = JSON.parse(JSON.stringify(GIVEN.docs));
  for (const [key, value] of Object.entries(docs)) put(key, moved(value, days));
}
