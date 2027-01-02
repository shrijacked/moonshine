/* The Clients page: the lines of the CRM copy, what is worked out from them and its table. clients.tsx draws it. */

import type { App, Need } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { TEAM } from "../../_kit/team.ts";
import { daysTo } from "../client/days.ts";
import { LEVELS } from "../client/levels.ts";
import { aboutOf, data, flat } from "../client/record.ts";
import { copy, read } from "../client/sync.ts";
import type { ClientAnswer, ClientFound } from "../client/types.ts";
import { O01COPY } from "../copy.ts";
import { O01ME } from "../data.ts";
import { one } from "../dom.ts";
import { listCopy } from "../list-empty.ts";
import { notReady } from "../not-connected.ts";
import { O01NEEDLIST } from "../screen-need.ts";
import { shared } from "../shared.ts";
import { type Col, type Id, type Model, tableModel } from "../table/model.ts";
import type { TFilter, TSaved, TView } from "../table/rules.ts";
import { APPBRAND } from "../words.ts";
import { OWN, type OwnClient, openOf, ownClients } from "./own.ts";

type Relationship = NonNullable<ClientFound["client"]["relationship"]>;
/** one line as the copy answers it; a value it does not know is left out */
export type ClientLine = {
  id: string;
  name: string;
  sector?: string | null;
  town?: string | null;
  owner?: { name?: string } | null;
  lastContact?: string | null;
  lastContactType?: { label?: string } | string | null;
  sent?: number;
  accepted?: number;
  placedNow?: number;
  contacts?: number;
  proposals?: number;
  openNeeds?: number;
  relationship?: Relationship | null;
  logo?: boolean | null;
  domain?: string | null;
  /** a client no CRM holds: how many people its needs hold */
  people?: number;
  crmNumber?: string | null;
};
type Lines = { available?: boolean; stale?: boolean; empty?: boolean; reason?: string } & {
  clients?: ClientLine[];
  total: number;
  limit: number;
};

export const S: {
  state: string;
  rows: ClientLine[];
  total: number;
  /** "part" while the lines after the first page are read */
  phase: "" | "reading" | "part" | "ready" | "empty" | "off";
  reason: string;
  /** a page of lines did not come */
  short: boolean;
  asks: number;
  /** the client beside the list, and what was read of each */
  open: string | null;
  records: Map<string, ClientAnswer | null>;
} = {
  state: "",
  rows: [],
  total: 0,
  phase: "",
  reason: "",
  short: false,
  asks: 0,
  open: null,
  records: new Map()
};
export const shown = () => document.body.dataset.cur === "o01-clients";
export const again = () => {
  if (shown()) APP.redraw();
};

/* ---- the needs of the app, by client ---- */

let byClient = new Map<string, Need[]>();
const running = (n: Need) => !/^(paused|filled|archived)/.test(String(n.state || ""));
/** once before each drawing */
function joinNeeds(K: App) {
  byClient = new Map();
  for (const { n } of data(K).openNeeds()) {
    if (!running(n)) continue;
    const k = flat(n.client);
    byClient.set(k, [...(byClient.get(k) ?? []), n]);
  }
}
export const needsHere = (r: ClientLine) => byClient.get(flat(r.name)) ?? [];
/** the people of the open needs who are at interview or with the client */
export const withClient = (r: ClientLine) => needsHere(r).reduce((a, n) => a + (O01NEEDLIST.counts(n)[4] ?? 0), 0);
export const openCount = (r: ClientLine) => Math.max(r.openNeeds ?? 0, needsHere(r).length);
/** the open requests of the CRM that no need of the app was made from */
export const crmOnly = (r: ClientLine) => Math.max(0, (r.openNeeds ?? 0) - needsHere(r).length);
/** the needs of a client by name, for the filter and the groups */
const needNames = (r: ClientLine) => {
  const names = needsHere(r).map(n => n.need);
  return names.length ? names : [r.openNeeds ? "CRM only" : "No open need"];
};
/* ---- what a line says ---- */

export const levelOf = (r: ClientLine) => r.relationship?.level ?? "";
export const share = (r: { sent?: number; accepted?: number }) =>
  r.sent ? Math.round((100 * (r.accepted ?? 0)) / r.sent) : null;
export const since = (r: ClientLine) => {
  const n = daysTo(r.lastContact);
  return n == null ? null : -n;
};
export const typeOf = (r: ClientLine) => {
  const t = r.lastContactType;
  return (typeof t === "string" ? t : t?.label) ?? "";
};
const mineNames = () => {
  const me = TEAM.members.find(m => m.me);
  return [O01ME?.name, APP.H?.member, me?.n].filter(Boolean).map(flat);
};
/** the owner of a client: the one a person wrote, else the CRM's; "" when there is none */
export const ownerName = (r: ClientLine) => aboutOf(r.id).owner || r.owner?.name || "";
const isMine = (r: ClientLine) => !!ownerName(r) && mineNames().includes(flat(ownerName(r)));

/* ---- the table ---- */

/** today's figure of a column, over the clients of the list */
function lineOf(id: string) {
  const rows = ownOnly() ? OWN.rows.map(ownLine) : S.rows,
    sum = (f: (r: ClientLine) => number) => `${rows.reduce((a, r) => a + f(r), 0).toLocaleString("en-GB")} in all`;
  if (id === "openreq") return sum(openCount);
  if (id === "with") return sum(withClient);
  if (id === "placed") return sum(r => r.placedNow ?? 0);
  if (id === "contacts") return sum(r => r.contacts ?? 0);
  return undefined;
}

function columns(): Col<ClientLine>[] {
  const num = (
    id: string,
    g: string,
    l: string,
    w: number,
    icon: string,
    v: (r: ClientLine) => number | string | null | undefined,
    more: Partial<Col<ClientLine>> = {}
  ): Col<ClientLine> => ({
    id,
    g,
    l,
    w,
    icon,
    t: "num",
    v: r => v(r) ?? "",
    say: `clients:col-${id}`,
    sayLine: lineOf(id),
    from: "This comes from the CRM and your needs.",
    ...more
  });
  const enumOf = (
    id: string,
    g: string,
    l: string,
    w: number,
    icon: string,
    v: (r: ClientLine) => string,
    more: Partial<Col<ClientLine>> = {}
  ): Col<ClientLine> => ({
    id,
    g,
    l,
    w,
    icon,
    t: "enum",
    kind: "one",
    group: true,
    v,
    say: `clients:col-${id}`,
    from: "This comes from the CRM.",
    ...more
  });
  return [
    enumOf("rel", "Relationship", "Relation", 132, "signal", r => LEVELS[levelOf(r)]?.word ?? "", {
      /* the weakest first, so that the strongest leads when the column is sorted down, as the largest number does */
      opts: Object.values(LEVELS)
        .map(l => l.word)
        .reverse(),
      dir: ["Strongest first", "Weakest first"]
    }),
    {
      id: "openreq",
      say: "clients:col-openreq",
      sayLine: lineOf("openreq"),
      g: "Work",
      l: "Open needs",
      w: 220,
      icon: "briefcase",
      t: "num",
      grow: true,
      dir: ["Most first", "Fewest first"],
      from: "The needs of the client.",
      v: r => openCount(r)
    },
    {
      id: "needs",
      say: "clients:col-needs",
      g: "Work",
      l: "Needs",
      w: 220,
      icon: "briefcase",
      t: "list",
      group: true,
      from: "The needs of the client.",
      opts: [...new Set([...byClient.values()].flat().map(n => n.need)), "CRM only", "No open need"],
      v: needNames
    },
    num("with", "Work", "With the client", 140, "send", withClient),
    num("placed", "Work", "Placed", 90, "user-check", r => r.placedNow ?? 0),
    num("contacts", "Client", "Contacts", 100, "contact-round", r => r.contacts ?? 0),
    num("last", "Contact", "Last contact", 150, "clock", r => r.lastContact, {
      dir: ["Recent first", "Longest ago first"]
    }),
    enumOf("owner", "Owner", "Owner", 140, "user-check", r => ownerName(r) || "Not assigned", {
      full: r => !!ownerName(r),
      from: "This comes from the CRM, or from the page of the client."
    }),
    /* the list's answer of the CRM holds no size and no year: these show what was written on the page */
    enumOf("size", "Client", "Size", 140, "users-round", r => aboutOf(r.id).size ?? "", {
      full: r => !!aboutOf(r.id).size,
      from: "Written on the page of the client."
    }),
    enumOf("since", "Client", "Client since", 120, "calendar", r => aboutOf(r.id).since ?? "", {
      full: r => !!aboutOf(r.id).since,
      from: "Written on the page of the client."
    }),
    {
      id: "crm",
      say: "clients:col-crm",
      g: "Client",
      l: "CRM number",
      w: 150,
      icon: "database",
      t: "text",
      from: "This comes from the CRM.",
      v: r => r.crmNumber ?? ""
    },
    enumOf("sector", "Client", "Sector", 150, "factory", r => r.sector ?? ""),
    enumOf("town", "Client", "Town", 130, "map-pin", r => r.town ?? ""),
    num("proposals", "Client", "Proposals", 100, "users", r => r.proposals),
    num("req12", "Relationship", "Requests in 12 months", 150, "inbox", r => r.relationship?.requests12),
    num("fil12", "Relationship", "Filled in 12 months", 144, "badge-check", r => r.relationship?.filled12),
    num("acc", "Work", "Accepted", 120, "check", r => (r.sent == null ? null : (share(r) ?? 0)), {
      u: "%",
      full: r => !!r.sent
    }),
    num("lastdays", "Contact", "Days since last contact", 168, "calendar-clock", r => since(r) ?? 99999, { u: "days" }),
    enumOf("mine", "Owner", "Mine", 96, "user-round", r => (isMine(r) ? "Mine" : "Not mine"), {
      opts: ["Mine", "Not mine"]
    })
  ];
}
const HIDE = ["needs", "sector", "town", "lastdays", "proposals", "req12", "fil12", "acc", "mine", "crm"];
const view = (
  id: string,
  name: string,
  ic: string,
  f: TFilter[],
  sort: TView["sort"] = [{ k: "last", d: -1 }]
): TSaved => ({
  id,
  name,
  say: `clients:view-${id}`,
  ic,
  st: { f, sort, group: null, hide: HIDE, calc: { openreq: "sum", with: "sum", placed: "sum" } }
});
const make = () =>
  tableModel<ClientLine>({
    id: "clients",
    title: "Clients",
    file: "app-clients",
    noun: ["client", "clients"],
    findIn: "Search, or describe the clients you look for",
    cells: true,
    steps: true,
    layouts: "table",
    name: {
      say: "clients:col-name",
      l: "Client",
      g: "Client",
      w: 244,
      v: r => r.name,
      q: r => [r.name, r.sector, r.town, ...needsHere(r).map(n => n.need)].filter(Boolean).join(" ")
    },
    cols: columns,
    rows: () => (ownOnly() ? OWN.rows.map(ownLine) : S.rows),
    key: r => r.id,
    tie: (a, b) =>
      (b.relationship?.points ?? 0) - (a.relationship?.points ?? 0) ||
      (since(a) ?? 1e9) - (since(b) ?? 1e9) ||
      flat(a.name).localeCompare(flat(b.name)),
    last: { col: "last", is: r => Number(since(r) == null) },
    fields: { of: "client", key: r => r.id },
    phrases: [
      { say: "mine", f: { c: "mine", op: "in", v: ["Mine"] } },
      { say: "my clients", f: { c: "mine", op: "in", v: ["Mine"] } },
      { say: /(?<= )(?:no|without)(?: an?)? (?:open )?needs?(?= )/, f: { c: "openreq", op: "lte", v: "0" } },
      { say: /(?<= )this week(?= )/, f: { c: "lastdays", op: "lte", v: "7" } }
    ],
    views: [
      view("all", "Clients", "building-2", []),
      view("mine", "Mine", "user-round", [{ c: "mine", op: "in", v: ["Mine"] }]),
      view("open", "With an open need", "briefcase-business", [{ c: "openreq", op: "gte", v: "1" }]),
      view("none", "No open need", "circle-slash", [{ c: "openreq", op: "lte", v: "0" }]),
      view(
        "cold",
        "No contact for 60 days",
        "clock-alert",
        [{ c: "lastdays", op: "gte", v: "61" }],
        [{ k: "last", d: 1 }]
      ),
      view("placed", "With people placed", "user-check", [{ c: "placed", op: "gte", v: "1" }], [{ k: "placed", d: -1 }])
    ],
    menu: rows =>
      rows.length === 1
        ? [
            { label: "Open", icon: "arrow-up-right", on: () => open(rows[0]) },
            { label: "New need for this client", icon: "briefcase", on: () => newNeed(rows[0].name) }
          ]
        : [],
    open: id => {
      const r = lineAt(id);
      if (r) open(r);
    },
    say: words => APP.toast(words),
    redraw: again
  });
let made: Model<ClientLine> | undefined;
/** made at the first drawing, when what the person kept of it can be read */
export const table = () => {
  if (!made) made = make();
  return made;
};
/** no CRM and no copy of one: the clients are the ones the needs name (own.ts) */
export const ownOnly = () => OWN.rows.length > 0 && S.phase === "empty";
/** the grey lines show: nothing is here yet. Lines that are here stay while the list is read again */
export const firstRead = () => !ownOnly() && !S.rows.length && S.phase !== "off";
const ownLine = (c: OwnClient): ClientLine => ({
  id: c.name,
  name: c.name,
  openNeeds: openOf(c).length,
  lastContact: c.last,
  people: c.people
});
const lineAt = (id: Id) => (ownOnly() ? OWN.rows.map(ownLine) : S.rows).find(r => r.id === String(id));
/** the page of a client; a client no CRM holds is found by its name */
export const openPage = (r: ClientLine) =>
  APP.go("o01-client", `client=${encodeURIComponent(ownOnly() ? r.name : r.id)}`);
export async function readRecord(id: string, afresh = false) {
  if (S.records.has(id) && !afresh) return;
  S.records.set(id, null);
  const a: ClientAnswer | null = await O01COPY.client({ id });
  S.records.set(id, a ?? { available: false, reason: "The copy gave no answer" });
  if (S.open === id) again();
}
/** the line of the client beside the list */
export const beside = () => (S.open == null ? undefined : S.rows.find(r => r.id === S.open));
/** opens a client beside the list; null closes it. A client no CRM holds has its page only */
export function open(r: ClientLine | null) {
  if (r && ownOnly()) return openPage(r);
  S.open = r?.id ?? null;
  if (r) readRecord(r.id);
  again();
}
export function walk(by: number) {
  const ids = order(),
    next = S.rows.find(r => r.id === ids[ids.indexOf(S.open ?? "") + by]);
  if (!next) return;
  table().state.foc = next.id;
  open(next);
}

/* ---- reading the lines ---- */

const FIRST = { limit: 200, sort: "lastContact", dir: "desc" };
async function load() {
  const mine = ++S.asks,
    old = () => mine !== S.asks;
  S.phase = "reading";
  readStatus();
  const a: Lines | null = await O01COPY.clients(FIRST, "o01cls");
  if (old() || a?.stale) return;
  if (!a?.clients || a.available === false) {
    Object.assign(S, { phase: a?.empty ? "empty" : "off", reason: a?.reason ?? "", rows: [], total: 0 });
    return again();
  }
  Object.assign(S, { rows: a.clients, total: a.total, short: false, phase: a.total ? "ready" : "empty" });
  if (a.total > a.clients.length) {
    S.phase = "part";
    again();
    /* the others in one question; a server that gives fewer at a time is asked for each page */
    const rest: Lines | null = await O01COPY.clients({ ...FIRST, offset: a.clients.length, rest: true }),
      got = rest?.clients ?? [],
      from: number[] = [];
    for (let at = a.clients.length + got.length; at < a.total; at += a.limit) from.push(at);
    const pages: (Lines | null)[] = await Promise.all(from.map(offset => O01COPY.clients({ ...FIRST, offset })));
    if (old()) return;
    S.rows = [...a.clients, ...got, ...pages.flatMap(p => p?.clients ?? [])];
    S.short = pages.some(p => !p?.clients);
    S.phase = "ready";
  }
  again();
}
export function reload() {
  O01COPY.forget();
  S.records.clear();
  if (S.open) readRecord(S.open);
  load();
  again();
}
/** what the list says of the CRM and its copy, and "Copy now": the same on People */
export const LIST = listCopy("clients", {
  live: () => O01COPY.mode === "real",
  here: shown,
  redraw(copying) {
    if (copying) {
      O01COPY.forget();
      readStatus();
    }
    again();
  },
  ended: reload,
  status: () => copy.st
});
async function readStatus() {
  await read();
  readLogos();
  again();
}

/* the server reads the logos of the clients once per visit, when some are not known yet and no copy runs */
let asked = false;
async function readLogos() {
  const unknown = copy.st?.logos?.unknown ?? 0;
  if (asked || !unknown || copy.st?.run || O01COPY.mode !== "real") return;
  asked = true;
  const a: { available?: boolean; running?: boolean } | null = await fetch("/api/v3/copy/logos", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: "{}"
  })
    .then(r => r.json())
    .catch(() => null);
  if (a?.available !== false && a?.running) watchLogos(unknown, 0);
}
/** follows the count of the unknown ones down; at none left, or no change twice, the lines are read again */
const watchLogos = (last: number, still: number) =>
  setTimeout(async () => {
    if (!shown()) return;
    O01COPY.forget();
    await read();
    const left = copy.st?.logos?.unknown ?? 0;
    if (left && left < last) return watchLogos(left, 0);
    if (left && still < 1) return watchLogos(last, still + 1);
    reload();
  }, 4000);

export const order = () =>
  table()
    .look()
    .shown.map(r => r.id);

/* ---- the page ---- */

export function newNeed(client = "") {
  shared.O01NNPICK = client ? { client } : null;
  APP.go("o01-newneed");
}
/** before each drawing: the state the address asks for */
export function enter(K: App, state: string) {
  joinNeeds(K);
  OWN.rows = notReady("crm") ? ownClients(K) : [];
  if (state === S.state) return;
  Object.assign(S, { state, open: null });
  table().set(state === "find" ? { q: "grid" } : {});
  if (state === "empty") Object.assign(S, { asks: S.asks + 1, phase: "empty", rows: [], total: 0 });
  else load().then(() => state === "panel" && S.rows[0] && open(S.rows.find(r => r.id === order()[0]) ?? null));
}
/** the page comes on screen: how old the copy is is read again */
export function arrive() {
  asked = false;
  LIST.open();
  if (S.phase !== "reading" && S.state !== "empty") readStatus();
}
export function esc() {
  if (S.open == null || table().state.menu) return table().esc();
  open(null);
  return true;
}
export function key(k: string, e: KeyboardEvent) {
  if (S.open != null && (k === "j" || k === "k")) {
    walk(k === "j" ? 1 : -1);
    return true;
  }
  if (k === "/") {
    e.preventDefault();
    one(document, "#view [data-t-q]")?.focus();
    return true;
  }
  return table().key(k, e);
}
export const said = () => (S.reason ? S.reason : `${APPBRAND.name} could not read its copy of the CRM.`);
