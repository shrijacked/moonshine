/* The routes of the demo's server. Each answers as the route of the same address in server/app/routes does. */
import CONNECTIONS from "./connections.json" with { type: "json" };
import * as CRM from "./crm.ts";
import { scorePerson } from "./judge.ts";
import { languagesIn, marksIn, placesIn, readNeed, searchIn, skillsIn, titleIn, yearsIn } from "./read-text.ts";
import { count, readRun, readSimilar, run, similar, stop } from "./search.ts";
import { carried, carry, docs, put, wait } from "./state.ts";
import { did } from "./done.ts";
import { begin } from "./begin.ts";
import * as TALK from "./talk.ts";
import { writeMessage } from "./write.ts";
import { PERSON, TEAM } from "./team.ts";
import { JOBS, flat } from "./words.ts";

export type Answer = { status?: number; body: unknown };
/* what the page sent, as parsed: each route reads the fields the real one reads */
type Body = ReturnType<typeof JSON.parse>;
type Route = (given: { url: URL; body: Body; id: string; rest: string[] }) => Answer | Promise<Answer>;
const ok = (body: unknown): Answer => ({ body });
const no = (status: number, code: string, message: string): Answer => ({ status, body: { error: { code, message } } });
const now = () => new Date().toISOString();

if (!carried()) begin();

const app = () => ({
  words: CONNECTIONS.words,
  brand: { name: "Moonshine", logo: null, colour: "#141414", accent: "#F2B33D" },
  connectors: Object.fromEntries(
    CONNECTIONS.cards.map(c => [
      c.kind,
      { name: c.name, label: c.label, state: c.state === "switched off" ? "none" : "ready" }
    ])
  ),
  skipped: [],
  admin: true,
  crm: { views: [] },
  messaging: {
    channels: [
      { id: "network", label: CONNECTIONS.network.product },
      { id: "invitation", label: "an invitation" },
      { id: "paid", label: "a paid message" },
      { id: "email", label: "an e-mail" }
    ],
    live: true,
    campaigns: false,
    keepsNo: false,
    replies: true
  },
  search: { defaultPlace: "", contact: false, feedback: false, typedPlaces: true, scores: true, profiles: false },
  sending: { start: "00:00", end: "23:59", zone: "Europe/Brussels", place: "Brussels" }
});

/** the search of a sentence as the fields of the page's search window */
function fieldsOf(text: string) {
  const title = titleIn(text),
    job = JOBS.find(j => j.words.includes(flat(title))),
    places = placesIn(text),
    langs = languagesIn(text),
    years = yearsIn(text),
    skills = skillsIn(text).filter(s => !s.words.some(w => flat(title).includes(w)));
  const f: { [id: string]: unknown } = {};
  if (title) f.titles = { inc: [...new Set([title, ...(job ? job.role.split("|") : [])])] };
  if (places.length) f.loc = { inc: places.map(p => (p.town ? `${p.name}, ${p.country}` : p.name)) };
  if (langs.length) f.lang = { inc: langs };
  if (years) f.years = { inc: [], range: { min: years.min, max: null } };
  if (skills.length) f.skills = { inc: skills.slice(0, 5).map(s => s.name) };
  return f;
}

/** how many needs had their weights taken from a calibration */
const calibrated = (v: unknown) =>
  JSON.stringify(v ?? null).split('"applied"').length + JSON.stringify(v ?? null).split('"calib"').length;

/** the documents of the page, less those it leaves for later and the server's own */
function held(url: URL) {
  const skip = ["@demo/", ...(url.searchParams.get("skip") ?? "").split(",").filter(Boolean)],
    given = [...docs].filter(([key]) => !skip.some(s => key.startsWith(s)));
  return {
    docs: Object.fromEntries(given.map(([key, d]) => [key, d.value])),
    at: Object.fromEntries(given.map(([key, d]) => [key, d.at])),
    me: { userId: PERSON.userId, email: PERSON.email }
  };
}

const ROUTES: { [address: string]: Route } = {
  "GET /api/v3/boot": ({ url }) => {
    return ok({
      status: 200,
      ...held(url),
      crm: { status: 200, body: { mode: "real", available: false, reason: "no CRM is connected" } },
      signin: {
        status: 200,
        body: {
          screen: "signin",
          at: now(),
          data: { access: "member", name: PERSON.name, email: PERSON.email, next: "home", openSteps: 0 }
        }
      },
      person: { status: 200, body: { memberId: PERSON.memberId, name: PERSON.name, team: TEAM.name, role: "partner" } },
      app: app()
    });
  },
  "GET /api/v3/boot/app": () => ok(app()),
  "GET /api/v3/rules/contact": () =>
    ok({ daysBetweenContacts: 30, maxOpenNeedsPerPerson: 2, contactOwnClientsPeople: false, from: "settings" }),
  "GET /api/v3/setup": () => ok(CONNECTIONS.setup),

  /* the page's documents */
  "GET /api/v3/state": ({ url }) => ok(held(url)),
  "GET /api/v3/state/:id": ({ id }) =>
    ok({ key: id, value: docs.get(id)?.value ?? null, at: docs.get(id)?.at ?? null }),
  "PUT /api/v3/state/:id": ({ id, body }) => {
    const { value, base = null } = body,
      held = docs.get(id);
    if (held && base !== null && held.at !== base)
      return { status: 409, body: { error: { code: "conflict", message: "changed meanwhile" }, current: held } };
    const scored = (v: unknown) => JSON.stringify(v).match(/"scoredBy":"\w+"/)?.[0],
      other = id === "x.team" && scored(held?.value ?? {}) !== scored(value ?? {});
    const was = held?.value ?? null,
      at = put(id, value ?? null);
    if (id === "x.needs" && calibrated(value) > calibrated(was)) did("calibrate");
    if (other) {
      did("scores");
      carry();
    }
    if (id === "x.sequences") TALK.sendDue();
    return ok({ ok: true, key: id, at });
  },

  "GET /api/demo/held": () => ok({ missed, docs: Object.fromEntries([...docs].map(([key, d]) => [key, d.value])) }),

  /* the AI */
  "POST /api/v3/ai/read-need": async ({ body }) => {
    const { text = "", tweak, search } = body;
    await wait(2300);
    const read = readNeed(text);
    return ok(tweak ? { ...read, search: { ...search, ...searchIn(`${text}\n${tweak}`) } } : read);
  },
  "POST /api/v3/ai/score-person": async ({ body }) => {
    await wait(260 + Math.random() * 300);
    return ok(scorePerson(body));
  },
  "POST /api/v3/ai-reasons": () => ok({ available: true, texts: [], added: [], sample: false }),
  "POST /api/v3/ai/write-message": async ({ body }) => {
    await wait(1200);
    return ok(writeMessage(body));
  },
  "POST /api/v3/ai/write-search": async ({ body }) => {
    await wait(1100);
    return ok({
      available: true,
      fields: fieldsOf(String(body.sentence ?? "")),
      notes: [],
      ms: 1100,
      sample: false
    });
  },

  "POST /api/v3/autocomplete": async ({ body }) => {
    await wait(120);
    return ok({
      source: "demo",
      live: true,
      available: true,
      fields: marksIn(body.text ?? ""),
      identified: [],
      session: "demo"
    });
  },
  "POST /api/v3/autocomplete/suggest": () => ok({ suggestions: [] }),

  /* the people search */
  "POST /api/v3/people-search/run": async ({ body }) => ok(await run(body)),
  "GET /api/v3/people-search/run/:id": ({ id, url }) => {
    const r = readRun(id, Number(url.searchParams.get("from")) || 0);
    return r ? ok(r) : no(404, "not-found", "no such run");
  },
  "GET /api/v3/people-search/runs/:id": () => ok({ runs: [] }),
  "POST /api/v3/people-search/run/stop": ({ body }) => ok(stop(body)),
  "POST /api/v3/people-search/count": async ({ body }) => {
    await wait(350);
    return ok(count(body));
  },
  "GET /api/v3/people-search/status": () => ok(CONNECTIONS.status),
  "GET /api/v3/people-search/balance": () => ok({ credits: null }),
  "POST /api/v3/similar/estimate": () =>
    ok({
      likely: null,
      ceiling: null,
      unit: null,
      available: true,
      label: CONNECTIONS.status.label,
      limits: { seedsMax: 5, maxProfiles: 200 }
    }),
  "POST /api/v3/similar/run": async ({ body }) => ok(await similar(body)),
  "GET /api/v3/similar/run/:id": ({ id, url }) => {
    const r = readSimilar(id, Number(url.searchParams.get("from")) || 0);
    return r ? ok(r) : no(404, "not-found", "no such run");
  },
  "POST /api/v3/known-people": () => ok({ total: 0, people: [], ruledOut: [] }),

  /* the connections */
  "GET /api/v3/connections": () =>
    ok({
      providers: [],
      cards: CONNECTIONS.cards,
      leaves: { crms: [], sample: false },
      defaults: { people: "prism" },
      store: { ready: true, reason: null },
      me: { admin: true, reason: null }
    }),
  /* a Connect window: the service in use answers its test, and a typed key is not taken */
  "POST /api/v3/connections/:kind/:name/:fn": async ({ id, rest: [name, fn], body }) => {
    await wait(700);
    const typed = Object.keys(body).length > 0,
      used = CONNECTIONS.cards.some(c => c.kind === id && c.name === name);
    if (fn === "groups") return ok({ state: "connected", groups: [], group: null });
    if (typed || !used)
      return ok({
        state: "failed",
        reason: "Keys are asked in your own copy of Moonshine. Nothing typed here is kept",
        source: null,
        last4: null
      });
    return ok({ state: "connected", source: "typed", last4: null, testedAt: now() });
  },
  "PUT /api/v3/connections/choice": () => no(403, "forbidden", "Services are chosen in your own copy of Moonshine"),
  "GET /api/v3/connections/choices": async () => {
    /* every service a connector folder describes, as on a server that has them all */
    const { described } = await import("../ui/connections/about.ts"),
      kinds = Object.entries(CONNECTIONS.choices.kinds).map(([kind, k]) => {
        const more = described().filter(
          d => d.kind === kind && d.about.label && !k.options.some(o => o.name === d.name)
        );
        return [
          kind,
          {
            ...k,
            options: [
              /* the example connector of the guide is nobody's service */
              ...k.options.filter(o => !o.example),
              ...more.map(({ name, about }) => ({
                name,
                label: about.label,
                logo: about.logo,
                loads: true,
                idle: false,
                sample: false,
                needsKey: true,
                keyed: false,
                example: false
              }))
            ]
          }
        ];
      });
    return ok({ kinds: Object.fromEntries(kinds) });
  },
  "GET /api/v3/connections/team-accounts": () => ok(TEAM.accounts()),
  "GET /api/v3/connections/live-sends": () => ok({ on: true, by: "screen" }),
  "GET /api/screens/connect-signin": () => ok({ screen: "connect-signin", at: now(), data: CONNECTIONS.network }),
  "GET /api/screens/team": () => ok({ screen: "team", at: now(), data: TEAM.screen() }),
  "GET /api/screens/inbox": ({ url }) =>
    ok({ screen: "inbox", at: now(), data: TALK.inbox(url.searchParams.get("thread")) }),
  "POST /api/actions/reply-message": async ({ body }) => {
    await wait(600);
    const sent = TALK.reply(body);
    return sent ? ok(sent) : no(404, "not-found", "this conversation is not here");
  },
  "POST /api/actions/hand-thread": () => ok({ ok: true, changes: [] }),
  /* the copy of the CRM */
  "GET /api/v3/copy": () => ok(CRM.status()),
  "GET /api/v3/copy/team": () => ok({ mode: "real", available: true, people: [], teams: [], at: now() }),
  "GET /api/v3/copy/logos/kept": () => ok({ mode: "real", available: true, kept: [] }),
  "POST /api/v3/copy/logos": () =>
    ok({ mode: "real", available: true, started: false, reason: null, running: false, total: 0, asked: 0 }),
  "POST /api/v3/copy/requests": ({ body }) => ok(CRM.requests(body)),
  "GET /api/v3/copy/request": ({ url }) => ok(CRM.request(url.searchParams.get("id") ?? "")),
  "POST /api/v3/copy/marks": () => ok({ mode: "real", available: true, version: null, marks: {}, inFile: [] }),
  "POST /api/v3/copy/doubles/check": () =>
    ok({ mode: "real", available: true, checked: 0, linked: 0, doubtful: 0, results: [] }),
  "POST /api/v3/copy/doubles": () => ok({ mode: "real", available: true, total: 0, offset: 0, limit: 50, pairs: [] }),
  "POST /api/v3/copy/people": ({ body }) => ok(CRM.people(body)),
  "GET /api/v3/copy/person": ({ url }) => ok(CRM.person(url.searchParams.get("id") ?? "")),
  "GET /api/v3/copy/person/history": ({ url }) => ok(CRM.history(url.searchParams.get("id") ?? "")),
  "POST /api/v3/copy/clients": ({ body }) => ok(CRM.clients(body)),
  "GET /api/v3/copy/client": ({ url }) =>
    ok(CRM.client({ id: url.searchParams.get("id"), name: url.searchParams.get("name") })),
  "GET /api/v3/crm-sync": () => ok(CRM.sync()),
  "POST /api/v3/crm-sync/start": async () => {
    await wait(1500);
    return ok(CRM.sync(true));
  },
  "POST /api/v3/crm-sync/stop": () => ok(CRM.sync()),
  "GET /api/v3/crm/write": () =>
    ok({ mode: "real", enabled: false, reason: "The CRM is written in your own copy", fields: null }),
  "GET /api/v3/crm/company": () => ok({ mode: "real", enabled: false, reason: "The CRM is written in your own copy" }),
  "GET /api/v3/import/last": () => ok({ last: null }),

  /* sequences */
  "GET /api/v3/sequences/figures": ({ url }) => ok(TALK.figures(url.searchParams.get("from"))),
  "GET /api/v3/sequences/queue": () => ok(TALK.queue())
};

/* what was asked and is answered by no route, and the documents as they stand: the click tests read them */
const missed: string[] = [];
const TABLE = Object.entries(ROUTES).map(([address, route]) => {
  const [method, path] = address.split(" ");
  return { method, route, path: new RegExp(`^${path.replace(/:\w+/g, "([^/]+)")}$`) };
});
export async function answer(method: string, url: URL, body: Body): Promise<Answer> {
  for (const t of TABLE) {
    const m = t.method === method ? t.path.exec(url.pathname) : null;
    if (m)
      return t.route({
        url,
        body,
        id: decodeURIComponent(m[1] ?? ""),
        rest: m.slice(2).map(decodeURIComponent)
      });
  }
  missed.push(`${method} ${url.pathname}`);
  return no(404, "not-found", "this works in your own copy of Moonshine");
}
