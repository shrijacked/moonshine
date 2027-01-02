/* Where a person comes from, on People: someone of an imported file is told apart from the CRM's (members.ts, copy.ts, people.tsx).
   Invented data only. Run: node --test public/app/ui/people/source.test.ts */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPage } from "../../../../scripts/lib/load-tsx.ts";
import { start as startKit } from "../../_kit/app.ts";
import { O01COPY, O01COPYMAKE, start as startCopy } from "../copy.ts";
import { shared } from "../shared.ts";
import { start as startStore } from "../store.ts";
import { start as startWords } from "../words.ts";

emptyPage();
history.replaceState(null, "", "/?nostore=1");
startWords();
startStore();
startCopy();
Object.assign(shared, {
  O01: () => ({ real: true, needs: [], open: { i: 0 }, openNeeds: () => [], canContact: () => true })
});
const asked: { sources?: string[]; ids?: string[]; limit?: number }[] = [];
Object.assign(
  O01COPY,
  O01COPYMAKE({
    mode: "real",
    fetch: async (url, init) => {
      if (!url.endsWith("/people")) return Response.json({ available: true });
      const q = JSON.parse(String(init.body));
      asked.push(q);
      const total = { file: 2, crm: 180 }[String(q.sources)] ?? 182;
      return Response.json({ available: true, total, people: [] });
    }
  })
);
const { Totals } = await import("./people.tsx");
const { State } = await import("./cells.tsx");
const { LINKS, linkNow } = await import("../crm-links.ts");
const { CP, remote } = await import("./copy.ts");
const { inCrm, mode, sourceOf, sourceOfRow } = await import("./members.ts");
/** what a test needs of the app */
const part = v => v;
const FILE = "candidate:file-0a1b2c3d-2",
  P = [
    { id: FILE, src: "crm", bo: { id: FILE } },
    { id: "candidate:7", src: "crm", bo: { id: "candidate:7" } },
    { id: "typed-1", name: "Typed", positions: [], skills: [] }
  ],
  K = part({ P, idx: (p: (typeof P)[number]) => P.indexOf(p), redraw() {}, stage: () => "" });
for (const id of ["app", "view", "toast"])
  document.body.appendChild(Object.assign(document.createElement("div"), { id }));
Object.assign(shared, { DATA: { people: P, criteria: [] } });
startKit();
beforeEach(() => {
  mode.copy = true;
  asked.length = 0;
  O01COPY.forget();
  CP.st = part({ counts: { candidate: 182, resource: 0, file: 2 } });
});
const question = (sources: string[]) => ({
  q: "",
  f: sources.length ? [{ c: "src", op: "in", v: sources }] : [],
  sort: [{ k: "name", d: 1 }],
  view: "all"
});
const settled = () => new Promise(r => setTimeout(r, 20));

test("someone of a file is not in the CRM, and their source says so", () => {
  assert.deepEqual(
    P.map(p => [inCrm(K, part(p)), sourceOf(K, part(p))]),
    [
      [false, "file"],
      [true, "CRM"],
      [false, "search"]
    ]
  );
  assert.equal(sourceOfRow(K, part({ id: FILE, line: { fromFile: true } })), "file");
  assert.equal(sourceOfRow(K, part({ id: "candidate:7", line: { fromFile: false } })), "CRM");
});

test("the head counts the CRM's people and the file's apart, and everybody together", () => {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(createElement(Totals, { K }));
  assert.equal(page.textContent, "People 183");
  assert.equal(
    page.querySelector("[data-pp-sources]")?.getAttribute("data-say-line"),
    "Sources: CRM 180 · File 2 · People search 1"
  );
});

test("the filter asks the copy for that source, and the part of the table is named after it", async () => {
  const rows = async (sources: string[]) => {
    remote.ask(part(question(sources)));
    await settled();
    const q = asked.filter(a => a.limit).at(-1);
    return [q?.sources, q?.ids, CP.own.length];
  };
  const partOf = () => remote.parts()?.of(part({ line: {} }));
  assert.deepEqual(await rows(["File"]), [["file"], undefined, 0]);
  assert.deepEqual(await rows(["CRM", "File"]), [["crm", "file"], undefined, 0]);
  assert.deepEqual(await rows([]), [undefined, undefined, 1]);
  assert.equal(partOf(), "In the CRM or from a file");
  const own = await rows(["People search"]);
  assert.deepEqual(own, [[], ["none:0"], 1], "nobody of the copy");
  CP.st = part({ counts: { candidate: 180, resource: 0, file: 0 } });
  await rows([]);
  assert.equal(partOf(), "In the CRM");
});

test("the values of the filter carry how many each holds", async () => {
  assert.deepEqual(await remote.values("src", "", part(question(["File"]))), [
    { v: "CRM", n: 180 },
    { v: "File", n: 2 },
    { v: "People search", n: 1 }
  ]);
});

test("the line of a file says that somebody is not in the CRM until they are saved there", () => {
  const state = () =>
    renderToStaticMarkup(createElement(State, { K, r: part({ p: P[0], line: { id: FILE, fromFile: true } }) }));
  assert.match(state(), /Not in the CRM/);
  linkNow(part(P[0]), "candidate:900");
  assert.doesNotMatch(state(), /Not in the CRM/);
  LINKS.of = new Map();
});

test("a CRM view that cannot be read says so, asks again by itself and shows no half list", async t => {
  const { viewFailed } = await import("./copy.ts"),
    was = globalThis.fetch;
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls === 1
      ? Response.json({ people: [{ id: "candidate:7" }], next: "2" })
      : new Response("", { status: 503 });
  };
  const flush = async () => {
    for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  };
  CP.views = part({});
  remote.viewCount("crm:mine");
  await flush();
  assert.equal(viewFailed("crm:mine"), true);
  assert.equal(remote.viewCount("crm:mine"), 0, "one page of two is not the view");
  globalThis.fetch = async () => {
    calls++;
    return Response.json({ people: [{ id: "candidate:7" }, { id: "candidate:8" }] });
  };
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(viewFailed("crm:mine"), false);
  assert.equal(remote.viewCount("crm:mine"), 2);
  globalThis.fetch = was;
});

test("a view a person saved shows no number until its list is read, then the list's own total", async () => {
  CP.views = part({ all: 182 });
  assert.equal(remote.viewCount("v12"), null, "never 0 for a view nobody counted");
  remote.ask({ q: "", f: [], sort: [], view: "v12" });
  await settled();
  assert.equal(remote.viewCount("v12"), remote.found());
  assert.ok(Number(remote.viewCount("v12")) > 0);
  remote.ask({ q: "zzz", f: [], sort: [], view: "v12" });
  await settled();
  assert.ok(Number(remote.viewCount("v12")) > 0, "a search inside the view leaves its count");
});

test("the first lines wait a moment for who is in the CRM too, so that nobody stands there twice; a slow answer does not hold them", async t => {
  const was = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = was;
    LINKS.of = new Map();
  });
  for (const [late, own] of [
    [60, 0],
    [1500, 1]
  ]) {
    Object.assign(LINKS, { key: "", of: new Map() });
    Object.assign(CP, { ready: false, own: [] });
    globalThis.fetch = async () => {
      await new Promise(r => setTimeout(r, late));
      return Response.json({ results: [{ ref: "typed-1", links: [{ id: "candidate:9" }] }] });
    };
    const from = performance.now();
    await remote.ask(part(question([])));
    assert.equal(CP.ready, true);
    assert.equal(CP.own.length, own, `the CRM answers after ${late} ms`);
    assert.ok(performance.now() - from < 1000);
  }
});
