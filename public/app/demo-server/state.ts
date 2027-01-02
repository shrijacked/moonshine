/* What the demo's server holds during a visit: the documents of the page, and what the other files keep of runs and conversations. */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Doc = { value: Json; at: string };

export const docs = new Map<string, Doc>();
let last = 0;
/** a time later than every one given before: it is the version of a document */
export const stamp = () => {
  last = Math.max(Date.now(), last + 1);
  return new Date(last).toISOString();
};
export const put = (key: string, value: Json) => {
  const at = stamp();
  docs.set(key, { value, at });
  return at;
};
/** the content of a page's document, without its version */
/* a copy: what changes it puts it back (put) */
export function content(key: string): ReturnType<typeof JSON.parse> {
  const v = docs.get(key)?.value;
  return v && typeof v === "object" && "d" in v ? JSON.parse(JSON.stringify(v.d)) : null;
}
export const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

/* A reload starts the visit again, but one the app asks for itself (who scores, another service) goes on from where it was. */
const CARRY = "moonshine-demo-carry";
export const carry = () => {
  try {
    sessionStorage.setItem(CARRY, JSON.stringify([...docs]));
  } catch {
    /* no room: the visit starts again */
  }
};
export function carried() {
  try {
    const kept = sessionStorage.getItem(CARRY);
    sessionStorage.removeItem(CARRY);
    if (!kept) return false;
    const all: [string, Doc][] = JSON.parse(kept);
    for (const [key, doc] of all) docs.set(key, doc);
    return true;
  } catch {
    return false;
  }
}
