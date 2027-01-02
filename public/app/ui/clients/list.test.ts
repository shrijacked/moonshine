/* One value of a client everywhere: an owner, a size or a year a person writes on its page is what the list shows, filters,
   sorts, groups and exports. Invented data only. Run: node --test public/app/ui/clients/list.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage } from "../tests/open-page.ts";

await openPage({
  "clientdoc.-facts": { v: 1, d: { "c-2": { owner: "Bo Written", size: "80 people", since: "2021" } } }
});
const list = await import("./list.ts");
list.S.rows = [
  { id: "c-1", name: "Orvane", owner: { name: "Ada Crm" } },
  { id: "c-2", name: "Harbour Works", owner: { name: "Zed Crm" } }
];
list.S.phase = "ready";
const T = list.table(),
  owner = () => T.cols().find(c => c.id === "owner"),
  names = () => T.look().shown.map(r => r.name);

test("the owner a person wrote is the one the list shows, and the CRM's stays where nothing was written", () => {
  assert.deepEqual(
    list.S.rows.map(r => owner()?.v(r)),
    ["Ada Crm", "Bo Written"]
  );
});

test("the lines that are here stay while the list is read again; only the first read, with none, is grey", () => {
  const was = { rows: list.S.rows, phase: list.S.phase };
  for (const phase of ["reading", "part", "ready"] as const) {
    list.S.phase = phase;
    assert.equal(list.firstRead(), false, phase);
  }
  Object.assign(list.S, { rows: [], phase: "reading" });
  assert.equal(list.firstRead(), true);
  list.S.phase = "off";
  assert.equal(list.firstRead(), false, "a list that did not answer says so");
  Object.assign(list.S, was);
});

test("the size and the year a person wrote have their columns", () => {
  const of = (id: string) =>
    T.cols()
      .find(c => c.id === id)
      ?.v(list.S.rows[1]);
  assert.deepEqual([of("size"), of("since")], ["80 people", "2021"]);
});

test("filter, sort, group and the exported file read the same owner", async () => {
  T.set({ f: [{ c: "owner", op: "in", v: ["Bo Written"] }] });
  assert.deepEqual(names(), ["Harbour Works"]);
  T.set({ sort: [{ k: "owner", d: -1 }] });
  assert.deepEqual(names(), ["Harbour Works", "Orvane"]);
  T.set({ group: "owner" });
  assert.deepEqual([...T.look().groups.keys()], ["Ada Crm", "Bo Written"]);
  T.set({ sort: [] });
  const file = await T.sheet("view");
  assert.ok(file.lines.some(l => l.includes("Bo Written")));
  assert.ok(!file.lines.some(l => l.includes("Zed Crm")));
});
