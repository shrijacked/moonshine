/* State of the screens under public/app: one JSON document per key, in table app_state.

   GET  /api/v3/state        -> { docs: { <key>: <value> }, me: { userId, email } }
   PUT  /api/v3/state/:key   body { value } -> { ok: true, key }

   The table is created when absent (create table if not exists) at the server's start, once per database
   object (crm-copy/schema.ts ensureState); nothing else in the database changes. Who may call: a signed-in person or the app's own token
   (server/app/identity/caller.ts). A key is 1 to 80 characters: a to z, 0 to 9, dot,
   dash, underscore. A document is JSON under DOC_LIMIT.

   Test scope: ?scope=<name> (a to z, 0 to 9, dash, 1 to 20 characters) on GET and PUT keeps a separate set of
   documents for tests. PUT writes the row "@<name>/<key>"; GET returns only that scope's rows, under their bare
   keys. Without scope, GET skips every row starting "@" (no normal key can start with "@"), so a test run never
   changes or shows up in the normal documents. No schema change.

   Two writers: GET also answers { at: { <key>: <version> } }, the version being updated_at as text. A PUT may send
   { value, base }: base is the version the page read (null when it read none). The write happens only when the row
   is still at that version; otherwise 409 { error: { code: "conflict" }, current: { value, at } } and nothing changes.
   The answer of a write carries the new version { ok, key, at }. A PUT without base writes as before (last writer wins).
   GET /api/v3/state/:key -> { key, value, at } for one key (404 not-found when there is none). Both honour ?scope.

   x.sequences is kept here (keepSequences, putSequences): the owner of each sequence is set by the server, never taken from the
   page (the sequences job sends a sequence's steps from its owner's own accounts, under the owner's name), and its runs are the
   sequences job's: a page can only stop a person, never write, take away or change a record, and is not given the e-mail address a
   step went to (forPage).

   The clients' logo pictures (crm-copy/client-logos.ts): the rows "client-logo.<id>" are written by the
   logo loader only and read through /api/v3/copy/logo. GET never answers one, in any scope and whatever ?skip says (the statement
   leaves them out, so their pictures are never read); GET and PUT of such a key answer 403 forbidden and change nothing. */

import type { Ctx } from "../../router.ts";
import type { CallerCtx } from "../../identity/caller.ts";
import type { Database, Queryable, Rows } from "../../db/database.ts";
/** What the state routes read of a request: no response, and a database that asks and opens a transaction. */
export type StateCtx = Pick<Ctx, "requestId" | "twin" | "query" | "params" | "readJson" | "json" | "fail"> &
  Pick<CallerCtx, "req"> & { db: Queryable & Pick<Database, "transaction"> };
/** One row of app_state as the list reads it: the document is whatever a page saved. */
export type StateRow = { key: string; value: unknown; at: string };
/** The caller's own documents of a scope, by bare key. */
export type Own = { [key: string]: { value: unknown; at: string } };
/** Who is asking, as the routes of this file hold them. */
export type Me = { userId: string | null; email: string | null; owner: string };
import { resolveCaller } from "../../identity/caller.ts";
import { messageOf } from "../../../connectors/errors.ts";
import { ensureState } from "../../crm-copy/schema.ts";
import { productName } from "../../../settings/load.ts";
import { REFUSALS_KEY } from "../../usecases/outreach/do-not-write.ts";
import { isLead, rulesChange } from "../../rules/lead-only.ts";
import { z } from "zod";
import { keptUpTo, placesMoved } from "../../../../src/contracts/sequence-places.ts";
import { bodyOf, objectOf } from "../_body.ts";
import { checkDocument } from "./_state-docs.ts";

/* shortcut: a shared document is saved whole each time, so one that nears this limit is slow to save; keep it in pieces (as x.found.<k>)
   when a team gets there (a sequence of three steps holds about 25 000 people). */
export const DOC_LIMIT = 16 * 1_048_576;
const KEY = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const BASE = "base is the version the page read: a text, or null";
/** The body of a write: the value (any JSON but none) and the base, the version the page read (none on an older page). */
export const stateBodySchema = z.preprocess(
  objectOf,
  z.looseObject({
    value: z.unknown().refine(v => v !== undefined, { error: "value is required" }),
    base: z.string({ error: BASE }).nullish()
  })
);
export type StateBody = z.infer<typeof stateBodySchema>;
/* The page's store.ts sends gen (its code's generation, store.ts GEN) with every PUT. A PUT of a GUARDED key (the list of needs and the
   documents that point at needs by place) that carries a base (every page since the two-writers change does) and no gen, or one below MIN_GEN, is
   refused 426 upgrade-required and writes nothing: the older store.ts keeps the key unsaved and tries again every 5 s until the tab is reloaded.
   A PUT without base keeps last-writer-wins, as before. MIN_GEN and store.ts GEN change together.
   Generation 2: "data" (the people and the found people's lines) is refused too when its save names a generation below MIN_GEN: a page of
   generation 1 merges two kept lines of one found person into one when it saves "data" and loses the second line's marks. A save of "data"
   that names no generation is read as before (GUARDED_GEN: the keys refused by the generation they name, not by its absence). */
export const MIN_GEN = 2;
export const GUARDED = Object.freeze(["x.needs", "x.searches", "x.tasks", "x.inbox", "x.sequences", "ui.needpage"]);
export const GUARDED_GEN = Object.freeze(["data"]);
export const refuseOld = (key: string, body: { base?: unknown; gen?: unknown } | null | undefined) =>
  !!body &&
  body.base !== undefined &&
  (GUARDED.includes(key)
    ? !(typeof body.gen === "number" && Number.isInteger(body.gen) && body.gen >= MIN_GEN)
    : GUARDED_GEN.includes(key) && typeof body.gen === "number" && Number.isInteger(body.gen) && body.gen < MIN_GEN);
const SCOPE = /^[a-z0-9-]{1,20}$/;
/** Scope names this route refuses: their rows are the server's own documents. */
export const SERVER_SCOPES = Object.freeze(["server"]);
const PREFIX = /^[a-z0-9._-]{1,80}$/;
/* The rows of the logo loader (crm-copy/client-logos.ts PREFIX): never answered, read or written here. */
export const LOADER_ONLY = "client-logo.";
const loaderOnly = (ctx: StateCtx, key: string) => {
  if (key.startsWith(LOADER_ONLY)) ctx.fail("forbidden", "a client-logo key is written by the logo loader only", "key");
};
/* The key documents of the connectors (usecases/connections/connector-keys.ts): server-only, by bare key or "@server/" name. */
export const SERVER_ONLY = Object.freeze(["connector-keys", "provider-keys"]);
/* Read by every screen, written by the server alone: who asked not to be written to (usecases/outreach/do-not-write.ts), and
   what was made in the CRM from here (routes/v3/crm-company.ts). */
export const SERVER_WRITES = Object.freeze([REFUSALS_KEY, "x.crm-write"]);
/* The team's document: its rules of contact are a team lead's to change (rules/lead-only.ts). */
const TEAM_KEY = "x.team";
const ONE = "select value, updated_at::text as at from app_state where key = $1";
const serverOnly = (ctx: StateCtx, key: string) => {
  if (SERVER_ONLY.includes(key.replace(/^@server\//, "")))
    ctx.fail("forbidden", "the keys of the connectors stay on the server", "key");
};
/* A person's own documents (PERSONAL): one row per person, "own/<user id>/<key>" (a scope's prefix in front, as for any row).
   The page reads and writes them under the bare key, as before; the route picks the caller's own row. A key with "/" cannot be
   typed by a page (KEY), so no page reaches another person's row; the list reads never answer another person's rows, nor an
   older shared row under the bare key. Beside each own document the route keeps "own/<user id>/who" { email }, written on each
   save of the person's own document, so the server can tell which member of the team read of the CRM the person is
   (usecases/connections/team-accounts.ts); it is never answered to a page. */
export const PERSONAL = Object.freeze([
  "x.connections",
  "ui.newneed",
  /* what a person looks at: their filters, ticked people, columns and views, and the search they are writing */
  "ui.needs",
  "ui.home",
  "ui.table",
  "ui.views",
  "ui.search"
]);
export const OWN = "own/";
export const ownPrefix = (owner: unknown) => `${OWN}${encodeURIComponent(String(owner))}/`;
/* the owner of the caller's own rows: the person's id; the app's own token without a person: "app" */
export const ownerOf = (c: { userId?: string | null; email?: string | null }) =>
  c.userId ?? (c.email ? `email:${String(c.email).trim().toLowerCase()}` : "app");
const rowKey = (pre: string, key: string, me: Me) =>
  PERSONAL.includes(key) ? pre + ownPrefix(me.owner) + key : pre + key;
/* A scope's rows, or the normal ones (no "@"). Those no page is given are left out by the database, by the start of their key: the loader's rows,
   every person's own rows and what the page asks to skip, the files among them, which would else be read whole at every start. */
const LIST = `select key, value, updated_at::text as at from app_state where starts_with(key, $1)
  and not exists (select 1 from unnest($2::text[]) as no(start) where starts_with(substr(key, length($1) + 1), no.start))`;
export async function listRows(db: Queryable, pre: string, skip: string[]) {
  const { rows }: Rows<StateRow> = await db.query(LIST, [pre, [LOADER_ONLY, OWN, ...(pre ? [] : ["@"]), ...skip]]);
  return rows;
}
/** The caller's own documents of a scope ("" normal): { <bare key>: { value, at } }, PERSONAL keys only. */
export async function readOwn(db: Queryable, pre: string, owner: unknown) {
  const p = pre + ownPrefix(owner);
  const rows = await listRows(db, p, []);
  const out: Own = {};
  for (const r of rows) {
    const k = r.key.slice(p.length);
    if (PERSONAL.includes(k)) out[k] = { value: r.value, at: r.at };
  }
  return out;
}
/** The list read's rows and the caller's own documents in one { docs, at }: a bare PERSONAL row (an older shared one) is never answered. */
export function listDocs(rows: StateRow[], pre: string, skip: string[], own: Own) {
  const docs: { [key: string]: unknown } = {};
  const at: { [key: string]: string } = {};
  for (const r of rows) {
    const k = r.key.slice(pre.length);
    if (PERSONAL.includes(k)) continue;
    docs[k] = forPage(k, r.value);
    at[k] = r.at;
  }
  for (const [k, d] of Object.entries(own)) {
    if (skip.some(x => k.startsWith(x))) continue;
    docs[k] = d.value;
    at[k] = d.at;
  }
  return { docs, at };
}

/* The key prefixes of ?skip, or []. */
function skipOf(ctx: StateCtx) {
  const s = ctx.query ? ctx.query.get("skip") : null;
  if (s == null || s === "") return [];
  const list = s.split(",");
  if (list.length > 10 || !list.every(x => PREFIX.test(x)))
    ctx.fail(
      "invalid",
      "skip is up to 10 key prefixes, comma separated: a to z, 0 to 9, dot, dash, underscore",
      "skip"
    );
  return list;
}

/* The row prefix of the request's scope, or "" for the normal documents. */
function scopeOf(ctx: StateCtx) {
  const s = ctx.query ? ctx.query.get("scope") : null;
  if (s == null || s === "") return "";
  if (!SCOPE.test(s)) ctx.fail("invalid", "a scope is 1 to 20 characters: a to z, 0 to 9, dash", "scope");
  if (SERVER_SCOPES.includes(s))
    ctx.fail("invalid", "the scope server holds the server's own documents: use another scope name", "scope");
  return "@" + s + "/";
}
/* The table is made at the server's start (crm-copy/schema.ts prepareTables); a request before that work ended waits for it once. */
/* On a GET too: create-if-not-exists of the start's own table, housekeeping a foreign page gains nothing from (no row, no call). */
const ensure = ensureState;

async function caller(ctx: StateCtx) {
  const c = await resolveCaller(ctx);
  if (c.via !== "session" && c.via !== "app-token") ctx.fail("unauthenticated", "sign in to read or save the state");
  if (c.inGroup === false) ctx.fail("forbidden", "this person is outside the group of the app");
  return { userId: c.userId ?? null, email: c.email ?? null, owner: ownerOf(c) };
}
const answerMe = (me: Me) => ({ userId: me.userId, email: me.email });

/* x.sequences (public/app/ui/screen-sequences.ts), in the value a page saves, against the stored version (read under the write's
   own row lock, putSequences):
   - owner: the user id of the member who last changed what a sequence sends (SENDS: its steps and texts, its rules, approval
     and weekdays included, its need), or who started it: from a draft, a pause or the archive, so nobody can make it send
     from another member's account. Adding or taking out people, renaming it, a pause, an archive, a restore (to paused) or any
     count of the page changes no owner: a teammate who adds people to a running sequence never takes it over (its steps go
     from its owner's accounts). A new
     sequence, or one whose sends the save changes, gets the writer, whatever the page sent; any other keeps its stored owner
     (none for one made before owners were kept, until someone changes it).
   - runs: the sequences job's alone. Whatever a page sends under runs is dropped and the stored runs stay as they are, with two
     page actions: a person stopped on the page (stopped: true, "Stopped by you"), when they are not stopped yet; and what a person
     says of a step the job never sends again by itself, one that failed or may have gone (settled: { <step>: { how: "went" | "again", on } },
     on being that of the record they saw).
   In place; the value is answered. A switch between running and paused that the same member takes back within two minutes
   (the list's "Undo", undo: true) gives the sequence its owner back. */
export const OWNED_KEY = "x.sequences";
/** A sequence's or a person's id as x.sequences keys by it: Moonshine's id characters only, and never a name an object
    answers to through its prototype (toString, constructor, __proto__ ...) or "prototype". Any other key is left alone. */
export const safeKey = (k: unknown) =>
  typeof k === "string" && /^[A-Za-z0-9][\w.:@-]{0,199}$/.test(k) && !(k in Object.prototype) && k !== "prototype";
export type Obj = { [k: string]: unknown };
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object";
const own = (o: unknown, k: string) => (isObj(o) && Object.hasOwn(o, k) && isObj(o[k]) ? o[k] : null);
/* JSON with every object's keys in order: a sequence reads the same whatever order a page wrote its keys in */
const stable = (v: unknown) =>
  JSON.stringify(v, (k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map(j => [j, x[j]])
        )
      : x
  );
/** The one list of the fields of a sequence that decide what it sends: a change of one makes the writer its owner (of the
    state, only a start), and the sequences job's plans are made from them (schedule/sequences.ts and sequence-campaigns.ts madeFrom, with the owner).
    The name is not one: no person written to ever reads it (a step's text holds only the person's, the need's and the
    owner's values; in campaign mode the campaign's name stays inside the team's own account at the service, which fills a
    step with the person's values only), so renaming a sequence never takes it over. A guard test (schedule/sequences.test.ts)
    fails when the job reads a field of a sequence that is neither here nor named there with its reason. */
export const SENDS = Object.freeze(["steps", "rules", "schedule", "state", "need", "needId"]);
/** how long the "Undo" of the list's switch may give a sequence its owner back */
const UNDO_MS = 120_000;
const SWITCHED = ["active", "paused"];
const inner = (v: unknown) => (isObj(v) && isObj(v.d) ? v.d : v);
/** The ids of the sequences that run in a document. */
const active = (value: unknown) => {
  const D = inner(value);
  return (isObj(D) && Array.isArray(D.list) ? D.list : []).filter(s => s?.state === "active").map(s => String(s.id));
};
/** What a person says of a step of the timer: that it went, or to send it again. Only a step that failed, or one a later run found
    without an answer (it holds the person): never one on its way now. */
function settle(run: Obj | null, settled: Obj | null) {
  const steps = own(run, "steps");
  for (const i of Object.keys(settled ?? {})) {
    const said = own(settled, i),
      x = own(steps, i),
      noAnswer = x?.dry === undefined && !x?.failed && typeof run?.held === "string";
    if (!run || !steps || x?.by !== "timer" || x.on !== said?.on || !(x.failed || noAnswer)) continue;
    if (said?.how === "again") delete steps[i];
    else if (said?.how === "went" && noAnswer) x.dry = false;
    else continue;
    delete run.held;
  }
}
/** the name of a sequence whose sent steps a save would move, else null: the job keeps what left by the step's number, and a
 *  moved step would go out a second time (src/contracts/sequence-places.ts) */
export function movedSequence(value: unknown, stored: unknown): string | null {
  const D = inner(value),
    S = inner(stored);
  if (!isObj(D) || !isObj(S) || !Array.isArray(D.list) || !Array.isArray(S.list)) return null;
  for (const was of S.list) {
    const now = D.list.find(s => s && s.id === was?.id);
    if (!now || !Array.isArray(was.steps) || !Array.isArray(now.steps)) continue;
    const kept = keptUpTo(own(own(S, "runs"), String(was.id)));
    if (placesMoved(was.steps, now.steps, kept)) return String(now.name ?? now.id);
  }
  return null;
}

export function keepSequences(
  value: unknown,
  stored: unknown,
  writer: string | null | undefined,
  now: Date = new Date()
) {
  const D = inner(value),
    S = inner(stored);
  if (!isObj(D)) return value;
  const what = (s: Obj) => stable(SENDS.map(k => (k === "state" ? null : (s[k] ?? null))));
  const before = new Map(
    (isObj(S) && Array.isArray(S.list) ? S.list : [])
      .filter(s => s && safeKey(String(s.id)))
      .map(s => [String(s.id), s])
  );
  for (const s of Array.isArray(D.list) ? D.list : []) {
    if (!s || typeof s !== "object" || !safeKey(String(s.id))) continue;
    const old = before.get(String(s.id));
    const starts = s.state === "active" && old?.state !== "active";
    const same = !!old && what(s) === what(old),
      flips = same && old.state !== s.state && SWITCHED.includes(old.state) && SWITCHED.includes(String(s.state));
    /* a switch between running and paused is kept (turned): the same member, at once, may take it back with its owner */
    const back =
      flips && s.undo === true && old.turned?.by === writer && now.getTime() - Date.parse(old.turned?.at) < UNDO_MS;
    s.owner = back ? old.turned.owner : !same || starts ? (writer ?? null) : (old.owner ?? null);
    if (flips && !back) s.turned = { by: writer ?? null, at: now.toISOString(), owner: old.owner ?? null };
    else if (same && old.state === s.state && old.turned) s.turned = old.turned;
    else delete s.turned;
    delete s.undo;
  }
  const runs = structuredClone(own(S, "runs") ?? {});
  for (const [seq, people] of Object.entries(own(D, "runs") ?? {})) {
    if (!safeKey(seq) || !people || typeof people !== "object") continue;
    for (const [person, r] of Object.entries(people)) {
      if (!safeKey(person) || !r || typeof r !== "object") continue;
      settle(own(own(runs, seq), person), own(r, "settled"));
      if (r.stopped !== true) continue;
      const bySeq = own(runs, seq) ?? (runs[seq] = {}),
        mine = own(bySeq, person) ?? (bySeq[person] = { steps: {} });
      if (!mine.stopped) mine.stopped = true;
    }
  }
  D.runs = runs;
  return value;
}

/** A document as a page is given it: the e-mail address a step went to stays on the server, as the CRM's addresses do. */
export function forPage(key: string, value: unknown) {
  if (key !== OWNED_KEY) return value;
  const runs = own(isObj(value) && isObj(value.d) ? value.d : value, "runs") ?? {};
  for (const people of Object.values(runs))
    for (const run of Object.values(isObj(people) ? people : {}))
      for (const step of Object.values(own(run, "steps") ?? {}))
        if (isObj(step) && typeof step.to === "string" && step.to.includes("@")) delete step.to;
  return value;
}

/* The save of x.sequences: the stored version is read under a row lock and the new one written in the same transaction, so the
   runs the sequences job writes meanwhile are never overwritten, whatever version the save names; the version check (base) holds
   as for any key: a save on another version writes nothing and answers 409 with the current document. */
async function putSequences(ctx: StateCtx, k: string, key: string, body: StateBody, me: Me) {
  const plain = (o: unknown): o is { [key: string]: unknown } => !!o && typeof o === "object" && !Array.isArray(o);
  const d = plain(body.value) ? body.value.d : null;
  if (
    !plain(d) ||
    !Array.isArray(d.list) ||
    !d.list.every(plain) ||
    ["enrolled", "runs"].some(x => d[x] !== undefined && !plain(d[x])) ||
    (d.tests !== undefined && !Array.isArray(d.tests))
  )
    ctx.fail(
      "invalid",
      "x.sequences is saved as { v, d: { list, enrolled, runs, tests } }: a list of sequences, an object of people, an object of runs, a list of tests",
      "value"
    );
  const by = me.userId ?? me.email ?? null;
  let ended: string[] = [];
  const out = await ctx.db.transaction(async (tx: Queryable) => {
    const found: Rows<{ value: unknown; at: string }> = await tx.query(
      "select value, updated_at::text as at from app_state where key = $1 for update",
      [k]
    );
    const cur = found.rows[0] ?? null;
    if (body.base !== undefined && (body.base === null ? cur !== null : !cur || cur.at !== body.base))
      return { current: cur };
    const moved = cur ? movedSequence(body.value, cur.value) : null;
    if (moved !== null)
      ctx.fail("refused", `${moved}: a step that was sent, or waits in the queue, keeps its place`, "value");
    const value = JSON.stringify(keepSequences(body.value, cur ? cur.value : undefined, me.userId));
    const { rows } = cur
      ? await tx.query(
          "update app_state set value = $2::jsonb, updated_at = now(), updated_by = $3 where key = $1 returning updated_at::text as at",
          [k, value, by]
        )
      : await tx.query(
          "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3) on conflict (key) do nothing returning updated_at::text as at",
          [k, value, by]
        );
    ended = active(cur?.value).filter(id => !active(body.value).includes(id));
    return rows[0] ? { at: rows[0].at } : { current: null };
  });
  /* the save is answered at once; a messaging service that runs these sequences by itself is told right after (never for a test
     scope's copy). Imported here: the jobs it uses read this file. */
  if (out.at !== undefined && ended.length && k === OWNED_KEY)
    import("../../usecases/connections/pause-all.ts")
      .then(m => m.pauseNow(ctx.db, ended))
      .catch(e => console.error(`[app:state] a pause did not reach the messaging service: ${messageOf(e)}`));
  if (out.at !== undefined) return { ok: true, key, at: out.at };
  ctx.json(409, {
    error: { code: "conflict", message: "the document changed since this page read it", field: "base" },
    current: { value: out.current ? forPage(key, out.current.value) : null, at: out.current ? out.current.at : null }
  });
  return undefined;
}

const NEEDS_KEY = "x.needs";
/* The needs were saved: a messaging service that runs the sequences of one paused, filled or closed by itself is told right after. */
const needsSaved = (db: Queryable) =>
  import("../../usecases/connections/pause-all.ts")
    .then(m => m.pauseShut(db))
    .catch(e => console.error(`[app:state] a paused need did not reach the messaging service: ${messageOf(e)}`));

export const routes = [
  {
    method: "GET",
    path: "/api/v3/state",
    ownPage: true,
    handler: async (ctx: StateCtx) => {
      const me = await caller(ctx);
      const pre = scopeOf(ctx);
      const skip = skipOf(ctx);
      await ensure(ctx.db);
      const [rows, own] = await Promise.all([listRows(ctx.db, pre, skip), readOwn(ctx.db, pre, me.owner)]);
      const { docs, at } = listDocs(rows, pre, skip, own);
      return { docs, at, me: answerMe(me) };
    }
  },
  {
    method: "GET",
    path: "/api/v3/state/:key",
    handler: async (ctx: StateCtx) => {
      const me = await caller(ctx);
      const key = String(ctx.params.key || "");
      serverOnly(ctx, key);
      if (!KEY.test(key))
        ctx.fail("invalid", "a key is 1 to 80 characters: a to z, 0 to 9, dot, dash, underscore", "key");
      loaderOnly(ctx, key);
      const pre = scopeOf(ctx);
      await ensure(ctx.db);
      const cur = (await ctx.db.query(ONE, [rowKey(pre, key, me)])).rows[0];
      /* the server has written nothing yet: nobody asked, which is an answer */
      if (!cur && SERVER_WRITES.includes(key)) return { key, value: null, at: null };
      if (!cur) ctx.fail("not-found", "no document under this key");
      return { key, value: forPage(key, cur.value), at: cur.at };
    }
  },
  {
    method: "PUT",
    path: "/api/v3/state/:key",
    bodyLimit: DOC_LIMIT,
    handler: async (ctx: StateCtx) => {
      const me = await caller(ctx);
      const key = String(ctx.params.key || "");
      serverOnly(ctx, key);
      if (!KEY.test(key))
        ctx.fail("invalid", "a key is 1 to 80 characters: a to z, 0 to 9, dot, dash, underscore", "key");
      loaderOnly(ctx, key);
      if (SERVER_WRITES.includes(key)) ctx.fail("forbidden", "this document is written by the server only", "key");
      const pre = scopeOf(ctx);
      const body = await bodyOf(ctx, stateBodySchema);
      if (refuseOld(key, body)) {
        ctx.json(426, {
          error: {
            code: "upgrade-required",
            message: `this page runs an older version of ${productName()}: reload the page to save`,
            field: "gen"
          }
        });
        return undefined;
      }
      await ensure(ctx.db);
      await checkDocument(ctx.db, {
        pre,
        row: rowKey(pre, key, me),
        key,
        value: body.value,
        refuse: why => ctx.fail("invalid", why, "value")
      });
      /* the owners of the version the write is checked against: a write on another version changes nothing (409) */
      if (key === OWNED_KEY) return putSequences(ctx, rowKey(pre, key, me), key, body, me);
      const row = [rowKey(pre, key, me), JSON.stringify(body.value), me.userId ?? me.email ?? null];
      if (key === TEAM_KEY && !pre) {
        const saved: Rows<{ value: unknown; at: string }> = await ctx.db.query(ONE, [row[0]]),
          old = saved.rows[0];
        /* a save on another version writes nothing (409): the page reads the newer one and saves again */
        if (
          (body.base === undefined || body.base === (old?.at ?? null)) &&
          rulesChange(old?.value, body.value) &&
          !(await isLead(ctx.db, me.userId))
        )
          ctx.fail("forbidden", "Only a team lead changes the rules of contact", "rules");
        /* the write goes on the very version this was checked against, also for a page that names none */
        if (body.base === undefined) body.base = old?.at ?? null;
      }
      if (PERSONAL.includes(key) && me.email)
        await ctx.db.query(
          `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
         on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by where app_state.value is distinct from excluded.value`,
          [pre + ownPrefix(me.owner) + "who", JSON.stringify({ email: String(me.email).trim().toLowerCase() }), row[2]]
        );
      if (body.base === undefined) {
        /* an old page: last writer wins, as before */
        const { rows } = await ctx.db.query(
          `insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3)
           on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by returning updated_at::text as at`,
          row
        );
        if (key === NEEDS_KEY && !pre) needsSaved(ctx.db);
        return { ok: true, key, at: rows[0] ? rows[0].at : null };
      }
      const { rows } =
        body.base === null
          ? await ctx.db.query(
              "insert into app_state (key, value, updated_by) values ($1, $2::jsonb, $3) on conflict (key) do nothing returning updated_at::text as at",
              row
            )
          : await ctx.db.query(
              "update app_state set value = $2::jsonb, updated_at = now(), updated_by = $3 where key = $1 and updated_at::text = $4 returning updated_at::text as at",
              [...row, body.base]
            );
      if (rows[0]) {
        if (key === NEEDS_KEY && !pre) needsSaved(ctx.db);
        return { ok: true, key, at: rows[0].at };
      }
      const cur = (await ctx.db.query(ONE, [row[0]])).rows[0];
      ctx.json(409, {
        error: { code: "conflict", message: "the document changed since this page read it", field: "base" },
        current: { value: cur ? cur.value : null, at: cur ? cur.at : null }
      });
      return undefined;
    }
  }
];
