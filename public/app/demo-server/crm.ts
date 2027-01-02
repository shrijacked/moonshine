/* The copy of the agency's CRM in the demo: invented clients with their teams, contacts and open requests, and the people the agency knows.
   Each answer has the shape of server/app/routes/v3/crm-copy.ts. */
import { inCrm, type One } from "./pool.ts";
import { flat } from "./words.ts";

const DAY = 864e5,
  ago = (days: number) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
type Request = { title: string; team: string; place: string; text: string; days: number; contact: number };
type Client = {
  id: string;
  name: string;
  town: string;
  country: string;
  sector: string;
  level: "strong" | "average" | "weak";
  contacts: [name: string, role: string, team: string][];
  requests: Request[];
  last: number;
  placed: number;
};
export const CLIENTS: Client[] = [
  {
    id: "northvale",
    name: "Northvale Grid",
    town: "Brussels",
    country: "Belgium",
    sector: "Energy",
    level: "strong",
    contacts: [
      ["Maelis Drovanek", "Head of projects", "Projects"],
      ["Oskarn Telbrisse", "Talent partner", "People"]
    ],
    requests: [
      {
        title: "Contract Manager",
        team: "Projects",
        place: "Brussels",
        contact: 0,
        days: 4,
        text: "Northvale Grid needs a Contract Manager for its high-voltage projects in Brussels.\nAt least 6 years of experience in contract management on infrastructure projects.\nFluent in French and Dutch.\nYou know FIDIC and you lead claim management.\nNegotiation with large contractors is part of the job.\nA master in law is a plus.\n3 days on site a week, permanent contract."
      },
      {
        title: "Project Engineer",
        team: "Projects",
        place: "Ghent",
        contact: 0,
        days: 11,
        text: "Project Engineer for substations near Ghent.\n4 years of experience in project management of civil works.\nPlanning in Primavera is required.\nDutch and English.\nSafety on site is important."
      }
    ],
    last: 2,
    placed: 3
  },
  {
    id: "fresco",
    name: "Fresco Market Group",
    town: "Antwerp",
    country: "Belgium",
    sector: "Retail",
    level: "average",
    contacts: [
      ["Ferelith Ambrecourt", "Finance director", "Finance"],
      ["Joryn Kastelvar", "HR manager", "People"]
    ],
    requests: [
      {
        title: "Financial Controller",
        team: "Finance",
        place: "Antwerp",
        contact: 0,
        days: 7,
        text: "Fresco Market Group looks for a Financial Controller in Antwerp.\n5 years of experience in financial control.\nMonth-end closing and budgeting for 40 shops.\nIFRS is required, SAP is a plus.\nDutch and French."
      },
      {
        title: "HR Business Partner",
        team: "People",
        place: "Antwerp",
        contact: 1,
        days: 9,
        text: "Fresco Market Group needs an HR Business Partner in Antwerp.\n4 years of experience in employee relations.\nLabour law is required.\nPerformance management and change management are important.\nDutch is required, French is a plus."
      }
    ],
    last: 6,
    placed: 1
  },
  {
    id: "helix",
    name: "Helix Biologics",
    town: "Leuven",
    country: "Belgium",
    sector: "Pharma",
    level: "strong",
    contacts: [["Mirabeth Ounsley", "Clinical operations lead", "Clinical"]],
    requests: [
      {
        title: "Clinical Research Associate",
        team: "Clinical",
        place: "Leuven",
        contact: 0,
        days: 3,
        text: "Clinical Research Associate for oncology trials in Leuven.\n3 years of experience in clinical trials and site monitoring.\nGCP is required.\nEnglish, Dutch is a plus."
      }
    ],
    last: 1,
    placed: 2
  },
  {
    id: "quayline",
    name: "Quayline Payments",
    town: "Berlin",
    country: "Germany",
    sector: "Payments",
    level: "average",
    contacts: [["Taddeo Vrenhalt", "Head of engineering", "Platform"]],
    requests: [
      {
        title: "Backend Engineer",
        team: "Platform",
        place: "Berlin",
        contact: 0,
        days: 2,
        text: "Quayline Payments needs a senior Backend Engineer in Berlin.\nYou have 5+ years of experience with Python and PostgreSQL.\nKafka and Kubernetes are important.\nEnglish is required, German is a plus.\nHybrid, 2 days a week in the office."
      }
    ],
    last: 3,
    placed: 0
  },
  {
    id: "lumarelle",
    name: "Lumarelle Resorts",
    town: "Lisbon",
    country: "Portugal",
    sector: "Hotels",
    level: "average",
    contacts: [["Ilsabet Corrowyn", "General manager", "Hotel Tejo"]],
    requests: [
      {
        title: "Hotel Finance Controller",
        team: "Hotel Tejo",
        place: "Lisbon",
        contact: 0,
        days: 5,
        text: "Hotel Finance Controller for a hotel of 300 rooms in Lisbon.\n4 years of experience in hotel accounting.\nMonth-end closing and budgeting, with USALI reporting.\nOpera PMS is a plus.\nEnglish is required, Portuguese is preferred."
      }
    ],
    last: 9,
    placed: 1
  },
  {
    id: "orrinvale",
    name: "Orrinvale Rail",
    town: "Lyon",
    country: "France",
    sector: "Rail",
    level: "weak",
    contacts: [["Pell Hasterwick", "Procurement director", "Procurement"]],
    requests: [],
    last: 41,
    placed: 0
  },
  {
    id: "lindemeer",
    name: "Care Lindemeer",
    town: "Ghent",
    country: "Belgium",
    sector: "Hospitals",
    level: "average",
    contacts: [["Elric Mavendor", "Director of nursing", "Wards"]],
    requests: [
      {
        title: "Head Nurse",
        team: "Wards",
        place: "Ghent",
        contact: 0,
        days: 8,
        text: "Care Lindemeer looks for a Head Nurse for intensive care in Ghent.\n6 years of experience in patient care.\nTeam leadership and shift planning are important.\nDutch is required, French is a plus."
      }
    ],
    last: 12,
    placed: 1
  },
  {
    id: "tesselworks",
    name: "Tesselworks",
    town: "Amsterdam",
    country: "Netherlands",
    sector: "Software",
    level: "strong",
    contacts: [["Liora Penhallow", "Sales director", "Sales"]],
    requests: [],
    last: 5,
    placed: 2
  }
];
/** the clients made during the visit, by their name */
const page = <T>(list: T[], body: { offset?: number; limit?: number }, most: number) => {
  const offset = Number(body.offset) || 0,
    limit = body.limit == null ? most : Number(body.limit);
  return { total: list.length, offset, limit, rows: list.slice(offset, offset + limit) };
};
const real = (more: object) => ({ mode: "real", available: true, ...more });
const NONE = { idea: 0, sent: 0, meeting: 0, go: 0, "declined-client": 0, "declined-person": 0, unknown: 0 };
const contactId = (c: Client, i: number) => `contact:${c.id}-${i + 1}`,
  requestId = (c: Client, i: number) => `opportunity:${c.id}-${i + 1}`;
const relation = (c: Client) => ({
  level: c.level,
  requests12: c.requests.length + c.placed,
  filled12: c.placed,
  points: { strong: 3.2, average: 1.6, weak: 0.4 }[c.level],
  place: CLIENTS.indexOf(c) + 1,
  of: CLIENTS.length
});
const lineOf = (c: Client) => ({
  id: `company:${c.id}`,
  crmNumber: c.id,
  name: c.name,
  state: { code: 1, label: "Client" },
  town: c.town,
  sector: c.sector,
  domain: null,
  owner: null,
  contacts: c.contacts.length,
  needs: c.requests.length,
  openNeeds: c.requests.length,
  proposals: c.placed,
  lastContact: ago(c.last),
  lastContactType: "Call",
  removedAt: null,
  sent: c.placed,
  accepted: c.placed,
  placedNow: c.placed,
  relationship: relation(c),
  logo: null
});
const requestOf = (c: Client, r: Request, i: number) => ({
  id: requestId(c, i),
  reference: `REQ-${String(CLIENTS.indexOf(c) * 7 + i + 12).padStart(4, "0")}`,
  title: r.title,
  client: { id: `company:${c.id}`, crmNumber: c.id, name: c.name },
  state: { code: 5, label: "Open" },
  open: true,
  team: r.team,
  contact: {
    id: contactId(c, r.contact),
    name: c.contacts[r.contact][0],
    role: c.contacts[r.contact][1],
    department: r.team
  },
  manager: { id: null, name: "Aline Dorsaert" },
  place: r.place,
  start: null,
  end: null,
  received: ago(r.days),
  answerDue: ago(-14 + r.days),
  closed: null,
  proposals: 0,
  byOutcome: NONE,
  hasText: true
});

type Ask = {
  q?: string;
  offset?: number;
  limit?: number;
  sort?: string;
  dir?: string;
  withOpenNeeds?: boolean;
  levels?: string[];
  exclude?: string[];
  ids?: string[];
  kind?: string;
  counts?: boolean;
  exceptIds?: string[];
  facets?: string[];
  skills?: string[];
  towns?: string[];
  minYears?: number | null;
  maxYears?: number | null;
  client?: string;
};
const wordsIn = (q: string | undefined, text: string) =>
  flat(q ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .every(w => flat(text).includes(w));

export function clients(body: Ask) {
  const d = body.dir === "desc" ? -1 : 1,
    by: { [sort: string]: (c: Client) => number | string } = {
      openNeeds: c => c.requests.length,
      proposals: c => c.placed,
      lastContact: c => -c.last,
      relationship: c => relation(c).points
    },
    key = by[body.sort ?? ""] ?? ((c: Client) => flat(c.name)),
    list = CLIENTS.filter(
      c =>
        wordsIn(body.q, c.name) &&
        (!body.withOpenNeeds || c.requests.length) &&
        (!body.levels?.length || body.levels.includes(c.level))
    ).sort((a, b) => (key(a) < key(b) ? -d : key(a) > key(b) ? d : 0));
  const { rows, ...at } = page(list, body, 200);
  return real({ ...at, clients: rows.map(lineOf) });
}
export function client(given: { id?: string | null; name?: string | null }) {
  const c = CLIENTS.find(x =>
    given.id ? `company:${x.id}` === given.id || x.id === given.id : flat(x.name) === flat(given.name ?? "")
  );
  if (!c) return { mode: "real", available: false, reason: "This client is not in the copy" };
  const teams = [...new Set(c.contacts.map(k => k[2]))];
  return real({
    client: {
      ...lineOf(c),
      country: c.country,
      website: null,
      domainSource: null,
      phone: null,
      staff: null,
      parent: null,
      since: "2021-04-12",
      updatedAt: ago(1)
    },
    contacts: c.contacts.map(([name, role, department], i) => ({
      id: contactId(c, i),
      name,
      role,
      department,
      email: `${flat(name).replace(" ", ".")}@example.com`,
      phone: null,
      town: c.town,
      state: null,
      lastContact: ago(c.last + i * 3),
      removedAt: null
    })),
    teams: teams.map(name => {
      const n = c.requests.filter(r => r.team === name).length;
      return {
        name,
        contacts: c.contacts.filter(k => k[2] === name).length,
        needs: n,
        openNeeds: n,
        proposals: 0,
        byOutcome: NONE
      };
    }),
    needs: c.requests.map((r, i) => requestOf(c, r, i)),
    proposals: { total: 0, offset: 0, limit: 200, rows: [] },
    placed: [],
    activity: { total: 0, offset: 0, limit: 100, rows: [] }
  });
}
const allRequests = () => CLIENTS.flatMap(c => c.requests.map((r, i) => ({ r, line: requestOf(c, r, i) })));
export function requests(body: Ask) {
  const list = allRequests().filter(
    ({ line }) =>
      wordsIn(body.q, `${line.title} ${line.client.name} ${line.reference}`) &&
      !body.exclude?.includes(line.id) &&
      (!body.client || line.client.name === body.client)
  );
  list.sort((a, b) => (a.line.received < b.line.received ? 1 : -1));
  const { rows, ...at } = page(list, body, 20);
  return real({ ...at, tookMs: 3, requests: rows.map(x => x.line) });
}
export function request(id: string) {
  const hit = allRequests().find(x => x.line.id === id);
  return hit
    ? real({
        need: { ...hit.line, description: hit.r.text, criteria: null, text: hit.r.text },
        request: { ...hit.line, description: hit.r.text, criteria: null, text: hit.r.text },
        proposals: []
      })
    : { mode: "real", available: false, reason: "This request is not in the copy" };
}

/* ---- the people the agency knows ---- */
const personId = (o: One) => `candidate:${o.person.id}`;
const personLine = (o: One) => {
  const p = o.person,
    at = Number(p.id.slice(5));
  return {
    id: personId(o),
    kind: "candidate",
    name: p.name,
    short: p.name,
    title: p.title,
    city: o.town,
    country: o.country,
    experience: null,
    years: p.years,
    skills: p.skills,
    languages: p.languages,
    state: { code: at % 3, label: ["To qualify", "Qualified", "In process"][at % 3] },
    doNotContact: false,
    noEmail: false,
    optOutFile: false,
    noCalls: false,
    availability: at % 4 ? null : ago(-20 - (at % 30)),
    linkedin: p.linkedin,
    linkedinFrom: "crm",
    since: ago(200 + at * 3),
    owner: { id: "user-1", name: "Aline Dorsaert" },
    fromFile: false,
    updatedAt: ago(at % 40),
    removedAt: null,
    crmNumber: p.id,
    lastContact: ago(at % 60)
  };
};
const textOf = (o: One) =>
  [o.person.name, o.person.title, o.person.company, o.town, ...(o.person.skills ?? [])].join(" ");
export function people(body: Ask) {
  const list = inCrm().filter(
    o =>
      wordsIn(body.q, textOf(o)) &&
      (!body.ids || body.ids.includes(personId(o))) &&
      (!body.kind || body.kind === "candidate" || body.kind === "all") &&
      (!body.skills?.length || body.skills.every(s => o.person.skills?.includes(s))) &&
      (!body.towns?.length || body.towns.includes(o.town)) &&
      (body.minYears == null || Number(o.person.years) >= body.minYears) &&
      (body.maxYears == null || Number(o.person.years) <= body.maxYears)
  );
  const { rows, ...at } = page(list, body, 50),
    facet = (of: (o: One) => string[]) => {
      const n = new Map<string, number>();
      for (const o of list) for (const v of of(o)) n.set(v, (n.get(v) ?? 0) + 1);
      return [...n].map(([v, n]) => ({ v, n })).sort((a, b) => b.n - a.n);
    };
  const facets: { [facet: string]: () => { v: string; n: number }[] } = {
    skills: () => facet(o => o.person.skills ?? []),
    towns: () => facet(o => [o.town]),
    states: () => []
  };
  return real({
    ...at,
    tookMs: 3,
    people: rows.map(personLine),
    ...(body.counts
      ? {
          views: {
            all: list.length,
            consultants: 0,
            bench: 0,
            free60: list.filter(o => personLine(o).availability).length,
            notcontacted: list.length
          }
        }
      : {}),
    ...(body.facets ? { facets: Object.fromEntries(body.facets.map(f => [f, facets[f]?.() ?? []])) } : {})
  });
}
export function person(id: string) {
  const o = inCrm().find(x => personId(x) === id);
  if (!o) return { mode: "real", available: false, reason: "This person is not in the copy" };
  const p = o.person;
  return real({
    person: {
      ...personLine(o),
      emails: [p.workEmail],
      phones: p.phoneNumbers,
      summary: p.summary,
      training: null,
      diplomas: (p.education ?? []).map(e => `${e.degree} in ${e.field}`),
      languageLevels: p.languagesLevel,
      positions: (p.experience ?? []).map(e => ({
        title: e.title,
        company: e.company,
        from: e.from,
        to: e.to,
        location: e.location,
        description: e.summary
      })),
      cvs: 0,
      sectors: [p.industry],
      mobility: [],
      source: "Applied before",
      hrManager: null,
      photo: null
    },
    history: [],
    historyIn: "crm",
    detailSyncedAt: new Date().toISOString()
  });
}
export const history = (id: string) => {
  const at = Number(/\d+$/.exec(id)?.[0]) || 1;
  return real({
    history: [
      {
        kind: "action",
        at: `${ago(at % 60)}T10:15`,
        type: { code: null, label: "Call" },
        text: "Call of ten minutes: open to a new job, and asks for a clear description first.",
        by: "Aline Dorsaert",
        need: null,
        outcome: null,
        reason: null
      },
      {
        kind: "entered",
        at: ago(200 + at * 3),
        type: null,
        text: null,
        by: null,
        need: null,
        outcome: null,
        reason: null
      }
    ]
  });
};

/* ---- how the copy stands ---- */
let copied = Date.now() - 42 * 60000;
const people0 = () => inCrm().length,
  sum = (of: (c: Client) => number) => CLIENTS.reduce((n, c) => n + of(c), 0);
/** GET /api/v3/copy */
export const status = () =>
  real({
    crm: "wired",
    copiedAt: new Date(copied).toISOString(),
    run: null,
    lastFailed: null,
    counts: {
      candidate: people0(),
      resource: 0,
      company: CLIENTS.length,
      contact: sum(c => c.contacts.length),
      opportunity: sum(c => c.requests.length),
      positioning: 0,
      action: people0(),
      file: 0,
      removedPeople: 0
    },
    goneInUse: [],
    logos: { withDomain: 0, found: 0, none: CLIENTS.length, unknown: 0, noDomain: CLIENTS.length }
  });
/** GET /api/v3/crm-sync, and a new copy of it */
export function sync(again = false) {
  if (again) copied = Date.now();
  const at = new Date(copied).toISOString(),
    counts = { people: people0(), clients: CLIENTS.length, needs: sum(c => c.requests.length) };
  return {
    mode: "connector",
    available: true,
    connector: "hubspot",
    copy: { state: "whole", people: counts.people, at },
    run: null,
    last: { id: "copy-1", kind: "manual", state: "done", startedAt: at, finishedAt: at, at },
    counts,
    history: []
  };
}
